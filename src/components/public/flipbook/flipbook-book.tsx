"use client"

/* eslint-disable @next/next/no-img-element */

import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type Ref,
} from "react"

import { FlipbookCutouts } from "@/components/public/flipbook/flipbook-cutouts"
import { FramedPhoto } from "@/components/public/flipbook/framed-photo"
import type { FlipbookMeta } from "@/lib/flipbook/export"
import {
  pageAssetAt,
  type FlipbookAsset,
  type FlipbookFrame,
} from "@/lib/flipbook/types"

export type TurnDirection = "next" | "prev"

/** Durasi balik halaman manual (klik, tombol, keyboard, tarik dilepas). */
export const FLIP_MANUAL_MS = 460

/** Durasi tiap lembar saat putar otomatis / tahan: riffle cepat ala flipbook. */
export const FLIP_AUTOPLAY_MS = 200

const FLIP_HOLD_MS = 150

/** Jumlah potongan vertikal per lembar untuk lengkungan kertas. */
const STRIPS = 16

/** Lengkungan maksimum ujung lembar terhadap pangkalnya (derajat). */
const STRIP_BEND_DEG = 34

/** Lama tekanan sebelum dianggap tahan-untuk-riffle. */
const TAP_HOLD_MS = 240

const DRAG_SPAN_RATIO = 0.62

/** Batas kemiringan kamera POV (derajat). */
const POV_MAX_YAW = 34
const POV_MIN_PITCH = -20
const POV_MAX_PITCH = 26

type AnimInfo = {
  nonce: number
  direction: TurnDirection
  /** Nilai `current` sebelum lembar dibalik. */
  from: number
  /** Nilai `current` setelah lembar selesai dibalik. */
  to: number
  /** Indeks lembar fisik yang sedang berputar (0 = cover). */
  sheet: number
}

type Engine = AnimInfo & {
  p: number
  p0: number
  p1: number
  ms: number
  startedAt: number
  mode: "anim" | "drag" | "settle"
  commit: boolean
  raf: number | null
}

type HoldState = {
  pointerId: number
  dir: TurnDirection
  active: boolean
  riffling: boolean
  timer: number | null
}

type DragState = {
  pointerId: number
  startX: number
  startY: number
  lastX: number
  lastT: number
  vx: number
  side: TurnDirection
  dragging: boolean
  dir: TurnDirection | null
  anim: Engine | null
  stage: HTMLElement | null
}

type OrbitState = {
  kind: "pointer" | "touch"
  pointerId: number | null
  startX: number
  startY: number
  startYaw: number
  startPitch: number
}

export type FlipbookBookHandle = {
  flip: (direction: TurnDirection, options?: { ms?: number }) => boolean
  isAnimating: () => boolean
  resetView: () => void
}

function clamp01(value: number): number {
  if (value < 0) return 0
  if (value > 1) return 1
  return value
}

function smoothstep(value: number): number {
  const x = clamp01(value)
  return x * x * (3 - 2 * x)
}

function easeOutCubic(value: number): number {
  const x = clamp01(value)
  const rest = 1 - x
  return 1 - rest * rest * rest
}

function clampPitch(value: number): number {
  return Math.min(POV_MAX_PITCH, Math.max(POV_MIN_PITCH, value))
}

function clampYaw(value: number): number {
  return Math.min(POV_MAX_YAW, Math.max(-POV_MAX_YAW, value))
}

function pad2(value: number): string {
  return String(value).padStart(2, "0")
}

/* ------------------------------------------------------------------ */
/* Isi halaman                                                         */
/* ------------------------------------------------------------------ */

function OverlayCoverPage({
  photo,
  asset,
  meta,
  total,
}: {
  photo: string | null
  asset: FlipbookAsset
  meta: FlipbookMeta
  total: number
}) {
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#FFFBF3]">
      {photo ? (
        <img
          key={photo}
          src={photo}
          alt=""
          draggable={false}
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : null}
      <img
        key={asset.imageUrl}
        src={asset.imageUrl}
        alt=""
        draggable={false}
        decoding="async"
        className="absolute inset-0 z-10 h-full w-full object-cover"
      />
      <FlipbookCutouts
        asset={asset}
        photo={photo}
        className="z-20"
        showGuides={false}
      />
      <span className="sr-only">
        {meta.dateLabel} · {total} halaman
      </span>
    </div>
  )
}

function FlatCoverPage({
  image,
  photo,
}: {
  image: string
  photo: string | null
}) {
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#FFFBF3]">
      {photo ? (
        <img
          key={photo}
          src={photo}
          alt=""
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : null}
      <img
        key={image}
        src={image}
        alt=""
        draggable={false}
        className="absolute inset-0 z-10 h-full w-full object-cover"
      />
    </div>
  )
}

function PlainCoverPage({
  meta,
  total,
}: {
  meta: FlipbookMeta
  total: number
}) {
  return (
    <div className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#FFFBF3] px-[6.5%] py-[6%] text-[#2A0A0A]">
      <div
        aria-hidden="true"
        className="absolute inset-[3.5%] border-2 border-[#BF3131]/80"
      />
      <div
        aria-hidden="true"
        className="absolute bottom-[17%] right-[8%] grid grid-cols-4 gap-1.5 opacity-25"
      >
        {Array.from({ length: 16 }).map((_, index) => (
          <span key={index} className="h-1 w-1 rounded-full bg-[#BF3131]" />
        ))}
      </div>

      <div className="relative">
        <p className="text-[clamp(10px,1.7vw,18px)] font-extrabold tracking-[0.28em] text-[#BF3131]">
          PANORICAM
        </p>
        <p className="mt-1 text-[clamp(7px,1vw,11px)] font-semibold tracking-[0.38em] text-[#7A5A50]">
          FLIPBOOK
        </p>
      </div>

      <div className="relative text-center">
        <p className="text-[clamp(1.9rem,7vw,3.6rem)] font-extrabold leading-none tracking-[0.05em] text-[#2A0A0A]">
          FLIPBOOK
        </p>
        <p className="mt-3 text-[clamp(7px,1.05vw,12px)] font-bold uppercase tracking-[0.24em] text-[#BF3131]">
          {total} halaman, satu cerita
        </p>
      </div>

      <div className="relative flex items-end justify-between gap-3 border-t border-[#BF3131]/30 pt-2.5 text-[clamp(7px,1.05vw,12px)] font-semibold uppercase tracking-[0.16em] text-[#7A5A50]">
        <span>{meta.dateLabel}</span>
        <span className="shrink-0 text-right text-[#BF3131]">PanoriCam</span>
      </div>
    </div>
  )
}

function CoverPage({
  photo,
  asset,
  meta,
  total,
  flatImage,
}: {
  photo: string | null
  asset: FlipbookAsset | null
  meta: FlipbookMeta
  total: number
  flatImage: string | null
}) {
  if (flatImage) {
    return <FlatCoverPage image={flatImage} photo={photo} />
  }

  if (asset) {
    return (
      <OverlayCoverPage photo={photo} asset={asset} meta={meta} total={total} />
    )
  }

  if (!photo) {
    return <PlainCoverPage meta={meta} total={total} />
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#2A0A0A]">
      <img
        key={photo}
        src={photo}
        alt=""
        draggable={false}
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(42,10,10,0.62)_0%,rgba(42,10,10,0.08)_35%,rgba(42,10,10,0.4)_62%,rgba(42,10,10,0.96)_100%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(42,10,10,0.55)_0%,rgba(42,10,10,0)_35%,rgba(42,10,10,0.3)_100%)]" />
      <div className="absolute inset-[4%] border border-[#FEF3E2]/45" />

      <div className="absolute left-[6.5%] top-[7%] text-[#FEF3E2]">
        <p className="text-[clamp(10px,1.6vw,17px)] font-extrabold tracking-[0.28em]">
          PANORICAM
        </p>
        <p className="mt-1 text-[clamp(7px,1vw,11px)] font-semibold tracking-[0.38em] text-[#FEF3E2]/70">
          FLIPBOOK
        </p>
        <span className="mt-3 block h-0.5 w-12 bg-[#FEF3E2]" />
      </div>

      <div className="absolute inset-x-[6.5%] bottom-[9%]">
        <p className="text-[clamp(2rem,7vw,3.6rem)] font-extrabold leading-none tracking-[0.04em] text-[#FEF3E2] [text-shadow:0_2px_18px_rgba(0,0,0,0.45)]">
          FLIPBOOK
        </p>
        <div className="mt-3 flex items-end justify-between gap-3 border-t border-[#FEF3E2]/35 pt-2.5 text-[clamp(7px,1.05vw,12px)] font-semibold uppercase tracking-[0.16em] text-[#FEF3E2]/80">
          <span>{meta.dateLabel}</span>
          <span className="shrink-0 text-right">{total} halaman</span>
        </div>
      </div>
    </div>
  )
}

function PhotoPage({
  photo,
  preview = null,
  asset,
}: {
  photo: string
  preview?: string | null
  asset: FlipbookAsset | null
}) {
  if (preview) {
    return (
      <div className="relative h-full w-full overflow-hidden bg-[#FFFBF3]">
        <img
          key={preview}
          src={preview}
          alt=""
          draggable={false}
          decoding="sync"
          className="h-full w-full object-cover"
        />
      </div>
    )
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#FFFBF3]">
      {asset ? (
        <FramedPhoto photo={photo} asset={asset} />
      ) : (
        <img
          key={photo}
          src={photo}
          alt=""
          draggable={false}
          decoding="async"
          className="h-full w-full object-cover"
        />
      )}
    </div>
  )
}

/** Sisi depan sebuah lembar: 0 = cover, 1..N = halaman foto. */
function PageFront({
  pageIndex,
  photos,
  previewPhotos,
  meta,
  frame,
  coverImage,
}: {
  pageIndex: number
  photos: string[]
  previewPhotos: string[] | null
  meta: FlipbookMeta
  frame: FlipbookFrame | null
  coverImage: string | null
}) {
  if (pageIndex === 0) {
    return (
      <CoverPage
        photo={photos[0] ?? null}
        asset={frame?.cover ?? null}
        meta={meta}
        total={photos.length}
        flatImage={coverImage}
      />
    )
  }
  const photoIndex = pageIndex - 1
  return (
    <PhotoPage
      photo={photos[photoIndex]}
      preview={previewPhotos?.[photoIndex] ?? null}
      asset={pageAssetAt(frame?.pages ?? [], photoIndex)}
    />
  )
}

/** Sisi dalam cover: kertas endpaper merah dengan cap merek. */
function InsideCoverPage({ total }: { total: number }) {
  return (
    <div className="fb-verso fb-verso--cover">
      <span aria-hidden="true" className="fb-verso__dots" />
      <div className="fb-verso__badge">
        <span className="fb-verso__ring">
          <span className="fb-verso__brand">PanoriCam</span>
          <span className="fb-verso__rule" />
          <span className="fb-verso__sub">FLIPBOOK · {total} HALAMAN</span>
        </span>
      </div>
      <span aria-hidden="true" className="fb-verso__pocket" />
    </div>
  )
}

/** Sisi belakang halaman foto: kertas krem dengan cap kecil dan nomor lembar. */
function PaperBackPage({
  sheetIndex,
  total,
}: {
  sheetIndex: number
  total: number
}) {
  return (
    <div className="fb-verso fb-verso--paper">
      <span aria-hidden="true" className="fb-verso__grain" />
      <span aria-hidden="true" className="fb-verso__watermark">
        <svg
          viewBox="0 0 48 34"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6 8h26a3 3 0 0 1 3 3v16a3 3 0 0 1-3 3H6z" />
          <path d="M14 13h26a3 3 0 0 1 3 3v16a3 3 0 0 1-3 3H14z" />
          <path d="M22 18h26a3 3 0 0 1 3 3v16a3 3 0 0 1-3 3H22z" />
        </svg>
        <span>PanoriCam</span>
      </span>
      <span className="fb-verso__folio">
        {pad2(sheetIndex)}
        <span className="fb-verso__folio-total"> / {pad2(total)}</span>
      </span>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Lembar yang melengkung                                              */
/* ------------------------------------------------------------------ */

function Leaf({
  front,
  back,
  leafRef,
}: {
  front: ReactNode
  back: ReactNode
  leafRef: Ref<HTMLDivElement>
}) {
  const buildStrips = (index: number): ReactNode => (
    <div
      key={index}
      className={`fb-strip${index === 0 ? " fb-strip--root" : ""}`}
    >
      <div className="fb-face fb-face--front">
        <div
          className="fb-slice"
          style={{
            width: `${STRIPS * 100}%`,
            transform: `translateX(${(-index * 100) / STRIPS}%)`,
          }}
        >
          {front}
        </div>
        <span aria-hidden="true" className="fb-shade" />
      </div>
      <div className="fb-face fb-face--back">
        <div
          className="fb-slice"
          style={{
            width: `${STRIPS * 100}%`,
            transform: `translateX(${(-(STRIPS - 1 - index) * 100) / STRIPS}%)`,
          }}
        >
          {back}
        </div>
        <span aria-hidden="true" className="fb-shade" />
      </div>
      {index < STRIPS - 1 ? buildStrips(index + 1) : null}
    </div>
  )

  return (
    <div
      ref={leafRef}
      aria-hidden="true"
      className="fb-leaf"
      style={{ "--fb-strips": STRIPS } as CSSProperties}
    >
      {buildStrips(0)}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Buku                                                                */
/* ------------------------------------------------------------------ */

export function FlipbookBook({
  photos,
  previewPhotos,
  meta,
  frame,
  coverImage,
  current,
  ready,
  autoplay,
  onCommit,
  onAnimatingChange,
  onUserTurn,
  ref,
}: {
  photos: string[]
  previewPhotos: string[] | null
  meta: FlipbookMeta
  frame: FlipbookFrame | null
  coverImage: string | null
  current: number
  ready: boolean
  autoplay: boolean
  onCommit: (next: number, direction: TurnDirection) => void
  onAnimatingChange: (animating: boolean) => void
  onUserTurn?: () => void
  ref?: Ref<FlipbookBookHandle>
}) {
  const totalPhotos = photos.length
  const totalSheets = totalPhotos + 1

  const [anim, setAnim] = useState<AnimInfo | null>(null)

  const measureRef = useRef<HTMLDivElement | null>(null)
  const sceneRef = useRef<HTMLDivElement | null>(null)
  const leafRef = useRef<HTMLDivElement | null>(null)
  const castRightRef = useRef<HTMLSpanElement | null>(null)

  const animRef = useRef<Engine | null>(null)
  const nonceRef = useRef(0)
  const animatingCbRef = useRef(false)
  const reducedRef = useRef(false)
  const holdRef = useRef<HoldState | null>(null)
  const dragRef = useRef<DragState | null>(null)
  const orbitRef = useRef<OrbitState | null>(null)
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map())
  const povRef = useRef({
    yaw: 0,
    pitch: 0,
    targetYaw: 0,
    targetPitch: 0,
    lastT: 0,
    raf: null as number | null,
  })
  const leafPartsRef = useRef<{
    nonce: number
    leaf: HTMLDivElement | null
    strips: HTMLElement[]
    frontFaces: HTMLElement[]
    backFaces: HTMLElement[]
    frontShades: HTMLElement[]
    backShades: HTMLElement[]
    frontShown: boolean[]
  }>({
    nonce: -1,
    leaf: null,
    strips: [],
    frontFaces: [],
    backFaces: [],
    frontShades: [],
    backShades: [],
    frontShown: [],
  })

  const latest = useRef({
    photos,
    current,
    ready,
    autoplay,
    onCommit,
    onAnimatingChange,
    onUserTurn,
  })
  latest.current = {
    photos,
    current,
    ready,
    autoplay,
    onCommit,
    onAnimatingChange,
    onUserTurn,
  }

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)")
    reducedRef.current = query.matches
    const onChange = () => {
      reducedRef.current = query.matches
    }
    query.addEventListener("change", onChange)
    return () => query.removeEventListener("change", onChange)
  }, [])

  useEffect(() => {
    const pointers = pointersRef.current
    const pov = povRef.current
    return () => {
      const engine = animRef.current
      if (engine?.raf != null) {
        cancelAnimationFrame(engine.raf)
      }
      animRef.current = null
      const hold = holdRef.current
      if (hold?.timer != null) {
        window.clearTimeout(hold.timer)
      }
      holdRef.current = null
      if (pov.raf != null) {
        cancelAnimationFrame(pov.raf)
        pov.raf = null
      }
      pointers.clear()
      orbitRef.current = null
    }
  }, [])

  /* --------------------------- Kamera POV --------------------------- */

  const applyPov = () => {
    const scene = sceneRef.current
    if (!scene) {
      return
    }
    const pov = povRef.current
    scene.style.setProperty("--yaw", `${pov.yaw.toFixed(2)}deg`)
    scene.style.setProperty("--pitch", `${pov.pitch.toFixed(2)}deg`)
  }

  const tickPov = (now: number) => {
    const pov = povRef.current
    const last = pov.lastT || now
    pov.lastT = now
    const dt = Math.min(32, Math.max(1, now - last))
    const alpha = 1 - Math.exp(-dt / 75)
    pov.yaw += (pov.targetYaw - pov.yaw) * alpha
    pov.pitch += (pov.targetPitch - pov.pitch) * alpha
    const done =
      Math.abs(pov.targetYaw - pov.yaw) < 0.02 &&
      Math.abs(pov.targetPitch - pov.pitch) < 0.02
    if (done) {
      pov.yaw = pov.targetYaw
      pov.pitch = pov.targetPitch
    }
    applyPov()
    if (done) {
      pov.raf = null
      pov.lastT = 0
    } else {
      pov.raf = requestAnimationFrame(tickPov)
    }
  }

  const kickPov = () => {
    const pov = povRef.current
    if (pov.raf == null) {
      pov.lastT = 0
      pov.raf = requestAnimationFrame(tickPov)
    }
  }

  const startOrbit = (
    kind: OrbitState["kind"],
    pointerId: number | null,
    clientX: number,
    clientY: number,
  ) => {
    const pov = povRef.current
    if (pov.raf != null) {
      cancelAnimationFrame(pov.raf)
      pov.raf = null
    }
    pov.targetYaw = pov.yaw
    pov.targetPitch = pov.pitch
    orbitRef.current = {
      kind,
      pointerId,
      startX: clientX,
      startY: clientY,
      startYaw: pov.yaw,
      startPitch: pov.pitch,
    }
  }

  const moveOrbit = (clientX: number, clientY: number) => {
    const orbit = orbitRef.current
    if (!orbit) {
      return
    }
    const pov = povRef.current
    const dx = clientX - orbit.startX
    const dy = clientY - orbit.startY
    pov.targetYaw = clampYaw(orbit.startYaw - dx * 0.18)
    pov.targetPitch = clampPitch(orbit.startPitch + dy * 0.14)
    kickPov()
  }

  const resetView = () => {
    const pov = povRef.current
    pov.targetYaw = 0
    pov.targetPitch = 0
    kickPov()
  }

  /* Tulis bingkai animasi langsung ke DOM (tanpa render React per frame). */
  const applyFrame = (pRaw: number, a: Engine) => {
    const p = clamp01(pRaw)
    /* Sudut pangkal bergerak lurus terhadap progres; kelembutan awal/akhir
     * diatur oleh easing waktu di runRaf. */
    const rootAngle = -Math.PI * 0.5 * p
    /* Lengkungan kertas nol saat lembar masih menutup maupun saat sudah tegak
     * di jilid, dan paling besar di paruh awal. Bentuknya dijaga agar ujung
     * lembar tidak pernah melewati bidang jilid. */
    const bendWave = Math.pow(Math.sin(Math.PI * Math.pow(p, 0.95)), 1.35)
    const bend = ((STRIP_BEND_DEG * Math.PI) / 180) * bendWave
    const tipAngle = rootAngle - bend

    const leaf = leafRef.current
    if (leaf) {
      let parts = leafPartsRef.current
      if (parts.nonce !== a.nonce || parts.leaf !== leaf) {
        const strips = Array.from(
          leaf.querySelectorAll<HTMLElement>(".fb-strip"),
        )
        const frontFaces: HTMLElement[] = []
        const backFaces: HTMLElement[] = []
        const frontShades: HTMLElement[] = []
        const backShades: HTMLElement[] = []
        for (const strip of strips) {
          const frontFace = strip.children[0] as HTMLElement | undefined
          const backFace = strip.children[1] as HTMLElement | undefined
          if (frontFace) frontFaces.push(frontFace)
          if (backFace) backFaces.push(backFace)
          frontShades.push(frontFace?.children[1] as HTMLElement)
          backShades.push(backFace?.children[1] as HTMLElement)
        }
        parts = {
          nonce: a.nonce,
          leaf,
          strips,
          frontFaces,
          backFaces,
          frontShades,
          backShades,
          frontShown: [],
        }
        leafPartsRef.current = parts
      }

      /* Lembar terangkat sedikit ke arah pembaca; saat mendekati tegak lurus
       * lembar memudar tipis supaya tidak "menghilang" mendadak di akhir. */
      const curlWave = Math.sin(Math.PI * p)
      const lift = Math.pow(curlWave, 0.85) * 18
      const tilt = curlWave * -2.8
      const fade = smoothstep((p - 0.9) / 0.1)
      leaf.style.transform = `translateZ(${lift.toFixed(2)}px) rotateX(${tilt.toFixed(2)}deg)`
      leaf.style.opacity = (1 - 0.85 * fade).toFixed(3)
    }

    /* Profil lengkungan halus: datar di pangkal dan di ujung (kertas tidak
     * tertekuk), paling melengkung di tengah lembar. */
    const curlAt = (x: number) => 0.18 * x + 0.82 * smoothstep(x)
    const thetaAt = (step: number) =>
      rootAngle + (tipAngle - rootAngle) * curlAt(step / STRIPS)
    const shadeAt = (angle: number) =>
      0.46 * Math.pow(Math.abs(Math.sin(angle)), 1.15)

    let previous = 0
    for (let i = 0; i < STRIPS; i++) {
      const theta = thetaAt(i + 1)
      const strip = leaf ? leafPartsRef.current.strips[i] : undefined
      if (!strip) {
        previous = theta
        continue
      }
      strip.style.transform = `rotateY(${((theta - previous) * 180) / Math.PI}deg)`

      /* Tampilkan hanya sisi yang menghadap kamera. backface-visibility pada
       * tumpukan strip 3D tidak selalu menutup sisi belakang dengan andal saat
       * lembar hampir tegak, jadi pemilihan sisi dilakukan eksplisit. */
      const facing = (theta * 180) / Math.PI + povRef.current.yaw
      const frontShown = Math.cos((facing * Math.PI) / 180) > 0.0001
      const parts = leafPartsRef.current
      if (parts.frontShown[i] !== frontShown) {
        parts.frontShown[i] = frontShown
        const frontFace = parts.frontFaces[i]
        const backFace = parts.backFaces[i]
        if (frontFace) {
          frontFace.style.visibility = frontShown ? "visible" : "hidden"
        }
        if (backFace) {
          backFace.style.visibility = frontShown ? "hidden" : "visible"
        }
      }

      const shadeLeft = Math.max(shadeAt(previous), i === 0 ? 0.1 : 0.03)
      const shadeRight = Math.max(shadeAt(theta), 0.03)
      const darkFront = `linear-gradient(90deg, rgba(20,5,5,${shadeLeft.toFixed(3)}), rgba(20,5,5,${shadeRight.toFixed(3)}))`
      const darkBack = `linear-gradient(90deg, rgba(20,5,5,${shadeRight.toFixed(3)}), rgba(20,5,5,${shadeLeft.toFixed(3)}))`

      const frontShade = parts.frontShades[i]
      const backShade = parts.backShades[i]
      if (frontShade) frontShade.style.backgroundImage = darkFront
      if (backShade) backShade.style.backgroundImage = darkBack

      previous = theta
    }

    const scene = sceneRef.current
    if (scene) {
      const sheetsTurned =
        a.direction === "next" ? a.from + p : a.from - (1 - p)
      scene.style.setProperty(
        "--read",
        clamp01(sheetsTurned / Math.max(1, totalSheets)).toFixed(4),
      )

      const castRight =
        0.72 * Math.pow(Math.sin(Math.PI * clamp01(p)), 0.85) * (1 - 0.15 * p)
      if (castRightRef.current) {
        castRightRef.current.style.opacity = castRight.toFixed(3)
      }
    }
  }

  const setRestFrame = (restCurrent: number) => {
    const scene = sceneRef.current
    if (!scene) {
      return
    }
    scene.style.setProperty(
      "--read",
      clamp01(restCurrent / Math.max(1, totalSheets)).toFixed(4),
    )
    if (castRightRef.current) castRightRef.current.style.opacity = "0"
  }

  useLayoutEffect(() => {
    if (animRef.current) {
      return
    }
    setRestFrame(current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, totalSheets])

  /* Gambar ulang bingkai awal setiap lembar baru terpasang. */
  useLayoutEffect(() => {
    const engine = animRef.current
    if (!engine || !anim || engine.nonce !== anim.nonce) {
      return
    }
    applyFrame(engine.p, engine)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anim])

  function finishEngine(a: Engine) {
    if (animRef.current !== a) {
      return
    }
    if (a.raf != null) {
      cancelAnimationFrame(a.raf)
    }
    animRef.current = null
    const cb = latest.current

    if (a.commit) {
      cb.onCommit(a.to, a.direction)

      /* Putar otomatis menyambung lembar berikutnya tanpa jeda. */
      if (
        a.mode === "anim" &&
        cb.autoplay &&
        cb.ready &&
        a.direction === "next" &&
        a.to < cb.photos.length
      ) {
        startEngine({
          direction: "next",
          from: a.to,
          to: a.to + 1,
          sheet: a.to,
          p0: 0,
          p1: 1,
          ms: FLIP_AUTOPLAY_MS,
          commit: true,
          mode: "anim",
        })
        return
      }

      /* Tahan tombol: lanjut membalik selama masih ditekan. */
      const hold = holdRef.current
      if (
        a.mode === "anim" &&
        hold &&
        hold.active &&
        hold.riffling &&
        !cb.autoplay
      ) {
        const dir = hold.dir
        const at = a.to
        const canGo = dir === "next" ? at < cb.photos.length : at > 0
        if (canGo) {
          startEngine({
            direction: dir,
            from: at,
            to: at + (dir === "next" ? 1 : -1),
            sheet: dir === "next" ? at : at - 1,
            p0: dir === "next" ? 0 : 1,
            p1: dir === "next" ? 1 : 0,
            ms: FLIP_HOLD_MS,
            commit: true,
            mode: "anim",
          })
          return
        }
      }
    }

    setRestFrame(a.commit ? a.to : cb.current)
    setAnim(null)
    if (animatingCbRef.current) {
      animatingCbRef.current = false
      cb.onAnimatingChange(false)
    }
  }

  function runRaf(a: Engine) {
    const tick = (now: number) => {
      if (animRef.current !== a) {
        return
      }
      if (a.startedAt === 0) {
        a.startedAt = now
      }
      const k = clamp01((now - a.startedAt) / Math.max(1, a.ms))
      const eased = a.mode === "settle" ? easeOutCubic(k) : smoothstep(k)
      a.p = a.p0 + (a.p1 - a.p0) * eased
      applyFrame(a.p, a)
      if (k >= 1) {
        finishEngine(a)
      } else {
        a.raf = requestAnimationFrame(tick)
      }
    }
    a.raf = requestAnimationFrame(tick)
  }

  function startEngine(input: {
    direction: TurnDirection
    from: number
    to: number
    sheet: number
    p0: number
    p1: number
    ms: number
    commit: boolean
    mode: "anim" | "drag" | "settle"
  }): Engine {
    const a: Engine = {
      nonce: ++nonceRef.current,
      direction: input.direction,
      from: input.from,
      to: input.to,
      sheet: input.sheet,
      p: input.p0,
      p0: input.p0,
      p1: input.p1,
      ms: input.ms,
      startedAt: 0,
      mode: input.mode,
      commit: input.commit,
      raf: null,
    }
    animRef.current = a
    setAnim({
      nonce: a.nonce,
      direction: a.direction,
      from: a.from,
      to: a.to,
      sheet: a.sheet,
    })
    if (!animatingCbRef.current) {
      animatingCbRef.current = true
      latest.current.onAnimatingChange(true)
    }
    if (a.mode !== "drag") {
      runRaf(a)
    }
    return a
  }

  function flipInternal(
    direction: TurnDirection,
    options?: { ms?: number },
  ): boolean {
    const cb = latest.current
    if (!cb.ready || animRef.current) {
      return false
    }
    const cur = cb.current
    if (direction === "next" ? cur >= cb.photos.length : cur <= 0) {
      return false
    }
    const to = cur + (direction === "next" ? 1 : -1)
    if (reducedRef.current) {
      cb.onCommit(to, direction)
      return true
    }
    startEngine({
      direction,
      from: cur,
      to,
      sheet: direction === "next" ? cur : to,
      p0: direction === "next" ? 0 : 1,
      p1: direction === "next" ? 1 : 0,
      ms: options?.ms ?? FLIP_MANUAL_MS,
      commit: true,
      mode: "anim",
    })
    return true
  }

  useImperativeHandle(ref, () => ({
    flip: flipInternal,
    isAnimating: () => animRef.current !== null,
    resetView,
  }))

  /* ---------------------------- Pointer ---------------------------- */

  function sceneMetrics() {
    const scene = sceneRef.current
    if (!scene) {
      return null
    }
    const rect = scene.getBoundingClientRect()
    return { rect, pageW: rect.width }
  }

  function sideFromX(clientX: number): TurnDirection {
    const metrics = sceneMetrics()
    if (!metrics) {
      return "next"
    }
    const cb = latest.current
    if (cb.current === 0) {
      return "next"
    }
    const localX = clientX - metrics.rect.left
    const width = metrics.rect.width
    return localX < width * 0.24 ? "prev" : "next"
  }

  function canGo(dir: TurnDirection): boolean {
    const cb = latest.current
    return dir === "next" ? cb.current < cb.photos.length : cb.current > 0
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    const cb = latest.current
    if (!cb.ready) {
      return
    }
    if (!sceneMetrics()) {
      return
    }
    if (event.pointerType === "touch") {
      pointersRef.current.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
      })
    }

    const targetEl = event.target as Element | null
    const onDesk = !targetEl?.closest?.(".fb-scene")
    const wantsOrbit =
      (event.pointerType === "mouse" &&
        (event.button === 2 ||
          event.button === 1 ||
          (event.button === 0 && (event.shiftKey || onDesk)))) ||
      (event.pointerType === "pen" && event.button === 2)
    if (wantsOrbit) {
      event.preventDefault()
      if (orbitRef.current || dragRef.current) {
        return
      }
      startOrbit("pointer", event.pointerId, event.clientX, event.clientY)
      try {
        event.currentTarget.setPointerCapture(event.pointerId)
      } catch {
        /* abaikan */
      }
      if (sceneRef.current) {
        sceneRef.current.style.cursor = "grabbing"
      }
      return
    }

    if (event.pointerType === "mouse" && event.button !== 0) {
      return
    }

    /* Dua jari di layar sentuh = putar sudut pandang buku. */
    if (event.pointerType === "touch" && pointersRef.current.size >= 2) {
      if (dragRef.current?.dragging || orbitRef.current) {
        return
      }
      const hold = holdRef.current
      if (hold?.timer != null) {
        window.clearTimeout(hold.timer)
      }
      holdRef.current = null
      dragRef.current = null
      const points = Array.from(pointersRef.current.values())
      if (points.length < 2) {
        return
      }
      startOrbit(
        "touch",
        null,
        (points[0].x + points[1].x) / 2,
        (points[0].y + points[1].y) / 2,
      )
      try {
        event.currentTarget.setPointerCapture(event.pointerId)
      } catch {
        /* abaikan */
      }
      if (sceneRef.current) {
        sceneRef.current.style.cursor = "grabbing"
      }
      return
    }
    if (orbitRef.current) {
      return
    }

    cb.onUserTurn?.()
    if (animRef.current) {
      return
    }
    const dir = sideFromX(event.clientX)

    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastT: performance.now(),
      vx: 0,
      side: dir,
      dragging: false,
      dir: null,
      anim: null,
      stage: event.currentTarget,
    }
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      /* Pointer capture tidak selalu tersedia (mis. browser lama). */
    }

    if (!canGo(dir)) {
      holdRef.current = null
      return
    }

    const hold: HoldState = {
      pointerId: event.pointerId,
      dir,
      active: true,
      riffling: false,
      timer: null,
    }
    hold.timer = window.setTimeout(() => {
      if (holdRef.current !== hold || !hold.active) {
        return
      }
      const drag = dragRef.current
      if (drag?.dragging || animRef.current || !latest.current.ready) {
        return
      }
      hold.riffling = true
      flipInternal(hold.dir, { ms: FLIP_HOLD_MS })
    }, TAP_HOLD_MS)
    holdRef.current = hold
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === "touch") {
      pointersRef.current.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
      })
    }
    const orbit = orbitRef.current
    if (orbit) {
      if (orbit.kind === "pointer") {
        if (orbit.pointerId !== event.pointerId) {
          return
        }
        moveOrbit(event.clientX, event.clientY)
      } else {
        const points = Array.from(pointersRef.current.values())
        if (points.length >= 2) {
          moveOrbit(
            (points[0].x + points[1].x) / 2,
            (points[0].y + points[1].y) / 2,
          )
        }
      }
      return
    }

    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId || reducedRef.current) {
      return
    }
    const now = performance.now()
    const dt = Math.max(1, now - drag.lastT)
    drag.vx = (event.clientX - drag.lastX) / dt
    drag.lastX = event.clientX
    drag.lastT = now

    if (!drag.dragging) {
      const dx = event.clientX - drag.startX
      const dy = event.clientY - drag.startY
      if (Math.abs(dx) < 9 || Math.abs(dx) < Math.abs(dy) * 1.1) {
        return
      }
      const cb = latest.current
      let dir: TurnDirection | null = null
      if (dx < 0 && drag.side === "next" && cb.current < cb.photos.length) {
        dir = "next"
      } else if (dx > 0 && drag.side === "prev" && cb.current > 0) {
        dir = "prev"
      }
      if (!dir || animRef.current) {
        return
      }
      const hold = holdRef.current
      if (hold) {
        if (hold.timer != null) {
          window.clearTimeout(hold.timer)
        }
        hold.active = false
        holdRef.current = null
      }
      drag.dragging = true
      drag.dir = dir
      const cur = cb.current
      const to = cur + (dir === "next" ? 1 : -1)
      const a = startEngine({
        direction: dir,
        from: cur,
        to,
        sheet: dir === "next" ? cur : to,
        p0: dir === "next" ? 0 : 1,
        p1: dir === "next" ? 1 : 0,
        ms: 0,
        commit: true,
        mode: "drag",
      })
      drag.anim = a
      if (sceneRef.current) {
        sceneRef.current.style.cursor = "grabbing"
      }
    }

    if (drag.dragging && drag.anim && animRef.current === drag.anim) {
      const metrics = sceneMetrics()
      if (!metrics) {
        return
      }
      const span = Math.max(90, metrics.pageW * DRAG_SPAN_RATIO)
      const dx = event.clientX - drag.startX
      const raw = drag.dir === "next" ? -dx / span : 1 - dx / span
      const p = clamp01(raw)
      drag.anim.p = p
      applyFrame(p, drag.anim)
    }
  }

  function endPointer(
    event: ReactPointerEvent<HTMLDivElement>,
    cancelled: boolean,
  ) {
    if (event.pointerType === "touch") {
      pointersRef.current.delete(event.pointerId)
    }
    const orbit = orbitRef.current
    if (orbit) {
      const matches =
        orbit.kind === "pointer"
          ? orbit.pointerId === event.pointerId
          : pointersRef.current.size < 2
      if (!matches) {
        return
      }
      orbitRef.current = null
      try {
        event.currentTarget.releasePointerCapture(event.pointerId)
      } catch {
        /* abaikan */
      }
      if (sceneRef.current) {
        sceneRef.current.style.cursor = ""
      }
      return
    }

    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) {
      return
    }
    dragRef.current = null
    try {
      drag.stage?.releasePointerCapture(event.pointerId)
    } catch {
      /* abaikan */
    }
    if (sceneRef.current) {
      sceneRef.current.style.cursor = ""
    }
    const hold = holdRef.current
    if (hold && hold.pointerId === event.pointerId) {
      if (hold.timer != null) {
        window.clearTimeout(hold.timer)
      }
      hold.active = false
      holdRef.current = null
    }

    if (drag.dragging && drag.anim) {
      const a = drag.anim
      if (animRef.current !== a) {
        return
      }
      let target: number
      let commit: boolean
      if (drag.dir === "next") {
        commit = cancelled
          ? false
          : a.p > 0.36 || (drag.vx < -0.35 && a.p > 0.04)
        target = commit ? 1 : 0
      } else {
        commit = cancelled
          ? false
          : a.p < 0.64 || (drag.vx > 0.35 && a.p < 0.96)
        target = commit ? 0 : 1
      }
      const remaining = Math.abs(target - a.p)
      a.mode = "settle"
      a.commit = commit
      a.p0 = a.p
      a.p1 = target
      a.ms = Math.max(90, Math.min(260, 70 + remaining * 220))
      a.startedAt = 0
      runRaf(a)
      return
    }

    if (!drag.dragging && !cancelled) {
      if (canGo(drag.side)) {
        flipInternal(drag.side, { ms: FLIP_MANUAL_MS })
      }
    }
  }

  /* ------------------------------ Render --------------------------- */

  const closedRest = !anim && current === 0
  const rightPageIndex = anim
    ? anim.direction === "next"
      ? anim.to
      : anim.from
    : current

  const sceneStyle = {
    "--read": clamp01(current / Math.max(1, totalSheets)).toFixed(4),
  } as CSSProperties

  const leafFront = anim ? (
    <PageFront
      pageIndex={anim.sheet}
      photos={photos}
      previewPhotos={previewPhotos}
      meta={meta}
      frame={frame}
      coverImage={coverImage}
    />
  ) : null

  const leafBack = anim ? (
    anim.sheet === 0 ? (
      <InsideCoverPage total={totalPhotos} />
    ) : (
      <PaperBackPage sheetIndex={anim.sheet} total={totalPhotos} />
    )
  ) : null

  return (
    <div
      className="fb-stage"
      data-mode="single"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(event) => endPointer(event, false)}
      onPointerCancel={(event) => endPointer(event, true)}
      onContextMenu={(event) => event.preventDefault()}
      onDragStart={(event) => event.preventDefault()}
    >
      <div className="fb-measure" ref={measureRef}>
        <div
          className="fb-scene"
          ref={sceneRef}
          data-mode="single"
          style={sceneStyle}
          aria-live={autoplay ? "off" : "polite"}
        >
          <div aria-hidden="true" className="fb-grounds">
            <span className="fb-ground fb-ground--right" />
          </div>

          <div className="fb-clip">
            <div
              className="fb-book"
              data-closed={closedRest ? "true" : "false"}
            >
              <span aria-hidden="true" className="fb-board fb-board--right" />
              <span aria-hidden="true" className="fb-passed" />
              <span aria-hidden="true" className="fb-stack fb-stack--right" />

              <div className="fb-page fb-page--right">
                <PageFront
                  pageIndex={rightPageIndex}
                  photos={photos}
                  previewPhotos={previewPhotos}
                  meta={meta}
                  frame={frame}
                  coverImage={coverImage}
                />
                <span
                  aria-hidden="true"
                  className="fb-page__gutter fb-page__gutter--right"
                />
                <span
                  aria-hidden="true"
                  className="fb-cast fb-cast--right"
                  ref={castRightRef}
                />
                {closedRest ? (
                  <span aria-hidden="true" className="fb-cover-gloss" />
                ) : null}
              </div>

              {closedRest ? (
                <span aria-hidden="true" className="fb-spine-closed" />
              ) : null}

              {anim && leafFront && leafBack ? (
                <Leaf
                  key={anim.nonce}
                  front={leafFront}
                  back={leafBack}
                  leafRef={leafRef}
                />
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
