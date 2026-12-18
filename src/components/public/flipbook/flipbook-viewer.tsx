"use client"

/* eslint-disable @next/next/no-img-element */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type AnimationEvent,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react"

import { BoothToast, type ToastType } from "@/components/public/booth/booth-toast"

import { FlipbookCutouts } from "@/components/public/flipbook/flipbook-cutouts"
import { FramedPhoto } from "@/components/public/flipbook/framed-photo"
import { FLIPBOOK_BINDING_MARGIN } from "@/lib/flipbook/constants"
import {
  FLIPBOOK_PAGE_WIDTH,
  buildMeta,
  createCoverPng,
  createFlipbookGif,
  createPhotoPagesZip,
  createPhotoPagePng,
  downloadBlob,
  flipbookFilename,
  flipbookGifFilename,
  flipbookPhotosZipFilename,
  type FlipbookMeta,
} from "@/lib/flipbook/export"
import {
  pageAssetAt,
  type FlipbookAsset,
  type FlipbookFrame,
} from "@/lib/flipbook/types"

type FlipDirection = "next" | "prev"

type FlipState = {
  direction: FlipDirection
  from: number
  to: number
  nonce: number
  /** Durasi animasi balik halaman (ms). */
  ms: number
}

type ToastState = {
  id: number
  message: string
  type: ToastType
  duration: number
}

type BusyState = {
  label: string
  progress: number | null
}

type BookPage =
  | { kind: "cover" }
  | { kind: "photo"; index: number }

/** Durasi animasi balik halaman manual (klik/swipe). */
const FLIP_MS = 430

/**
 * Saat putar otomatis, tiap lembar berputar dengan tempo yang terbaca jelas
 * tapi tetap cepat, seperti membalik halaman buku sungguhan.
 */
const AUTOPLAY_FLIP_MS = 480
/** Jeda singkat setelah satu lembar selesai sebelum lembar berikutnya dibalik. */
const AUTOPLAY_REST_MS = 90

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FEF3E2]"

const BTN_PRIMARY = `inline-flex min-h-12 items-center justify-center gap-2 rounded-[2px] bg-[#BF3131] px-5 py-3 text-sm font-semibold text-[#FEF3E2] shadow-[3px_3px_0_#7A1C1C] transition duration-200 hover:-translate-y-0.5 hover:bg-[#A02828] hover:shadow-[4px_4px_0_#7A1C1C] active:translate-y-0 disabled:pointer-events-none disabled:opacity-40 ${FOCUS_RING}`

const BTN_SECONDARY = `inline-flex min-h-11 items-center justify-center gap-2 rounded-[2px] border border-[#BF3131]/35 bg-[#FFFBF3] px-4 py-2.5 text-sm font-semibold text-[#BF3131] transition duration-200 hover:border-[#BF3131] hover:bg-[#FEF3E2] disabled:pointer-events-none disabled:opacity-40 ${FOCUS_RING}`

function pad(value: number): string {
  return String(value).padStart(2, "0")
}

/**
 * Cover/penutup dengan overlay PNG dari admin. Foto pertama/terakhir
 * digambar di belakang overlay; area transparan PNG memperlihatkannya.
 */
/**
 * Cover/penutup dengan overlay PNG dari admin.
 * Area bolong (arsiran) dirender di layar agar terlihat sama seperti di edit
 * cover: foto terlihat melalui area bolong + pola arsiran penanda.
 */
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
      {/* Key per URL mencegah overlay frame lama tertinggal tergambar saat
       * halaman atau frame berganti. */}
      <img
        key={asset.imageUrl}
        src={asset.imageUrl}
        alt=""
        draggable={false}
        decoding="async"
        className="absolute inset-0 z-10 h-full w-full object-cover"
      />
      {/* Area bolong menampilkan foto secara bersih, tanpa arsir penanda
       * cutout yang hanya dibutuhkan saat mengedit cover. */}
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

/**
 * Cover hasil edit yang sudah diratakan. Cover sendiri tanpa foto, tapi area
 * bolongnya transparan sehingga foto layer di bawahnya tetap terlihat. Foto
 * sengaja tetap di bawah cover agar teks/sticker yang menutup area bolong
 * tidak tertimpa foto lagi.
 */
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
    return <OverlayCoverPage photo={photo} asset={asset} meta={meta} total={total} />
  }

  /* Tanpa overlay asset, tampilkan cover polos (foto tetap bisa terlihat sebagai layer bawah bila ada). */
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

function PhotoPage({
  photo,
  preview = null,
  asset,
}: {
  photo: string
  /** Halaman datar hasil komposisi kanvas (foto + overlay sudah menyatu). */
  preview?: string | null
  asset: FlipbookAsset | null
}) {
  /* Halaman foto tampil penuh: hanya foto dan overlay frame, tanpa header,
   * tanggal, atau nomor halaman. Versi datar diprioritaskan supaya pergantian
   * halaman cepat tidak menunggu overlay DOM digambar ulang. */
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

  /* Cadangan sebelum versi datar siap: pita lem kiri tetap disediakan. */
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#FFFBF3]">
      <div
        className="absolute inset-y-0 right-0"
        style={{
          left: `${(FLIPBOOK_BINDING_MARGIN / FLIPBOOK_PAGE_WIDTH) * 100}%`,
        }}
      >
        {asset ? (
          <FramedPhoto photo={photo} asset={asset} />
        ) : (
          <img
            key={photo}
            src={photo}
            alt=""
            draggable={false}
            decoding="async"
            className="h-full w-full object-contain"
          />
        )}
      </div>
    </div>
  )
}

function PageVisual({
  page,
  photos,
  previewPhotos,
  meta,
  frame,
  coverImage,
}: {
  page: BookPage
  photos: string[]
  previewPhotos: string[] | null
  meta: FlipbookMeta
  frame: FlipbookFrame | null
  coverImage: string | null
}) {
  if (page.kind === "cover") {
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
  return (
    <PhotoPage
      photo={photos[page.index]}
      preview={previewPhotos?.[page.index] ?? null}
      asset={pageAssetAt(frame?.pages ?? [], page.index)}
    />
  )
}

function ArrowIcon({
  direction,
  className = "h-5 w-5",
}: {
  direction: FlipDirection
  className?: string
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={`${className} ${direction === "prev" ? "rotate-180" : ""}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  )
}

export function FlipbookViewer({
  photos,
  previewPhotos,
  frame,
  coverImage = null,
  onRetake,
  onEdit,
  onDownloaded,
}: {
  photos: string[]
  /** Foto mentah + overlay frame yang sudah diratakan lewat kanvas. */
  previewPhotos: string[] | null
  frame: FlipbookFrame | null
  /** Cover yang sudah diedit (overlay + dekorasi sudah menyatu). */
  coverImage?: string | null
  onRetake: () => void
  /** Kembali ke meja edit untuk mengubah cover lagi. */
  onEdit: () => void
  /** Dipanggil sekali setelah pengguna berhasil mengunduh hasil flipbook. */
  onDownloaded?: () => void
}) {
  const meta = useMemo(() => buildMeta(), [])
  const bookPages = useMemo<BookPage[]>(
    () => [
      { kind: "cover" },
      ...photos.map((_, index) => ({ kind: "photo" as const, index })),
    ],
    [photos],
  )
  const totalPages = bookPages.length

  const [current, setCurrent] = useState(0)
  const [flip, setFlip] = useState<FlipState | null>(null)
  const [autoplay, setAutoplay] = useState(false)
  /** Disimpan bersama referensi halaman supaya halaman lama tidak dianggap siap. */
  const [readyState, setReadyState] = useState<{
    previewPhotos: string[]
    coverImage: string | null
    frameId: number | null
  } | null>(null)
  const [toast, setToast] = useState<ToastState | null>(null)
  const [busy, setBusy] = useState<BusyState | null>(null)

  const frameId = frame?.id ?? null
  /** False sampai semua halaman datar, cover, dan overlay selesai di-decode. */
  const isReady =
    previewPhotos !== null &&
    readyState !== null &&
    readyState.previewPhotos === previewPhotos &&
    readyState.coverImage === coverImage &&
    readyState.frameId === frameId

  const nonceRef = useRef(0)
  const committedRef = useRef(0)
  const toastIdRef = useRef(0)
  const holdDirRef = useRef<FlipDirection | null>(null)
  const currentRef = useRef(current)
  const flipRef = useRef(flip)
  useEffect(() => {
    currentRef.current = current
  }, [current])
  useEffect(() => {
    flipRef.current = flip
  }, [flip])

  const showToast = useCallback(
    (message: string, type: ToastType = "info", duration = 4000) => {
      toastIdRef.current += 1
      setToast({ id: toastIdRef.current, message, type, duration })
    },
    [],
  )

  const dismissToast = useCallback(() => setToast(null), [])

  /**
   * Semua halaman datar (foto + overlay sudah menyatu) dan cover di-decode
   * lebih dulu. Tanpa ini halaman yang baru dibalik sempat tampil tanpa frame
   * beberapa saat ketika putar cepat.
   */
  useEffect(() => {
    if (!previewPhotos) {
      return
    }
    let cancelled = false
    const urls = new Set<string>()
    for (const photo of previewPhotos) {
      urls.add(photo)
    }
    /* Cover masih memakai foto asli + overlay terpisah. */
    if (photos[0]) {
      urls.add(photos[0])
    }
    if (coverImage) {
      urls.add(coverImage)
    }
    if (frame?.cover) {
      urls.add(frame.cover.imageUrl)
    }
    const images = Array.from(urls, (url) => {
      const image = new window.Image()
      image.decoding = "async"
      image.src = url
      return image
    })
    void Promise.all(
      images.map((image) => image.decode().catch(() => undefined)),
    ).then(() => {
      if (!cancelled) {
        setReadyState({
          previewPhotos,
          coverImage,
          frameId: frame?.id ?? null,
        })
      }
    })
    return () => {
      cancelled = true
    }
  }, [coverImage, frame, frameId, photos, previewPhotos])

  const commitFlip = useCallback((target: FlipState) => {
    if (committedRef.current === target.nonce) {
      return
    }
    committedRef.current = target.nonce
    setCurrent(target.to)
    setFlip(null)
  }, [])

  const triggerFlip = useCallback((direction: FlipDirection) => {
    const cur = currentRef.current
    if (flipRef.current) return false
    if (direction === "next") {
      if (cur >= totalPages - 1) return false
      nonceRef.current += 1
      setFlip({ direction: "next", from: cur, to: cur + 1, nonce: nonceRef.current, ms: FLIP_MS })
    } else {
      if (cur <= 0) return false
      nonceRef.current += 1
      setFlip({ direction: "prev", from: cur, to: cur - 1, nonce: nonceRef.current, ms: FLIP_MS })
    }
    return true
  }, [totalPages])

  const goNext = useCallback(() => {
    setAutoplay(false)
    triggerFlip("next")
  }, [triggerFlip])

  const goPrev = useCallback(() => {
    setAutoplay(false)
    triggerFlip("prev")
  }, [triggerFlip])

  /* Saat ditekan-tahan, lanjutkan flip beruntun sampai dilepas. */
  useEffect(() => {
    if (flip || !holdDirRef.current || autoplay) return
    const dir = holdDirRef.current
    const id = window.setTimeout(() => {
      if (holdDirRef.current === dir && !flipRef.current) triggerFlip(dir)
    }, 20)
    return () => window.clearTimeout(id)
  }, [flip, autoplay, triggerFlip])

  /**
   * Putar seperti buku: lembar dibalik satu per satu (3D) dari cover menuju
   * foto terakhir dengan tempo yang terbaca, lalu berhenti di foto terakhir.
   * Tombol yang sama dipakai untuk jeda, lanjut, atau memutar ulang dari cover.
   */
  const toggleAutoplay = useCallback(() => {
    if (autoplay) {
      setAutoplay(false)
      return
    }
    if (!isReady) {
      return
    }
    if (photos.length === 0) {
      return
    }
    /* Di halaman terakhir, ulang dari cover agar lembar cover ikut terbalik. */
    setCurrent((value) => (value >= photos.length ? 0 : value))
    setAutoplay(true)
  }, [autoplay, isReady, photos.length])

  useEffect(() => {
    if (!flip) {
      return
    }
    /* Cadangan bila animationend tidak terpicu (mis. tab tidak aktif). */
    const timer = window.setTimeout(() => commitFlip(flip), flip.ms + 100)
    return () => window.clearTimeout(timer)
  }, [commitFlip, flip])

  /* Autoplay: balik lembar satu per satu dengan putaran 3D yang terbaca,
   * dimulai dari cover. Setelah satu balikan selesai (flip === null), beri
   * jeda singkat lalu lembar berikutnya dibalik. Berhenti di foto terakhir. */
  useEffect(() => {
    if (!autoplay || flip || !isReady || photos.length === 0) {
      return
    }
    const timer = window.setTimeout(() => {
      if (current >= totalPages - 1) {
        setAutoplay(false)
        return
      }
      nonceRef.current += 1
      setFlip({
        direction: "next",
        from: current,
        to: current + 1,
        nonce: nonceRef.current,
        ms: AUTOPLAY_FLIP_MS,
      })
    }, AUTOPLAY_REST_MS)
    return () => window.clearTimeout(timer)
  }, [autoplay, current, flip, isReady, photos.length, totalPages])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target
      if (
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return
      }
      if (event.key === "ArrowRight") {
        event.preventDefault()
        goNext()
      } else if (event.key === "ArrowLeft") {
        event.preventDefault()
        goPrev()
      } else if (event.key === " ") {
        event.preventDefault()
        toggleAutoplay()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [goNext, goPrev, toggleAutoplay])

  const handleAnimationEnd = (event: AnimationEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || !flip) {
      return
    }
    commitFlip(flip)
  }

  const stopHold = useCallback(() => {
    holdDirRef.current = null
  }, [])

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - rect.left
    const dir: FlipDirection = x >= rect.width / 2 ? "next" : "prev"
    holdDirRef.current = dir
    setAutoplay(false)
    triggerFlip(dir)
  }

  const handlePointerUp = () => {
    stopHold()
  }

  const currentLabel =
    current === 0 ? "Cover" : `Halaman ${current} dari ${photos.length}`

  const handleDownloadPage = async () => {
    if (busy) return
    setBusy({ label: "Menyiapkan halaman...", progress: null })
    try {
      const blob =
        current === 0
          ? await createCoverPng(photos, meta, frame, coverImage)
          : await createPhotoPagePng(photos, meta, current - 1, frame)
      const suffix = current === 0 ? "cover" : `halaman-${pad(current)}`
      downloadBlob(blob, flipbookFilename(suffix))
      showToast("Halaman flipbook tersimpan.", "success", 2500)
      onDownloaded?.()
    } catch {
      showToast("Gagal menyiapkan halaman. Coba lagi.", "error")
    } finally {
      setBusy(null)
    }
  }

  const handleDownloadAll = async () => {
    if (busy) return
    setBusy({
      label: "Menyiapkan cover & foto...",
      progress: 0,
    })
    try {
      const blob = await createPhotoPagesZip(
        photos,
        meta,
        frame,
        (progress, label) => setBusy({ label, progress }),
        coverImage,
      )
      downloadBlob(blob, flipbookPhotosZipFilename())
      showToast(
        `Cover + ${photos.length} foto tersimpan dalam satu file ZIP.`,
        "success",
        4000,
      )
      onDownloaded?.()
    } catch {
      showToast("Gagal menyiapkan file ZIP. Coba lagi.", "error")
    } finally {
      setBusy(null)
    }
  }

  const handleDownloadGif = async () => {
    if (busy) return
    setBusy({ label: "Menyiapkan GIF...", progress: 0 })
    try {
      const blob = await createFlipbookGif({
        photos,
        meta,
        frame,
        onProgress: (progress, label) =>
          setBusy({ label, progress: Math.min(99, progress) }),
      })
      downloadBlob(blob, flipbookGifFilename())
      showToast("GIF flipbook siap dibagikan.", "success", 3500)
      onDownloaded?.()
    } catch {
      showToast("GIF gagal dibuat. Coba lagi.", "error")
    } finally {
      setBusy(null)
    }
  }

  const baseIndex = flip
    ? flip.direction === "next"
      ? flip.to
      : flip.from
    : current
  const leafIndex = flip
    ? flip.direction === "next"
      ? flip.from
      : flip.to
    : null

  return (
    <div className="relative">
      {toast ? (
        <BoothToast
          key={toast.id}
          message={toast.message}
          type={toast.type}
          duration={toast.duration}
          onDone={dismissToast}
        />
      ) : null}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={onEdit}
                aria-label="Kembali untuk edit cover"
                className={`inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full border border-[#BF3131]/30 bg-[#FFFBF3] px-2.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#BF3131] transition hover:bg-[#BF3131] hover:text-[#FEF3E2] ${FOCUS_RING}`}
              >
                <ArrowIcon direction="prev" className="h-4 w-4" />
                Edit
              </button>
              <h2 className="text-2xl font-extrabold leading-tight tracking-[-0.03em] text-[#2A0A0A] sm:text-3xl">
                Siap diputar.
              </h2>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-1.5">
              {frame ? (
                <span className="border border-[#BF3131]/25 bg-[#FEF3E2] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#BF3131]">
                  {frame.name}
                </span>
              ) : null}
              <span className="border border-[#BF3131]/25 bg-[#FFFBF3] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#7A5A50]">
                {photos.length} frame
              </span>
            </div>
          </div>

          <div className="flipbook-showcase relative mt-5 rounded-[14px] border border-[#BF3131]/10 px-4 pb-5 pt-7 sm:px-10 sm:pb-6 sm:pt-10">
            <div
              className="flipbook-stage cursor-pointer touch-pan-y select-none"
              onPointerDown={handlePointerDown}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              onPointerCancel={() => {
                stopHold()
              }}
            >
              <div
                className="flipbook-book relative mx-auto aspect-video w-full max-w-[500px]"
                style={
                  {
                    "--flip-ms": `${flip?.ms ?? FLIP_MS}ms`,
                    "--read-progress": Math.min(
                      1,
                      Math.max(0, current / Math.max(1, totalPages - 1)),
                    ),
                  } as CSSProperties
                }
              >
              {/* Bentuk fisik flipbook: bayangan kontak, papan cover, blok
               * halaman yang tebal, dan punggung buku di sisi kiri. */}
              <span aria-hidden="true" className="flipbook-contact-shadow" />
              <div aria-hidden="true" className="flipbook-cover-board" />
              <div aria-hidden="true" className="flipbook-page-block" />
              <div aria-hidden="true" className="flipbook-spine" />

              <div
                className="flipbook-page-window absolute inset-0 overflow-hidden rounded-[3px]"
                aria-live={autoplay ? "off" : "polite"}
              >
                <PageVisual
                  page={bookPages[baseIndex]}
                  photos={photos}
                  previewPhotos={previewPhotos}
                  meta={meta}
                  frame={frame}
                  coverImage={coverImage}
                />
                <span aria-hidden="true" className="flipbook-gutter" />
                {/* Bayangan di halaman bawah saat lembar di atasnya terangkat. */}
                {flip ? (
                  <span
                    aria-hidden="true"
                    className={`flipbook-under-shadow ${
                      flip.direction === "next"
                        ? "flipbook-under-shadow--next"
                        : "flipbook-under-shadow--prev"
                    }`}
                  />
                ) : null}
                {/* Lipatan pojok: isyarat "halaman ini bisa dibalik". Hilang
                 * saat lembar terangkat supaya tidak ada dua lipatan. */}
                {flip || autoplay ? null : (
                  <span aria-hidden="true" className="flipbook-page-curl" />
                )}
              </div>

              {!isReady ? (
                <div className="absolute inset-0 z-[4] flex items-center justify-center rounded-[3px] bg-[#FEF3E2]/92">
                  <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#7A5A50]">
                    Menyiapkan halaman…
                  </span>
                </div>
              ) : null}

              {/* Bayangan jatuh ke halaman bawah, mengikuti arah balik. */}
              {flip ? (
                <div
                  aria-hidden="true"
                  className={`flipbook-cast-shadow ${
                    flip.direction === "next"
                      ? "flipbook-cast-shadow--next"
                      : "flipbook-cast-shadow--prev"
                  }`}
                />
              ) : null}

              {flip && leafIndex !== null ? (
                <div
                  key={flip.nonce}
                  className="flipbook-flip-clip absolute inset-0 z-[3] overflow-hidden rounded-[3px]"
                >
                  <div
                    onAnimationEnd={handleAnimationEnd}
                    className={`flipbook-leaf overflow-hidden rounded-[3px] ring-1 ring-[#2A0A0A]/10 ${
                      flip.direction === "next"
                        ? "flipbook-leaf--next"
                        : "flipbook-leaf--prev"
                    }`}
                  >
                    {/* Depan lembar: halaman yang sedang dibalik pergi. */}
                    <div className="flipbook-leaf-face flipbook-leaf-face--front absolute inset-0">
                      <PageVisual
                        page={bookPages[leafIndex]}
                        photos={photos}
                        previewPhotos={previewPhotos}
                        meta={meta}
                        frame={frame}
                        coverImage={coverImage}
                      />
                      <div aria-hidden="true" className="flipbook-leaf-shade" />
                      <div aria-hidden="true" className="flipbook-leaf-specular" />
                      <div aria-hidden="true" className="flipbook-leaf-fold" />
                    </div>
                    {/* Belakang lembar: halaman di sisi lain kertas, jadi saat
                     * lembar melewati 90deg isinya menyambung tanpa celah
                     * kosong seperti membalik kertas sungguhan. */}
                    <div className="flipbook-leaf-face flipbook-leaf-face--back absolute inset-0">
                      <PageVisual
                        page={
                          bookPages[
                            flip.direction === "next" ? flip.to : flip.from
                          ]
                        }
                        photos={photos}
                        previewPhotos={previewPhotos}
                        meta={meta}
                        frame={frame}
                        coverImage={coverImage}
                      />
                      <div aria-hidden="true" className="flipbook-leaf-back-tint" />
                    </div>
                  </div>
                </div>
              ) : null}
              </div>
            </div>

            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={goPrev}
                disabled={current === 0}
                aria-label="Halaman sebelumnya"
                className={`flex h-10 w-10 items-center justify-center rounded-full border border-[#BF3131]/30 bg-[#FFFBF3] text-[#BF3131] transition hover:border-[#BF3131] hover:bg-[#BF3131] hover:text-[#FEF3E2] disabled:pointer-events-none disabled:opacity-35 ${FOCUS_RING}`}
              >
                <ArrowIcon direction="prev" className="h-4 w-4" />
              </button>
              <p className="min-w-[10rem] text-center text-[11px] font-bold uppercase tracking-[0.18em] text-[#7A5A50]">
                {currentLabel}
              </p>
              <button
                type="button"
                onClick={goNext}
                disabled={current >= totalPages - 1}
                aria-label="Halaman berikutnya"
                className={`flex h-10 w-10 items-center justify-center rounded-full border border-[#BF3131]/30 bg-[#FFFBF3] text-[#BF3131] transition hover:border-[#BF3131] hover:bg-[#BF3131] hover:text-[#FEF3E2] disabled:pointer-events-none disabled:opacity-35 ${FOCUS_RING}`}
              >
                <ArrowIcon direction="next" className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={toggleAutoplay}
              disabled={!isReady}
              className={BTN_SECONDARY}
            >
              {autoplay ? (
                <>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="h-4 w-4"
                    fill="currentColor"
                  >
                    <rect x="6" y="5" width="4" height="14" rx="0.5" />
                    <rect x="14" y="5" width="4" height="14" rx="0.5" />
                  </svg>
                  Jeda putar
                </>
              ) : (
                <>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="h-4 w-4"
                    fill="currentColor"
                  >
                    <path d="M8 5.5v13l11-6.5z" />
                  </svg>
                  {!isReady
                    ? "Menyiapkan…"
                    : current >= photos.length
                      ? "Putar ulang"
                      : "Putar otomatis"}
                </>
              )}
            </button>
            <button type="button" onClick={onRetake} className={BTN_SECONDARY}>
              Rekam ulang
            </button>
          </div>

          <p className="mt-3 text-center text-[10px] font-medium uppercase tracking-[0.14em] text-[#9A7A72]">
            Tekan sisi kanan/kiri flipbook atau pakai tombol ← → di keyboard.
          </p>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-6">
          <div className="border border-[#BF3131]/25 bg-[#FFFBF3] p-4 shadow-[0_20px_50px_-40px_rgba(42,10,10,0.7)]">
            <h3 className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#BF3131]">
              Bawa pulang
            </h3>
            <div className="mt-3 grid gap-2">
              <button
                type="button"
                onClick={handleDownloadAll}
                disabled={Boolean(busy)}
                className={BTN_PRIMARY}
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 3v10M8 9l4 4 4-4M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
                </svg>
                Unduh semua (cover + {photos.length} foto)
              </button>
              <button
                type="button"
                onClick={handleDownloadPage}
                disabled={Boolean(busy)}
                className={BTN_SECONDARY}
              >
                Unduh halaman ini
              </button>
              <button
                type="button"
                onClick={handleDownloadGif}
                disabled={Boolean(busy)}
                className={BTN_SECONDARY}
              >
                Unduh GIF flipbook
              </button>
            </div>

            {busy ? (
              <div className="mt-3" role="status" aria-live="polite">
                <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#7A5A50]">
                  <span>{busy.label}</span>
                  {busy.progress !== null ? (
                    <span className="tabular-nums">{busy.progress}%</span>
                  ) : null}
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#BF3131]/15">
                  <div
                    className={`h-full rounded-full bg-[#BF3131] transition-all duration-300 ${
                      busy.progress === null ? "w-1/3 animate-pulse" : ""
                    }`}
                    style={
                      busy.progress === null
                        ? undefined
                        : { width: `${busy.progress}%` }
                    }
                  />
                </div>
              </div>
            ) : (
              <p className="mt-3 text-xs leading-relaxed text-[#7A5A50]">
                Unduh semua (cover + seluruh halaman), halaman aktif, atau GIF
                beranimasi. Semua diproses di perangkatmu.
              </p>
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}