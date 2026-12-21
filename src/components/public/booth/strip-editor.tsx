"use client"

/* eslint-disable @next/next/no-img-element */

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react"

import type { BoothSticker } from "@/lib/booth/types"
import type { BoothBackground } from "@/lib/backgrounds/types"
import {
  FRAME_THEME_BACKGROUND_ID,
  ORIGINAL_BACKGROUND_ID,
  PLAIN_BACKGROUNDS,
  backgroundLabel,
  isBackgroundActive,
  plainBackgroundId,
  uploadedBackgroundId,
} from "@/lib/booth/backgrounds"
import {
  STRIP_FILTERS,
  TEXT_COLORS,
  composeDecoratedStrip,
  createOverlayId,
  isLightColor,
  stripFilterCss,
  type StripFilterValue,
  type StripOverlay,
} from "@/lib/booth/decorate"
import {
  STRIP_FONTS,
  STRIP_FONT_GROUPS,
  STRIP_FONT_VARIABLES,
  stripFontFamily,
  stripFontOption,
  stripFontWeight,
  type StripFont,
  type StripFontGroup,
} from "@/lib/booth/strip-fonts"
import {
  constrainPoseToSlot,
  createPosePlacement,
  getPoseClipPath,
  normalizeSlot,
} from "@/lib/booth/slot-pose"
import { createPoseOverlay } from "@/lib/booth/pose-overlay"
import { loadImage } from "@/lib/frames/image"
import { getSlotOuterSize } from "@/lib/frames/rotation"
import type { FrameSlot } from "@/lib/frames/types"
import type { BoothPoseReference } from "@/lib/pose-references/types"

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFBF3]"

const BTN_PRIMARY = `inline-flex min-h-11 items-center justify-center gap-2 rounded-[2px] bg-[#BF3131] px-4 py-2.5 text-sm font-semibold text-[#FEF3E2] shadow-[3px_3px_0_#7A1C1C] transition hover:-translate-y-0.5 hover:bg-[#A02828] hover:shadow-[4px_4px_0_#7A1C1C] active:translate-y-0 disabled:pointer-events-none disabled:opacity-50 ${FOCUS_RING}`

const BTN_GHOST = `inline-flex min-h-10 items-center justify-center gap-1.5 rounded-[2px] px-3 py-2 text-xs font-semibold text-[#7A3E32] transition hover:bg-[#BF3131]/8 hover:text-[#2A0A0A] ${FOCUS_RING}`

const INPUT_CLASS =
  "min-h-11 w-full rounded-[2px] border border-[#BF3131]/30 bg-[#FFFBF3] px-3 py-2.5 text-sm text-[#2A0A0A] placeholder:text-[#9A7568] transition focus:border-[#BF3131] focus:outline-none focus:ring-2 focus:ring-[#BF3131]/20"

const ICON_BTN_DANGER = `flex h-8 w-8 shrink-0 items-center justify-center rounded-[2px] text-[#BF3131] transition hover:bg-[#BF3131]/12 ${FOCUS_RING}`

const EYEBROW =
  "flex items-center gap-2 text-[9px] font-bold uppercase tracking-[0.22em] text-[#7A5A50]"

const EYEBROW_RULE = "h-px flex-1 bg-[#BF3131]/15"

type EditorTab = "teks" | "sticker" | "pose" | "latar"

const MIN_SIZE = 0.02
const MAX_SIZE = 0.6
const MIN_PREVIEW_ZOOM = 1
const MAX_PREVIEW_ZOOM = 3
const PREVIEW_ZOOM_STEP = 0.25

/** Offset untuk objek baru supaya tidak selalu menumpuk di tengah strip. */
const TEXT_DROP_OFFSETS = [0, 0.13, -0.13, 0.25, -0.25]

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

function clampSize(value: number): number {
  return Math.min(MAX_SIZE, Math.max(MIN_SIZE, value))
}

function normalizeRotation(value: number): number {
  return ((((Math.round(value) + 180) % 360) + 360) % 360) - 180
}

function getOverlayElement(
  stage: HTMLDivElement,
  overlayId: string,
): HTMLElement | null {
  return (
    Array.from(stage.querySelectorAll<HTMLElement>("[data-overlay-id]")).find(
      (element) => element.dataset.overlayId === overlayId,
    ) ?? null
  )
}

function constrainStickerToFrame(
  current: StripOverlay,
  candidate: StripOverlay,
  stageRect: DOMRect,
  dimensions: { width: number; height: number },
): StripOverlay {
  if (
    current.type !== "sticker" ||
    candidate.type !== "sticker" ||
    dimensions.width <= 0 ||
    dimensions.height <= 0 ||
    stageRect.width <= 0 ||
    stageRect.height <= 0
  ) {
    return candidate
  }

  const currentSize = Math.max(current.size, Number.EPSILON)
  const requestedSize = clampSize(candidate.size)
  const requestedScale = requestedSize / currentSize
  const requestedBounds = getSlotOuterSize({
    w: dimensions.width * requestedScale,
    h: dimensions.height * requestedScale,
    rotation: candidate.rotation,
  })
  const fitScale = Math.min(
    1,
    Math.max(0, stageRect.width - 8) / requestedBounds.w,
    Math.max(0, stageRect.height - 8) / requestedBounds.h,
  )
  const size = Math.max(0.001, requestedSize * fitScale)
  const fittedScale = size / currentSize
  const fittedBounds = getSlotOuterSize({
    w: dimensions.width * fittedScale,
    h: dimensions.height * fittedScale,
    rotation: candidate.rotation,
  })
  const halfWidth = fittedBounds.w / (2 * stageRect.width)
  const halfHeight = fittedBounds.h / (2 * stageRect.height)

  return {
    ...candidate,
    size,
    x: Math.min(1 - halfWidth, Math.max(halfWidth, candidate.x)),
    y: Math.min(1 - halfHeight, Math.max(halfHeight, candidate.y)),
  }
}

function layerLabel(overlay: StripOverlay): string {
  if (overlay.type === "text") {
    const text = (overlay.text ?? "").replace(/\s+/g, " ").trim()
    return text.length > 16 ? `${text.slice(0, 16)}…` : text || "Teks"
  }
  if (overlay.type === "pose") return overlay.label ?? "Pose"
  return overlay.label ?? "Sticker"
}

type PoseStageContext = {
  slots: FrameSlot[]
  frameWidth: number
  frameHeight: number
}

/** Pose dikunci di dalam area slot-nya; sticker tetap di dalam bingkai. */
function constrainOverlay(
  current: StripOverlay,
  candidate: StripOverlay,
  stageRect: DOMRect | null,
  dimensions: { width: number; height: number } | null,
  poseContext: PoseStageContext | null,
): StripOverlay {
  if (candidate.type === "pose") {
    if (!poseContext) return candidate
    const slot =
      candidate.slotIndex !== undefined
        ? poseContext.slots[candidate.slotIndex]
        : undefined
    const normalized = slot
      ? normalizeSlot(slot, poseContext.frameWidth, poseContext.frameHeight)
      : null
    const aspect = candidate.aspectRatio ?? current.aspectRatio ?? 1
    if (!normalized) return candidate
    const stripAspect = poseContext.frameHeight / poseContext.frameWidth
    const next = constrainPoseToSlot(
      {
        x: candidate.x,
        y: candidate.y,
        size: candidate.size,
        rotation: candidate.rotation,
      },
      aspect,
      normalized,
      stripAspect,
    )
    return { ...candidate, x: next.x, y: next.y, size: next.size }
  }
  if (candidate.type === "sticker" && dimensions && stageRect) {
    return constrainStickerToFrame(current, candidate, stageRect, dimensions)
  }
  return candidate
}

function layerFontWeight(font: StripFont | undefined): number {
  return stripFontWeight(font)
}

/** Baris lipat di panel kanan supaya alat tidak memakan tempat. */
function EditorSection({
  title,
  meta,
  children,
  defaultOpen = false,
}: {
  title: string
  meta?: string
  children: ReactNode
  defaultOpen?: boolean
}) {
  return (
    <details
      open={defaultOpen}
      className="group overflow-hidden rounded-[3px] border border-[#BF3131]/25 bg-[#FFFBF3] open:border-[#BF3131]/40"
    >
      <summary
        className={`flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 py-2 transition hover:bg-[#FEF3E2]/70 [&::-webkit-details-marker]:hidden ${FOCUS_RING}`}
      >
        <span className="min-w-0 flex-1 truncate text-[10px] font-bold uppercase tracking-[0.16em] text-[#7A3E32]">
          {title}
        </span>
        {meta ? (
          <span className="shrink-0 rounded-full bg-[#FEF3E2] px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[#2A0A0A]">
            {meta}
          </span>
        ) : null}
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="h-3.5 w-3.5 shrink-0 text-[#BF3131] transition-transform group-open:rotate-180"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </summary>
      <div className="border-t border-[#BF3131]/12 px-3 py-3">{children}</div>
    </details>
  )
}

export function StripEditor({
  baseImage,
  stickers,
  poseReferences = [],
  initialOverlays,
  initialFilter,
  onClose,
  onApply,
  eyebrow = "Meja cetak",
  title = "Rapikan strip dulu",
  description = "Pilih objek untuk mengatur letak, font, dan warna. Perbesar pratinjau untuk mengedit objek kecil.",
  previewLabel = "Pratinjau strip",
  applyLabel = "Keluarkan strip",
  applyBusyLabel = "Menyiapkan…",
  showStickers = true,
  showFilters = true,
  initialAspectRatio,
  underlayImage,
  stageOverlay,
  poseSlots,
  frameWidth,
  frameHeight,
  frameOverlayImage,
  backgrounds = [],
  activeBackgroundId = ORIGINAL_BACKGROUND_ID,
  onSelectBackground,
  backgroundBusy = false,
  backgroundProgress = null,
  frameThemeSwatch,
}: {
  baseImage: string
  stickers: BoothSticker[]
  /** Referensi pose yang bisa dimasukkan ke slot frame dari meja edit. */
  poseReferences?: BoothPoseReference[]
  initialOverlays: StripOverlay[]
  initialFilter: StripFilterValue
  onClose: () => void
  onApply: (result: {
    image: string
    overlays: StripOverlay[]
    filter: StripFilterValue
  }) => void
  /** Label kecil di atas judul editor. */
  eyebrow?: string
  /** Judul panel edit. */
  title?: string
  /** Penjelasan singkat di bawah judul. */
  description?: string
  /** Label area pratinjau. */
  previewLabel?: string
  /** Label tombol simpan. */
  applyLabel?: string
  /** Label tombol simpan saat sedang memproses. */
  applyBusyLabel?: string
  /** Sembunyikan tab sticker bila katalog sticker tidak dimuat. */
  showStickers?: boolean
  /** Sembunyikan seluruh pilihan filter foto (mis. edit cover flipbook). */
  showFilters?: boolean
  /**
   * Rasio gambar dasar bila sudah diketahui sebelum modal dibuka. Tanpa ini
   * pratinjau sempat memakai rasio bawaan strip lalu meloncat ke rasio asli
   * setelah gambar selesai dimuat.
   */
  initialAspectRatio?: number
  /** Gambar di belakang baseImage (mis. foto layer bawah yang terlihat lewat lubang cover). */
  underlayImage?: string | null
  /** Overlay non-interaktif di atas gambar (mis. arsiran area bolong cover). */
  stageOverlay?: ReactNode
  /** Slot frame, dipakai untuk mengunci pose di dalam area slot foto. */
  poseSlots?: FrameSlot[]
  frameWidth?: number
  frameHeight?: number
  /** Gambar frame transparan, digambar ulang di atas pose supaya pose di belakang frame. */
  frameOverlayImage?: string | null
  /** Latar gambar aktif dari admin untuk opsi ganti latar (khusus photostrip). */
  backgrounds?: BoothBackground[]
  /** ID latar terpilih saat ini. */
  activeBackgroundId?: string
  /** Bila diisi, tab "Latar" ganti latar AI ditampilkan di meja edit. */
  onSelectBackground?: (backgroundId: string) => void
  backgroundBusy?: boolean
  backgroundProgress?: { percent: number; text: string } | null
  /** Gradien swatch untuk tombol tema frame. */
  frameThemeSwatch?: string
}) {
  const showBackgroundTab = typeof onSelectBackground === "function"
  const poseContext: PoseStageContext | null =
    poseSlots && frameWidth && frameHeight
      ? { slots: poseSlots, frameWidth, frameHeight }
      : null
  /* Tab pose di meja edit hanya muncul bila pengguna memang memakai pose di
   * booth. Tanpa pose, meja edit tidak menampilkan opsi pose sama sekali. */
  const hasPoseOverlay = initialOverlays.some(
    (overlay) => overlay.type === "pose",
  )
  const canAddPoses = Boolean(
    hasPoseOverlay &&
      poseContext &&
      poseSlots &&
      poseSlots.length > 0 &&
      poseReferences.length > 0,
  )
  const [overlays, setOverlays] = useState<StripOverlay[]>(() =>
    initialOverlays.map((overlay) => ({ ...overlay })),
  )
  const [filter, setFilter] = useState<StripFilterValue>(initialFilter)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [tab, setTab] = useState<EditorTab>("teks")
  const [toolsOpen, setToolsOpen] = useState(false)
  const [filterOpen, setFilterOpen] = useState(true)
  const [poseSlot, setPoseSlot] = useState(0)
  const [addingPoseId, setAddingPoseId] = useState<number | null>(null)
  const [fontGroup, setFontGroup] = useState<StripFontGroup | "all">("all")
  const [aspectRatio, setAspectRatio] = useState(() =>
    initialAspectRatio && Number.isFinite(initialAspectRatio) && initialAspectRatio > 0
      ? initialAspectRatio
      : 4 / 5,
  )
  const [previewZoom, setPreviewZoom] = useState(MIN_PREVIEW_ZOOM)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const stageRef = useRef<HTMLDivElement | null>(null)
  const dragCleanupRef = useRef<(() => void) | null>(null)
  const textInputRef = useRef<HTMLTextAreaElement | null>(null)
  const shouldFocusTextRef = useRef(false)

  const selected = overlays.find((overlay) => overlay.id === selectedId) ?? null
  const currentColor = (selected?.color ?? "#FFFFFF").toUpperCase()
  const activeFilterLabel =
    STRIP_FILTERS.find((option) => option.value === filter)?.label ?? "Asli"
  const poseSlotCount = poseSlots?.length ?? 0
  const activePoseSlot = Math.min(poseSlot, Math.max(poseSlotCount - 1, 0))
  const poseOverlays = overlays.filter((overlay) => overlay.type === "pose")
  const activeBackgroundLabel = backgroundLabel(
    activeBackgroundId,
    backgrounds,
  )

  useEffect(() => {
    let cancelled = false
    void loadImage(baseImage)
      .then((image) => {
        const width = image.naturalWidth || image.width
        const height = image.naturalHeight || image.height
        if (!cancelled && width > 0 && height > 0) {
          setAspectRatio(width / height)
        }
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [baseImage])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      if (toolsOpen) {
        setToolsOpen(false)
        return
      }
      onClose()
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [onClose, toolsOpen])

  /* Kunci gulir halaman di belakang editor. Tanpa ini, roda tetikus yang
   * mentok di panel edit merambat ke halaman utama. */
  useEffect(() => {
    const body = document.body
    const root = document.documentElement
    const previousOverflow = body.style.overflow
    const previousPaddingRight = body.style.paddingRight
    const previousRootOverflow = root.style.overflow
    const scrollbarWidth = window.innerWidth - root.clientWidth
    root.style.overflow = "hidden"
    body.style.overflow = "hidden"
    if (scrollbarWidth > 0) {
      body.style.paddingRight = `${scrollbarWidth}px`
    }
    return () => {
      root.style.overflow = previousRootOverflow
      body.style.overflow = previousOverflow
      body.style.paddingRight = previousPaddingRight
    }
  }, [])

  useEffect(() => {
    return () => dragCleanupRef.current?.()
  }, [])

  /* Fokuskan kolom isi teks tepat setelah objek baru ditambahkan. */
  useEffect(() => {
    if (!shouldFocusTextRef.current) return
    shouldFocusTextRef.current = false
    const input = textInputRef.current
    if (!input) return
    input.focus()
    input.select()
  }, [selectedId])

  const visibleFonts = useMemo(
    () =>
      fontGroup === "all"
        ? STRIP_FONTS
        : STRIP_FONTS.filter((option) => option.group === fontGroup),
    [fontGroup],
  )

  /** Satu klik = satu objek teks, langsung siap diketik. */
  function addText() {
    const textCount = overlays.filter(
      (overlay) => overlay.type === "text",
    ).length
    const offset = TEXT_DROP_OFFSETS[textCount % TEXT_DROP_OFFSETS.length]
    const overlay: StripOverlay = {
      id: createOverlayId(),
      type: "text",
      text: "Teks baru",
      x: 0.5,
      y: clamp01(0.5 + offset),
      size: 0.075,
      rotation: 0,
      color: "#FFFFFF",
      font: "display",
    }
    setOverlays((current) => [...current, overlay])
    setSelectedId(overlay.id)
    setTab("teks")
    shouldFocusTextRef.current = true
  }

  function addSticker(sticker: BoothSticker) {
    const overlay: StripOverlay = {
      id: createOverlayId(),
      type: "sticker",
      x: 0.5,
      y: 0.5,
      size: 0.18,
      rotation: 0,
      stickerId: sticker.id,
      imageUrl: sticker.imageUrl,
      label: sticker.name,
    }
    setOverlays((current) => [...current, overlay])
    setSelectedId(overlay.id)
    setTab("sticker")
  }

  function updateSelected(patch: Partial<StripOverlay>) {
    if (!selectedId) return
    const stage = stageRef.current
    const element = stage ? getOverlayElement(stage, selectedId) : null
    const stageRect = stage?.getBoundingClientRect()
    const dimensions = element
      ? { width: element.offsetWidth, height: element.offsetHeight }
      : null
    setOverlays((current) =>
      current.map((overlay) => {
        if (overlay.id !== selectedId) return overlay
        const candidate = { ...overlay, ...patch }
        return constrainOverlay(
          overlay,
          candidate,
          stageRect ?? null,
          dimensions,
          poseContext,
        )
      }),
    )
  }

  function removeOverlay(id: string) {
    setOverlays((current) => current.filter((overlay) => overlay.id !== id))
    setSelectedId((current) => (current === id ? null : current))
  }

  async function addPose(reference: BoothPoseReference) {
    if (!poseSlots || frameWidth === undefined || frameHeight === undefined) return
    if (addingPoseId !== null) return
    setAddingPoseId(reference.id)
    setError(null)
    try {
      const overlay = await createPoseOverlay(
        reference,
        activePoseSlot,
        poseSlots,
        frameWidth,
        frameHeight,
      )
      setOverlays((current) => [...current, overlay])
      setSelectedId(overlay.id)
      setTab("pose")
    } catch {
      setError("Gagal menambahkan pose. Coba lagi.")
    } finally {
      setAddingPoseId(null)
    }
  }

  /** Pindahkan pose ke slot lain dengan posisi awal di tengah slot tujuan. */
  function changePoseSlot(overlay: StripOverlay, nextSlotIndex: number) {
    if (overlay.type !== "pose" || !poseContext) return
    if (overlay.slotIndex === nextSlotIndex) return
    const slot = poseContext.slots[nextSlotIndex]
    if (!slot) return
    const normalized = normalizeSlot(
      slot,
      poseContext.frameWidth,
      poseContext.frameHeight,
    )
    if (!normalized) return
    const placement = createPosePlacement(
      normalized,
      poseContext.frameHeight / poseContext.frameWidth,
      overlay.aspectRatio ?? 1,
    )
    setOverlays((current) =>
      current.map((item) =>
        item.id === overlay.id
          ? {
              ...item,
              slotIndex: nextSlotIndex,
              x: placement.x,
              y: placement.y,
              size: placement.size,
              rotation: placement.rotation,
            }
          : item,
      ),
    )
  }

  function duplicateSelected() {
    if (!selected) return
    const candidate: StripOverlay = {
      ...selected,
      id: createOverlayId(),
      x: clamp01(selected.x + 0.04),
      y: clamp01(selected.y + 0.04),
    }
    const stage = stageRef.current
    const element = stage ? getOverlayElement(stage, selected.id) : null
    const stageRect = stage?.getBoundingClientRect()
    const copy = constrainOverlay(
      selected,
      candidate,
      stageRect ?? null,
      element
        ? { width: element.offsetWidth, height: element.offsetHeight }
        : null,
      poseContext,
    )
    setOverlays((current) => [...current, copy])
    setSelectedId(copy.id)
  }

  function handleStickerLoad(overlayId: string) {
    const stage = stageRef.current
    if (!stage) return
    const element = getOverlayElement(stage, overlayId)
    if (!element) return
    const stageRect = stage.getBoundingClientRect()
    const dimensions = {
      width: element.offsetWidth,
      height: element.offsetHeight,
    }

    setOverlays((current) =>
      current.map((overlay) =>
        overlay.id === overlayId
          ? constrainOverlay(overlay, overlay, stageRect, dimensions, poseContext)
          : overlay,
      ),
    )
  }

  function moveSelected(direction: "front" | "back") {
    if (!selectedId) return
    setOverlays((current) => {
      const index = current.findIndex((overlay) => overlay.id === selectedId)
      if (index === -1) return current
      const target = direction === "front" ? index + 1 : index - 1
      if (target < 0 || target >= current.length) return current
      const next = [...current]
      const [item] = next.splice(index, 1)
      next.splice(target, 0, item)
      return next
    })
  }

  function startDrag(event: React.PointerEvent, overlay: StripOverlay) {
    const stage = stageRef.current
    if (!stage) return
    event.preventDefault()
    event.stopPropagation()
    setSelectedId(overlay.id)

    const element = getOverlayElement(stage, overlay.id)
    const rect = stage.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return
    const dimensions = element
      ? { width: element.offsetWidth, height: element.offsetHeight }
      : null
    const offsetX = (event.clientX - rect.left) / rect.width - overlay.x
    const offsetY = (event.clientY - rect.top) / rect.height - overlay.y

    dragCleanupRef.current?.()

    const handleMove = (moveEvent: PointerEvent) => {
      const x = (moveEvent.clientX - rect.left) / rect.width - offsetX
      const y = (moveEvent.clientY - rect.top) / rect.height - offsetY
      setOverlays((current) =>
        current.map((item) => {
          if (item.id !== overlay.id) return item
          const candidate = { ...item, x, y }
          if (item.type === "pose") {
            return constrainOverlay(item, candidate, rect, dimensions, poseContext)
          }
          if (item.type === "sticker" && dimensions) {
            return constrainStickerToFrame(item, candidate, rect, dimensions)
          }
          return { ...candidate, x: clamp01(x), y: clamp01(y) }
        }),
      )
    }

    const cleanup = () => {
      window.removeEventListener("pointermove", handleMove)
      window.removeEventListener("pointerup", cleanup)
      window.removeEventListener("pointercancel", cleanup)
      dragCleanupRef.current = null
    }

    window.addEventListener("pointermove", handleMove)
    window.addEventListener("pointerup", cleanup)
    window.addEventListener("pointercancel", cleanup)
    dragCleanupRef.current = cleanup
  }

  /** Satu tuas di sudut objek: geser menjauh = membesar, putar = rotasi. */
  function startTransform(
    event: React.PointerEvent<HTMLElement>,
    overlay: StripOverlay,
  ) {
    const wrapper = event.currentTarget.parentElement
    const stage = stageRef.current
    if (!wrapper || !stage) return
    event.preventDefault()
    event.stopPropagation()
    setSelectedId(overlay.id)

    const stageRect = stage.getBoundingClientRect()
    if (stageRect.width === 0 || stageRect.height === 0) return
    const dimensions = {
      width: wrapper.offsetWidth,
      height: wrapper.offsetHeight,
    }
    const centerX = stageRect.left + overlay.x * stageRect.width
    const centerY = stageRect.top + overlay.y * stageRect.height
    const startDistance = Math.hypot(
      event.clientX - centerX,
      event.clientY - centerY,
    )
    if (startDistance < 6) return
    const startAngle = Math.atan2(
      event.clientY - centerY,
      event.clientX - centerX,
    )
    const startSize = overlay.size
    const startRotation = overlay.rotation ?? 0

    dragCleanupRef.current?.()

    const handleMove = (moveEvent: PointerEvent) => {
      const distance = Math.hypot(
        moveEvent.clientX - centerX,
        moveEvent.clientY - centerY,
      )
      const angle = Math.atan2(
        moveEvent.clientY - centerY,
        moveEvent.clientX - centerX,
      )
      const size = clampSize((startSize * distance) / startDistance)
      const rotation = normalizeRotation(
        startRotation + ((angle - startAngle) * 180) / Math.PI,
      )
      setOverlays((current) =>
        current.map((item) => {
          if (item.id !== overlay.id) return item
          const candidate = { ...item, size, rotation }
          if (item.type === "pose") {
            return constrainOverlay(
              item,
              candidate,
              stageRect,
              dimensions,
              poseContext,
            )
          }
          return item.type === "sticker"
            ? constrainStickerToFrame(item, candidate, stageRect, dimensions)
            : candidate
        }),
      )
    }

    const cleanup = () => {
      window.removeEventListener("pointermove", handleMove)
      window.removeEventListener("pointerup", cleanup)
      window.removeEventListener("pointercancel", cleanup)
      dragCleanupRef.current = null
    }

    window.addEventListener("pointermove", handleMove)
    window.addEventListener("pointerup", cleanup)
    window.addEventListener("pointercancel", cleanup)
    dragCleanupRef.current = cleanup
  }

  async function handleSave() {
    if (isSaving) return
    setIsSaving(true)
    setError(null)
    try {
      const stage = stageRef.current
      const stageRect = stage?.getBoundingClientRect()
      const boundedOverlays =
        stage && stageRect
          ? overlays.map((overlay) => {
              const element = getOverlayElement(stage, overlay.id)
              if (!element) return constrainOverlay(overlay, overlay, stageRect, null, poseContext)
              return constrainOverlay(
                overlay,
                overlay,
                stageRect,
                {
                  width: element.offsetWidth,
                  height: element.offsetHeight,
                },
                poseContext,
              )
            })
          : overlays
      const image =
        boundedOverlays.length === 0 && filter === "none"
          ? baseImage
          : await composeDecoratedStrip(
              baseImage,
              boundedOverlays,
              filter,
              poseContext ?? undefined,
              frameOverlayImage ?? null,
            )
      onApply({ image, overlays: boundedOverlays, filter })
    } catch {
      setError("Gagal menyusun hasil edit. Coba lagi.")
      setIsSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center overscroll-contain bg-[#2A0A0A]/70 backdrop-blur-[2px] sm:items-stretch sm:p-4"
      data-lenis-prevent
      role="dialog"
      aria-modal="true"
      aria-labelledby="stripEditorTitle"
    >
      <div
        className={`booth-sheet flex max-h-[96vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-[16px] border border-[#BF3131]/25 bg-[#FFFBF3] shadow-[0_-18px_50px_-30px_rgba(42,10,10,0.6)] sm:my-auto sm:max-h-[calc(100vh_-_2rem)] lg:h-[calc(100vh_-_2rem)] sm:rounded-[3px] ${STRIP_FONT_VARIABLES}`}
      >
        <header className="relative border-b border-[#BF3131]/20 bg-[#FEF3E2]/55 px-4 pb-4 pt-3.5 sm:px-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#BF3131] px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.18em] text-[#FEF3E2]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#FFD166]" />
                  {eyebrow}
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7A5A50]">
                  {overlays.length} objek
                </span>
                {showFilters ? (
                  <>
                    <span
                      aria-hidden="true"
                      className="text-[10px] text-[#BF3131]/40"
                    >
                      /
                    </span>
                    <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7A5A50]">
                      {activeFilterLabel}
                    </span>
                  </>
                ) : null}
              </div>
              <h2
                id="stripEditorTitle"
                className="mt-1.5 text-lg font-bold tracking-[-0.02em] text-[#2A0A0A] sm:text-xl"
              >
                {title}
              </h2>
              <p className="mt-0.5 max-w-md text-xs leading-relaxed text-[#7A5A50]">
                {description}
              </p>
            </div>
            <button
              type="button"
              aria-label="Tutup editor"
              onClick={onClose}
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[2px] text-[#7A5A50] transition hover:bg-[#BF3131]/8 hover:text-[#2A0A0A] ${FOCUS_RING}`}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>

          {/* Tepi film di bawah judul, seperti perforasi kertas foto. */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[5px] opacity-70"
            style={{
              backgroundImage:
                "repeating-linear-gradient(to right, rgba(191,49,49,0.4) 0 5px, transparent 5px 13px)",
            }}
          />
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain lg:overflow-hidden">
          <div className="grid grid-cols-1 gap-5 p-4 sm:p-6 lg:h-full lg:grid-cols-[minmax(0,1fr)_340px] lg:items-stretch">
            <section
              aria-label={previewLabel}
              className="min-w-0 space-y-3 lg:flex lg:flex-col lg:justify-center lg:overflow-hidden"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.28em] text-[#BF3131]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#2F7D5B]" />
                  {previewLabel}
                </p>
                <div className="flex flex-wrap items-center justify-end gap-1.5">
                  <div
                    role="group"
                    aria-label="Zoom pratinjau"
                    className="inline-flex items-center border border-[#BF3131]/20 bg-[#FFFBF3]"
                  >
                    <span className="pl-2 text-[9px] font-bold uppercase tracking-[0.12em] text-[#7A5A50]">
                      Zoom
                    </span>
                    <button
                      type="button"
                      aria-label="Perkecil pratinjau"
                      title="Perkecil pratinjau"
                      disabled={previewZoom <= MIN_PREVIEW_ZOOM}
                      onClick={() =>
                        setPreviewZoom((zoom) =>
                          Math.max(
                            MIN_PREVIEW_ZOOM,
                            Number((zoom - PREVIEW_ZOOM_STEP).toFixed(2)),
                          ),
                        )
                      }
                      className={`flex h-11 w-10 items-center justify-center text-[#7A3E32] transition hover:bg-[#BF3131]/8 disabled:cursor-not-allowed disabled:opacity-40 ${FOCUS_RING}`}
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        className="h-4 w-4"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                      >
                        <circle cx="10.5" cy="10.5" r="6.5" />
                        <path d="M8 10.5h5M15.5 15.5 21 21" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      aria-label={`Zoom ${Math.round(previewZoom * 100)} persen, atur ulang ke 100 persen`}
                      title="Atur ulang zoom"
                      onClick={() => setPreviewZoom(MIN_PREVIEW_ZOOM)}
                      className={`min-h-11 min-w-12 px-1 text-[10px] font-semibold tabular-nums text-[#7A5A50] transition hover:bg-[#BF3131]/8 ${FOCUS_RING}`}
                    >
                      {Math.round(previewZoom * 100)}%
                    </button>
                    <button
                      type="button"
                      aria-label="Perbesar pratinjau"
                      title="Perbesar pratinjau"
                      disabled={previewZoom >= MAX_PREVIEW_ZOOM}
                      onClick={() =>
                        setPreviewZoom((zoom) =>
                          Math.min(
                            MAX_PREVIEW_ZOOM,
                            Number((zoom + PREVIEW_ZOOM_STEP).toFixed(2)),
                          ),
                        )
                      }
                      className={`flex h-11 w-10 items-center justify-center text-[#7A3E32] transition hover:bg-[#BF3131]/8 disabled:cursor-not-allowed disabled:opacity-40 ${FOCUS_RING}`}
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        className="h-4 w-4"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                      >
                        <circle cx="10.5" cy="10.5" r="6.5" />
                        <path d="M8 10.5h5M10.5 8v5M15.5 15.5 21 21" />
                      </svg>
                    </button>
                  </div>
                  <span className="rounded-full border border-[#BF3131]/20 bg-[#FFFBF3] px-2 py-0.5 text-[10px] font-semibold tabular-nums text-[#7A5A50]">
                    {aspectRatio >= 1
                      ? `${aspectRatio.toFixed(2)} : 1`
                      : `1 : ${(1 / aspectRatio).toFixed(2)}`}
                  </span>
                  <span className="rounded-full border border-[#BF3131]/20 bg-[#FFFBF3] px-2 py-0.5 text-[10px] font-semibold tabular-nums text-[#7A5A50]">
                    {overlays.length} objek
                  </span>
                  {showFilters ? (
                    <span className="rounded-full bg-[#2A0A0A]/85 px-2 py-0.5 text-[10px] font-semibold text-[#FEF3E2]">
                      {activeFilterLabel}
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="flex min-h-0 items-start gap-2 sm:gap-3">
                {/* Filter dalam kolom vertikal di sisi kiri pratinjau. */}
                {showFilters ? (
                  filterOpen ? (
                  <div className="flex max-h-[calc(56dvh+1.5rem)] w-16 shrink-0 flex-col overflow-hidden rounded-[3px] border border-[#BF3131]/25 bg-[#FFFBF3]">
                    <button
                      type="button"
                      aria-expanded={filterOpen}
                      onClick={() => setFilterOpen(false)}
                      title="Tutup filter"
                      className={`flex shrink-0 items-center justify-between gap-1 border-b border-[#BF3131]/15 px-1.5 py-2 text-[8px] font-bold uppercase tracking-[0.12em] text-[#7A5A50] transition hover:bg-[#FEF3E2] hover:text-[#BF3131] ${FOCUS_RING}`}
                    >
                      Filter
                      <svg
                        viewBox="0 0 24 24"
                        className="h-3 w-3"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M14 6l-6 6 6 6" />
                      </svg>
                    </button>
                    <div
                      className="flex flex-col items-center gap-1.5 overflow-y-auto p-1.5 [scrollbar-color:rgba(191,49,49,0.35)_transparent] [scrollbar-width:thin]"
                      role="group"
                      aria-label="Pilihan filter foto"
                    >
                      {STRIP_FILTERS.map((option) => {
                        const active = filter === option.value
                        return (
                          <button
                            key={option.value}
                            type="button"
                            aria-pressed={active}
                            title={option.label}
                            onClick={() => setFilter(option.value)}
                            className={`flex w-full shrink-0 flex-col items-center gap-0.5 ${FOCUS_RING}`}
                          >
                            <span
                              className={`relative aspect-square w-8 overflow-hidden rounded-full border-2 transition sm:w-9 ${
                                active
                                  ? "border-[#BF3131] ring-2 ring-[#BF3131]/25 ring-offset-1 ring-offset-[#FFFBF3]"
                                  : "border-[#2A0A0A]/15 hover:border-[#BF3131]/50"
                              }`}
                            >
                              <img
                                src={baseImage}
                                alt=""
                                className="h-full w-full object-cover"
                                style={{ filter: option.css }}
                                draggable={false}
                              />
                              {active ? (
                                <span className="absolute inset-0 flex items-center justify-center bg-[#BF3131]/30">
                                  <svg
                                    viewBox="0 0 24 24"
                                    className="h-3 w-3 text-[#FFFBF3] drop-shadow-[0_1px_2px_rgba(42,10,10,0.6)]"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2.5"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    aria-hidden="true"
                                  >
                                    <path d="M5 12.5l4.5 4.5L20 7" />
                                  </svg>
                                </span>
                              ) : null}
                            </span>
                            <span
                              className={`w-full truncate text-center text-[8px] font-semibold leading-tight tracking-wide ${
                                active ? "text-[#BF3131]" : "text-[#7A5A50]"
                              }`}
                            >
                              {option.label}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                  ) : (
                    <button
                      type="button"
                      aria-expanded={filterOpen}
                      onClick={() => setFilterOpen(true)}
                      title="Buka filter"
                      className={`flex w-8 shrink-0 flex-col items-center gap-1.5 rounded-[3px] border border-[#BF3131]/25 bg-[#FFFBF3] py-2 text-[#BF3131] transition hover:bg-[#FEF3E2] ${FOCUS_RING}`}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className="h-3.5 w-3.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        aria-hidden="true"
                      >
                        <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
                        <circle cx="16" cy="7" r="2" />
                        <circle cx="8" cy="17" r="2" />
                      </svg>
                      <span
                        className="text-[9px] font-bold uppercase tracking-[0.14em]"
                        style={{ writingMode: "vertical-rl" }}
                      >
                        Filter
                      </span>
                      <svg
                        viewBox="0 0 24 24"
                        className="h-3 w-3"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M10 6l6 6-6 6" />
                      </svg>
                    </button>
                  )
                ) : null}

                <div
                  role="region"
                  aria-label={
                    previewZoom > 1
                      ? `${previewLabel} diperbesar. Geser untuk melihat bagian lain.`
                      : previewLabel
                  }
                  tabIndex={0}
                  className={`relative mx-auto min-h-0 min-w-0 flex-1 max-h-[calc(56dvh+1.5rem)] max-w-[calc(56dvh*var(--strip-ratio))] overscroll-contain rounded-[3px] border border-[#BF3131]/20 bg-[#FEF3E2]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
                  previewZoom > 1 ? "overflow-auto" : "overflow-hidden"
                }`}
                style={
                  {
                    "--strip-ratio": aspectRatio,
                  } as CSSProperties
                }
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-70"
                  style={{
                    backgroundImage:
                      "radial-gradient(rgba(191,49,49,0.16) 1px, transparent 1px)",
                    backgroundSize: "16px 16px",
                  }}
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-1 top-1 z-20 h-3 w-3 border-l border-t border-[#BF3131]/35"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-1 top-1 z-20 h-3 w-3 border-r border-t border-[#BF3131]/35"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-1 left-1 z-20 h-3 w-3 border-b border-l border-[#BF3131]/35"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-1 right-1 z-20 h-3 w-3 border-b border-r border-[#BF3131]/35"
                />

                <div className="relative p-2.5">
                  {/* Rasio dipisah dari padding supaya pratinjau pas di
                   * dalam bingkai dan tidak memunculkan scrollbar. */}
                  <div
                    className="relative w-full"
                    style={{ aspectRatio: String(aspectRatio) }}
                  >
                    {/* Zoom hanya memperbesar area kerja; hasil ekspor tetap
                     * memakai koordinat dan ukuran asli strip. */}
                    <div
                      className="relative z-10 rounded-[2px] bg-[#FFFBF3] p-1.5 shadow-[0_18px_40px_-18px_rgba(42,10,10,0.55)] ring-1 ring-[#2A0A0A]/15"
                      style={{ width: `${previewZoom * 100}%` }}
                    >
                      <div
                        ref={stageRef}
                        className="relative w-full select-none overflow-visible rounded-[1px] bg-white"
                        style={{
                          aspectRatio: String(aspectRatio),
                          /* Ukuran teks & sticker memakai satuan cqw, jadi selalu
                           * mengikuti lebar stage tanpa perlu diukur lewat JS. */
                          containerType: "inline-size",
                        }}
                        onPointerDown={() => setSelectedId(null)}
                      >
                      {underlayImage ? (
                        <img
                          src={underlayImage}
                          alt=""
                          decoding="async"
                          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                        />
                      ) : null}
                      <img
                        src={baseImage}
                        alt="Strip yang akan diedit"
                        decoding="sync"
                        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                        style={{ filter: stripFilterCss(filter) }}
                      />
                      {stageOverlay ? (
                        <div className="pointer-events-none absolute inset-0 z-10">
                          {stageOverlay}
                        </div>
                      ) : null}

                      {(() => {
                        const renderOverlay = (overlay: StripOverlay) => {
                        const isSelected = overlay.id === selectedId
                        const transform = `translate(-50%, -50%) rotate(${overlay.rotation}deg)`
                        const outline = isSelected
                          ? "outline outline-2 outline-dashed outline-offset-4 outline-[#BF3131]/70"
                          : "outline-none"
                        const poseSlot =
                          overlay.type === "pose" &&
                          poseContext &&
                          overlay.slotIndex !== undefined
                            ? poseContext.slots[overlay.slotIndex]
                            : undefined
                        const poseClip =
                          overlay.type === "pose" && poseSlot && poseContext
                            ? getPoseClipPath(
                                {
                                  x: overlay.x,
                                  y: overlay.y,
                                  size: overlay.size,
                                  rotation: overlay.rotation,
                                },
                                overlay.aspectRatio ?? 1,
                                normalizeSlot(
                                  poseSlot,
                                  poseContext.frameWidth,
                                  poseContext.frameHeight,
                                ) ?? {
                                  x: 0,
                                  y: 0,
                                  w: 1,
                                  h: 1,
                                  rotation: 0,
                                },
                                poseContext.frameHeight / poseContext.frameWidth,
                              )
                            : undefined

                        return (
                          <div
                            key={overlay.id}
                            data-overlay-id={overlay.id}
                            className={`absolute ${
                              overlay.type === "pose" ? "z-10" : "z-20"
                            }`}
                            style={{
                              left: `${overlay.x * 100}%`,
                              top: `${overlay.y * 100}%`,
                              transform,
                              width: "max-content",
                              maxWidth: "100%",
                            }}
                          >
                            {overlay.type === "text" ? (
                              <button
                                type="button"
                                aria-label={`Teks: ${layerLabel(overlay)}`}
                                onPointerDown={(event) =>
                                  startDrag(event, overlay)
                                }
                                className={`block w-full cursor-grab touch-none whitespace-pre-line text-center active:cursor-grabbing ${outline}`}
                                style={{
                                  color: overlay.color ?? "#FFFFFF",
                                  fontFamily: stripFontFamily(overlay.font),
                                  fontWeight: layerFontWeight(overlay.font),
                                  fontSize: `${overlay.size * 100}cqw`,
                                  lineHeight: 1.16,
                                  textShadow: "0 2px 6px rgba(0,0,0,0.35)",
                                }}
                              >
                                {overlay.text}
                              </button>
                            ) : overlay.imageUrl ? (
                              <button
                                type="button"
                                aria-label={
                                  overlay.type === "pose"
                                    ? `Pose: ${layerLabel(overlay)}`
                                    : `Sticker: ${layerLabel(overlay)}`
                                }
                                onPointerDown={(event) =>
                                  startDrag(event, overlay)
                                }
                                className={`block cursor-grab touch-none active:cursor-grabbing ${outline}`}
                                style={{
                                  width: `${overlay.size * 100}cqw`,
                                  clipPath: poseClip,
                                }}
                              >
                                <img
                                  src={overlay.imageUrl}
                                  alt=""
                                  className="h-auto w-full"
                                  draggable={false}
                                  onLoad={() => handleStickerLoad(overlay.id)}
                                />
                              </button>
                            ) : null}

                            {isSelected ? (
                              <>
                                <button
                                  type="button"
                                  aria-label={`Hapus ${layerLabel(overlay)}`}
                                  title="Hapus objek"
                                  onPointerDown={(event) =>
                                    event.stopPropagation()
                                  }
                                  onClick={() => removeOverlay(overlay.id)}
                                  className="absolute -left-2 -top-2 z-30 flex h-5 w-5 items-center justify-center rounded-full border border-[#BF3131] bg-[#FEF3E2] text-[#BF3131] shadow-[0_1px_3px_rgba(42,10,10,0.35)] transition hover:bg-[#BF3131] hover:text-[#FEF3E2]"
                                >
                                  <svg
                                    viewBox="0 0 24 24"
                                    className="h-2.5 w-2.5"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2.4"
                                    strokeLinecap="round"
                                    aria-hidden="true"
                                  >
                                    <path d="M6 6l12 12M18 6L6 18" />
                                  </svg>
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Atur ukuran dan rotasi ${layerLabel(overlay)}`}
                                  title="Tarik: ukuran & rotasi"
                                  onPointerDown={(event) =>
                                    startTransform(event, overlay)
                                  }
                                  className="absolute -bottom-2 -right-2 z-30 flex h-5 w-5 cursor-nwse-resize touch-none items-center justify-center rounded-full border border-[#BF3131] bg-[#FEF3E2] text-[#BF3131] shadow-[0_1px_3px_rgba(42,10,10,0.35)] active:cursor-grabbing"
                                >
                                  <svg
                                    viewBox="0 0 24 24"
                                    className="h-2.5 w-2.5"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2.2"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    aria-hidden="true"
                                  >
                                    <path d="M7 17L17 7" />
                                    <path d="M9 7h8v8" />
                                    <path d="M15 17H7V9" />
                                  </svg>
                                </button>
                              </>
                            ) : null}
                          </div>
                        )
                        }
                        return (
                          <>
                            {overlays
                              .filter((overlay) => overlay.type === "pose")
                              .map(renderOverlay)}
                            {frameOverlayImage ? (
                              <img
                                src={frameOverlayImage}
                                alt=""
                                aria-hidden="true"
                                draggable={false}
                                className="pointer-events-none absolute inset-0 z-[15] h-full w-full object-cover"
                              />
                            ) : null}
                            {overlays
                              .filter((overlay) => overlay.type !== "pose")
                              .map(renderOverlay)}
                          </>
                        )
                      })()}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              </div>
            </section>

            {/* Di layar kecil panel alat jadi laci samping kanan yang bisa
                dibuka-tutup, sama seperti panel Ide pose. */}
            {toolsOpen ? (
              <button
                type="button"
                aria-label="Tutup panel alat"
                onClick={() => setToolsOpen(false)}
                className="fixed inset-0 z-[85] bg-[#2A0A0A]/45 backdrop-blur-[1px] lg:hidden"
              />
            ) : null}
            <button
              type="button"
              aria-expanded={toolsOpen}
              aria-controls="strip-tools-panel"
              aria-label="Buka alat edit"
              title="Alat edit"
              onClick={() => setToolsOpen(true)}
              className={`fixed right-0 top-1/2 z-[86] flex w-9 -translate-y-1/2 flex-col items-center gap-2 rounded-l-[3px] border border-r-0 border-[#BF3131]/35 bg-[#FFFBF3] px-1 py-4 shadow-[-12px_0_28px_-22px_rgba(42,10,10,0.5)] transition-colors hover:bg-[#FEF3E2] lg:hidden ${FOCUS_RING} ${
                toolsOpen ? "hidden" : "flex"
              }`}
            >
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4 text-[#BF3131]"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M4 20l6.5-1.5L20 9a2.1 2.1 0 0 0-3-3L7.5 15.5z" />
                <path d="M14.5 5.5L18.5 9.5" />
              </svg>
              <span
                className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#BF3131]"
                style={{ writingMode: "vertical-rl" }}
              >
                Alat edit
              </span>
              {overlays.length > 0 ? (
                <span className="rounded-full bg-[#BF3131] px-1.5 py-0.5 text-[9px] font-bold leading-none tabular-nums text-[#FEF3E2]">
                  {overlays.length}
                </span>
              ) : null}
              <svg
                viewBox="0 0 24 24"
                className="h-3.5 w-3.5 rotate-90 text-[#BF3131]"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M9 6l6 6-6 6" />
              </svg>
            </button>
            <aside
              id="strip-tools-panel"
              aria-label="Panel edit"
              className={`min-w-0 max-lg:fixed max-lg:inset-y-0 max-lg:right-0 max-lg:z-[86] max-lg:flex max-lg:w-[min(21rem,calc(100vw-2.75rem))] max-lg:flex-col max-lg:gap-3 max-lg:overflow-y-auto max-lg:border-l max-lg:border-[#BF3131]/25 max-lg:bg-[#FFFBF3] max-lg:p-4 max-lg:shadow-[-20px_0_48px_-30px_rgba(42,10,10,0.55)] max-lg:transition-[transform,visibility] max-lg:duration-300 max-lg:ease-out lg:flex lg:h-full lg:min-h-0 lg:flex-col lg:overflow-hidden ${
                toolsOpen
                  ? "max-lg:visible max-lg:translate-x-0"
                  : "max-lg:invisible max-lg:translate-x-full"
              }`}
            >
              <div className="flex items-center justify-between gap-2 border-b border-dashed border-[#BF3131]/20 pb-2.5 lg:hidden">
                <h3 className="text-sm font-extrabold text-[#2A0A0A]">
                  Alat edit
                </h3>
                <button
                  type="button"
                  aria-label="Tutup panel alat"
                  title="Tutup"
                  onClick={() => setToolsOpen(false)}
                  className={`flex h-8 w-8 items-center justify-center rounded-[2px] text-[#7A5A50] transition hover:bg-[#BF3131]/10 hover:text-[#BF3131] ${FOCUS_RING}`}
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    aria-hidden="true"
                  >
                    <path d="M6 6l12 12M18 6 6 18" />
                  </svg>
                </button>
              </div>
              <div className="min-h-0 space-y-3 overscroll-contain lg:flex-1 lg:overflow-y-auto lg:pr-1 [scrollbar-color:rgba(191,49,49,0.35)_transparent] [scrollbar-width:thin]">
                {showStickers || canAddPoses || showBackgroundTab ? (
                  <div
                    className="flex gap-1 rounded-[3px] border border-[#BF3131]/20 bg-[#FEF3E2]/70 p-1"
                    role="tablist"
                    aria-label="Panel edit"
                  >
                    {(
                      [
                        { value: "teks", label: "Teks" },
                        ...(showStickers
                          ? [{ value: "sticker", label: "Sticker" }]
                          : []),
                        ...(showBackgroundTab
                          ? [{ value: "latar", label: "Latar" }]
                          : []),
                        ...(canAddPoses
                          ? [{ value: "pose", label: "Pose" }]
                          : []),
                      ] as Array<{ value: EditorTab; label: string }>
                    ).map((option) => {
                      const active = tab === option.value
                      return (
                        <button
                          key={option.value}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setTab(option.value)}
                          className={`flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-[2px] px-2.5 text-xs font-bold transition ${FOCUS_RING} ${
                            active
                              ? "bg-[#BF3131] text-[#FEF3E2] shadow-[2px_2px_0_#7A1C1C]"
                              : "text-[#7A3E32] hover:bg-[#FFFBF3]"
                          }`}
                        >
                          {option.value === "teks" ? (
                            <svg
                              viewBox="0 0 24 24"
                              className="h-3.5 w-3.5"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <path d="M5 6h14M12 6v13M8.5 19h7" />
                            </svg>
                          ) : option.value === "latar" ? (
                            <svg
                              viewBox="0 0 24 24"
                              className="h-3.5 w-3.5"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.8"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <rect x="3.5" y="5" width="17" height="14" rx="1.5" />
                              <circle cx="8.5" cy="9.5" r="1.4" />
                              <path d="M4 17l4.5-4 3.2 2.6L15 12l5 5" />
                            </svg>
                          ) : option.value === "pose" ? (
                            <svg
                              viewBox="0 0 24 24"
                              className="h-3.5 w-3.5"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.9"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <circle cx="12" cy="5" r="2.2" />
                              <path d="M12 7.4v5.1M12 12.5l-3.2 7.5M12 12.5l3.2 7.5M5.5 9.5 12 11l6.5-1.5" />
                            </svg>
                          ) : (
                            <svg
                              viewBox="0 0 24 24"
                              className="h-3.5 w-3.5"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.9"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <path d="M12 3l2.2 5.3L20 10.5l-5.8 2.2L12 18l-2.2-5.3L4 10.5l5.8-2.2z" />
                              <path d="M18 16.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" />
                            </svg>
                          )}
                          {option.label}
                        </button>
                      )
                    })}
                  </div>
                ) : null}

                {tab === "latar" && showBackgroundTab ? (
                  <div className="space-y-2.5 rounded-[3px] border border-[#BF3131]/25 bg-[#FFFBF3] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className={EYEBROW}>
                        Ganti latar (AI)
                        <span className={EYEBROW_RULE} />
                      </p>
                      <span className="shrink-0 truncate text-[10px] font-semibold text-[#BF3131]">
                        {activeBackgroundLabel}
                      </span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-[#7A5A50]">
                      Latar foto dihapus AI di perangkat lalu diganti latar
                      pilihan. Semua foto di strip ikut diperbarui.
                    </p>

                    {backgroundBusy && backgroundProgress ? (
                      <div
                        role="status"
                        aria-live="polite"
                        className="rounded-[2px] border border-[#BF3131]/20 bg-[#FEF3E2] px-2.5 py-2"
                      >
                        <div className="flex items-center justify-between gap-2 text-[10px] font-semibold text-[#5B3A32]">
                          <span className="truncate">
                            {backgroundProgress.text}
                          </span>
                          <span className="shrink-0 tabular-nums">
                            {backgroundProgress.percent}%
                          </span>
                        </div>
                        <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-[#BF3131]/15">
                          <span
                            className="block h-full rounded-full bg-[#BF3131] transition-[width] duration-150"
                            style={{
                              width: `${backgroundProgress.percent}%`,
                            }}
                          />
                        </span>
                      </div>
                    ) : null}

                    <div
                      role="group"
                      aria-label="Pilihan latar asli atau tema frame"
                      className="flex flex-wrap gap-1"
                    >
                      <button
                        type="button"
                        aria-pressed={!isBackgroundActive(activeBackgroundId)}
                        disabled={backgroundBusy}
                        onClick={() =>
                          onSelectBackground(ORIGINAL_BACKGROUND_ID)
                        }
                        className={`inline-flex min-h-8 items-center gap-1.5 rounded-[2px] border px-2 text-[10px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                          !isBackgroundActive(activeBackgroundId)
                            ? "border-[#BF3131] bg-[#BF3131]/10 text-[#BF3131]"
                            : "border-[#BF3131]/20 bg-[#FFFBF3] text-[#7A3E32] hover:border-[#BF3131]/45 hover:bg-[#FEF3E2]"
                        } ${FOCUS_RING}`}
                      >
                        Asli
                      </button>
                      <button
                        type="button"
                        title="Latar bertema warna frame"
                        aria-pressed={
                          activeBackgroundId === FRAME_THEME_BACKGROUND_ID
                        }
                        disabled={backgroundBusy}
                        onClick={() =>
                          onSelectBackground(FRAME_THEME_BACKGROUND_ID)
                        }
                        className={`inline-flex min-h-8 items-center gap-1.5 rounded-[2px] border px-2 text-[10px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                          activeBackgroundId === FRAME_THEME_BACKGROUND_ID
                            ? "border-[#BF3131] bg-[#BF3131]/10 text-[#BF3131]"
                            : "border-[#BF3131]/20 bg-[#FFFBF3] text-[#7A3E32] hover:border-[#BF3131]/45 hover:bg-[#FEF3E2]"
                        } ${FOCUS_RING}`}
                      >
                        <span
                          aria-hidden="true"
                          className="h-4 w-4 shrink-0 rounded-full border border-[#BF3131]/25"
                          style={{ backgroundImage: frameThemeSwatch }}
                        />
                        Tema frame
                      </button>
                    </div>

                    {backgrounds.length > 0 ? (
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A5A50]">
                          Latar unggahan
                        </p>
                        <div
                          className="mt-1.5 grid grid-cols-3 gap-1.5"
                          role="group"
                          aria-label="Pilihan latar gambar"
                        >
                          {backgrounds.map((background) => {
                            const id = uploadedBackgroundId(background.id)
                            const active = activeBackgroundId === id
                            return (
                              <button
                                key={background.id}
                                type="button"
                                title={background.name}
                                aria-label={`Latar ${background.name}`}
                                aria-pressed={active}
                                disabled={backgroundBusy}
                                onClick={() => onSelectBackground(id)}
                                className={`group overflow-hidden rounded-[2px] border text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${
                                  active
                                    ? "border-[#BF3131] shadow-[0_0_0_2px_rgba(191,49,49,0.2)]"
                                    : "border-[#BF3131]/20 hover:border-[#BF3131]/55"
                                } ${FOCUS_RING}`}
                              >
                                <span className="relative block aspect-[4/3] overflow-hidden bg-[#FEF3E2]">
                                  <img
                                    src={background.imageUrl}
                                    alt=""
                                    loading="lazy"
                                    className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.03]"
                                  />
                                  {active ? (
                                    <span className="absolute inset-0 flex items-center justify-center bg-[#BF3131]/25">
                                      <svg
                                        viewBox="0 0 24 24"
                                        className="h-4 w-4 text-[#FFFBF3] drop-shadow-[0_1px_2px_rgba(42,10,10,0.6)]"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="2.6"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        aria-hidden="true"
                                      >
                                        <path d="M5 12.5l4.5 4.5L20 7" />
                                      </svg>
                                    </span>
                                  ) : null}
                                </span>
                                <span
                                  className={`block truncate px-1.5 py-1 text-[10px] font-semibold ${
                                    active
                                      ? "bg-[#BF3131] text-[#FEF3E2]"
                                      : "bg-[#FFFBF3] text-[#2A0A0A]"
                                  }`}
                                >
                                  {background.name}
                                </span>
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    ) : (
                      <p className="rounded-[2px] border border-dashed border-[#BF3131]/25 bg-[#FEF3E2]/50 px-2.5 py-2 text-[10px] leading-relaxed text-[#7A5A50]">
                        Belum ada gambar latar aktif. Admin bisa menambahkannya
                        di panel admin.
                      </p>
                    )}

                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A5A50]">
                        Warna polos
                      </p>
                      <div
                        className="mt-1.5 flex flex-wrap gap-1"
                        role="group"
                        aria-label="Pilihan latar polos"
                      >
                        {PLAIN_BACKGROUNDS.map((preset) => {
                          const id = plainBackgroundId(preset.id)
                          const active = activeBackgroundId === id
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              title={`Latar ${preset.label}`}
                              aria-label={`Latar ${preset.label}`}
                              aria-pressed={active}
                              disabled={backgroundBusy}
                              onClick={() => onSelectBackground(id)}
                              className={`inline-flex min-h-8 items-center gap-1.5 rounded-[2px] border px-2 text-[10px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                                active
                                  ? "border-[#BF3131] bg-[#BF3131]/10 text-[#BF3131]"
                                  : "border-[#BF3131]/20 bg-[#FFFBF3] text-[#7A3E32] hover:border-[#BF3131]/45 hover:bg-[#FEF3E2]"
                              } ${FOCUS_RING}`}
                            >
                              <span
                                aria-hidden="true"
                                className="h-4 w-4 shrink-0 rounded-full border border-[#2A0A0A]/15"
                                style={{ backgroundColor: preset.color }}
                              />
                              {preset.label}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                ) : tab === "pose" && canAddPoses ? (
                  <div className="space-y-2.5 rounded-[3px] border border-[#BF3131]/25 bg-[#FFFBF3] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className={EYEBROW}>
                        Tambah pose
                        <span className={EYEBROW_RULE} />
                      </p>
                      <span className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#7A5A50]">
                        Opsional
                      </span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-[#7A5A50]">
                      Pilih slot tujuan, lalu ketuk pose. Pose otomatis masuk
                      ke tengah slot.
                    </p>

                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A5A50]">
                        Slot tujuan
                      </p>
                      <div
                        className="mt-1 flex flex-wrap gap-1"
                        role="group"
                        aria-label="Pilih slot pose"
                      >
                        {poseSlots?.map((_, index) => {
                          const active = activePoseSlot === index
                          const count = poseOverlays.filter(
                            (overlay) => overlay.slotIndex === index,
                          ).length
                          return (
                            <button
                              key={index}
                              type="button"
                              aria-pressed={active}
                              onClick={() => setPoseSlot(index)}
                              className={`inline-flex min-h-9 items-center gap-1 rounded-[2px] border px-2 text-[11px] font-semibold transition ${FOCUS_RING} ${
                                active
                                  ? "border-[#BF3131] bg-[#BF3131] text-[#FEF3E2]"
                                  : "border-[#BF3131]/20 bg-[#FFFBF3] text-[#7A3E32] hover:border-[#BF3131]/45 hover:bg-[#FEF3E2]"
                              }`}
                            >
                              Slot {index + 1}
                              {count > 0 ? (
                                <span
                                  className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold tabular-nums ${
                                    active
                                      ? "bg-[#FEF3E2] text-[#BF3131]"
                                      : "bg-[#BF3131]/12 text-[#BF3131]"
                                  }`}
                                >
                                  {count}
                                </span>
                              ) : null}
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      {poseReferences.map((reference) => {
                        const busy = addingPoseId === reference.id
                        return (
                          <button
                            key={reference.id}
                            type="button"
                            disabled={addingPoseId !== null}
                            onClick={() => {
                              void addPose(reference)
                            }}
                            aria-label={`Masukkan pose ${reference.title} ke Slot ${activePoseSlot + 1}`}
                            title={reference.title}
                            className={`group overflow-hidden rounded-[2px] border border-[#BF3131]/15 bg-[#FEF3E2] text-left transition hover:border-[#BF3131] disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING}`}
                          >
                            <span className="relative block aspect-square overflow-hidden bg-[#FEF3E2]">
                              <img
                                src={reference.imageUrl}
                                alt=""
                                loading="lazy"
                                className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.03]"
                              />
                              {busy ? (
                                <span className="absolute inset-0 flex items-center justify-center bg-[#2A0A0A]/45 text-[10px] font-bold text-[#FEF3E2]">
                                  Menambah…
                                </span>
                              ) : null}
                            </span>
                            <span className="block truncate px-1.5 py-1 text-[10px] font-semibold text-[#2A0A0A]">
                              {reference.title}
                            </span>
                          </button>
                        )
                      })}
                    </div>

                    {poseOverlays.length > 0 ? (
                      <div className="space-y-1 border-t border-dashed border-[#BF3131]/25 pt-2">
                        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A5A50]">
                          Pose terpasang ({poseOverlays.length})
                        </p>
                        <ul className="space-y-1">
                          {poseOverlays.map((overlay) => {
                            const active = selectedId === overlay.id
                            return (
                              <li
                                key={overlay.id}
                                className={`flex items-center gap-1.5 rounded-[2px] border px-1.5 py-1 ${
                                  active
                                    ? "border-[#BF3131]/50 bg-[#FEF3E2]"
                                    : "border-[#BF3131]/15 bg-[#FFFBF3]"
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => setSelectedId(overlay.id)}
                                  className={`flex min-w-0 flex-1 items-center gap-2 text-left ${FOCUS_RING}`}
                                >
                                  <img
                                    src={overlay.imageUrl}
                                    alt=""
                                    className="h-7 w-7 shrink-0 rounded-[2px] border border-[#BF3131]/15 object-cover"
                                  />
                                  <span className="min-w-0 flex-1">
                                    <span className="block truncate text-[11px] font-semibold text-[#2A0A0A]">
                                      {overlay.label ?? "Pose"}
                                    </span>
                                    <span className="block text-[10px] text-[#7A5A50]">
                                      Slot {(overlay.slotIndex ?? 0) + 1}
                                    </span>
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Hapus pose ${overlay.label ?? "pose"}`}
                                  title="Hapus pose"
                                  onClick={() => removeOverlay(overlay.id)}
                                  className={ICON_BTN_DANGER}
                                >
                                  <svg
                                    viewBox="0 0 24 24"
                                    className="h-4 w-4"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.9"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    aria-hidden="true"
                                  >
                                    <path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5" />
                                  </svg>
                                </button>
                              </li>
                            )
                          })}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                ) : tab === "sticker" && showStickers ? (
                  <div className="space-y-2 rounded-[3px] border border-[#BF3131]/25 bg-[#FFFBF3] p-3">
                    {stickers.length === 0 ? (
                      <p className="px-1 py-3 text-center text-xs leading-relaxed text-[#7A5A50]">
                        Belum ada sticker aktif. Admin bisa menambahkannya di
                        panel admin.
                      </p>
                    ) : (
                      <div className="grid grid-cols-5 gap-1.5">
                        {stickers.map((sticker) => (
                          <button
                            key={sticker.id}
                            type="button"
                            aria-label={`Tambah sticker ${sticker.name}`}
                            title={sticker.name}
                            onClick={() => addSticker(sticker)}
                            className={`flex h-11 items-center justify-center rounded-[2px] border border-[#BF3131]/20 bg-[#FFFBF3] p-1 text-xl transition hover:border-[#BF3131] hover:bg-[#FEF3E2] ${FOCUS_RING}`}
                          >
                            <img
                              src={sticker.imageUrl}
                              alt=""
                              className="h-full w-full object-contain"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-[3px] border border-[#BF3131]/25 bg-[#FFFBF3] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className={EYEBROW}>
                        Tambah teks
                        <span className={EYEBROW_RULE} />
                      </p>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-[#7A5A50]">
                      Satu klik memunculkan satu objek teks kosong, tanpa
                      tanggal atau quote otomatis. Langsung ketik isinya.
                    </p>
                    <button
                      type="button"
                      onClick={addText}
                      className={`${BTN_PRIMARY} mt-2.5 w-full`}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className="h-4 w-4"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        aria-hidden="true"
                      >
                        <path d="M12 5v14M5 12h14" />
                      </svg>
                      Tambah teks
                    </button>
                  </div>
                )}

                {selected ? (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 rounded-[3px] border border-[#BF3131]/25 bg-[#FEF3E2]/70 px-2.5 py-2">
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[2px] bg-[#2A0A0A] text-[9px] font-bold text-[#FEF3E2]"
                        aria-hidden="true"
                      >
                        {selected.type === "text"
                          ? "T"
                          : selected.type === "pose"
                            ? "P"
                            : "ST"}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-xs font-semibold text-[#2A0A0A]">
                        {layerLabel(selected)}
                      </span>
                      <button
                        type="button"
                        aria-label={`Hapus ${layerLabel(selected)}`}
                        title="Hapus objek"
                        onClick={() => removeOverlay(selected.id)}
                        className={ICON_BTN_DANGER}
                      >
                        <svg
                          viewBox="0 0 24 24"
                          className="h-4 w-4"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.9"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5" />
                        </svg>
                      </button>
                    </div>

                    <div className="space-y-2">
                      {selected.type === "pose" ? (
                        <EditorSection
                          title="Slot pose"
                          meta={`Slot ${(selected.slotIndex ?? 0) + 1}`}
                          defaultOpen
                        >
                          <p className="text-[11px] leading-relaxed text-[#7A5A50]">
                            Geser pose di dalam area slot. Tarik tuas sudut
                            untuk ukuran dan rotasi.
                            {poseSlotCount > 1
                              ? " Pindahkan ke slot lain:"
                              : null}
                          </p>
                          {poseSlotCount > 1 ? (
                            <div
                              className="mt-1.5 flex flex-wrap gap-1"
                              role="group"
                              aria-label="Pindahkan pose ke slot lain"
                            >
                              {poseSlots?.map((_, index) => {
                                const active =
                                  (selected.slotIndex ?? 0) === index
                                return (
                                  <button
                                    key={index}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() =>
                                      changePoseSlot(selected, index)
                                    }
                                    className={`inline-flex min-h-9 items-center justify-center rounded-[2px] border px-2.5 text-[11px] font-semibold transition ${FOCUS_RING} ${
                                      active
                                        ? "border-[#BF3131] bg-[#BF3131] text-[#FEF3E2]"
                                        : "border-[#BF3131]/20 bg-[#FFFBF3] text-[#7A3E32] hover:border-[#BF3131]/45 hover:bg-[#FEF3E2]"
                                    }`}
                                  >
                                    Slot {index + 1}
                                  </button>
                                )
                              })}
                            </div>
                          ) : null}
                        </EditorSection>
                      ) : null}

                      {selected.type === "text" ? (
                        <>
                          <EditorSection
                            title="Isi teks"
                            meta={`${(selected.text ?? "").length}/80`}
                            defaultOpen
                          >
                            <textarea
                              ref={textInputRef}
                              value={selected.text ?? ""}
                              maxLength={80}
                              rows={2}
                              onChange={(event) =>
                                updateSelected({ text: event.target.value })
                              }
                              className={`${INPUT_CLASS} resize-none`}
                            />
                          </EditorSection>

                          <EditorSection
                            title="Font"
                            meta={stripFontOption(selected.font).label}
                          >
                            <div
                              className="grid grid-cols-3 gap-1"
                              role="group"
                              aria-label="Gaya font"
                            >
                              {[
                                { value: "all" as const, label: "Semua" },
                                ...STRIP_FONT_GROUPS,
                              ].map((group) => {
                                const active = fontGroup === group.value
                                return (
                                  <button
                                    key={group.value}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => setFontGroup(group.value)}
                                    className={`rounded-full border px-2 py-1 text-center text-[10px] font-bold transition ${FOCUS_RING} ${
                                      active
                                        ? "border-[#BF3131] bg-[#BF3131] text-[#FEF3E2]"
                                        : "border-[#BF3131]/25 bg-[#FFFBF3] text-[#7A3E32] hover:border-[#BF3131]/50"
                                    }`}
                                  >
                                    {group.label}
                                  </button>
                                )
                              })}
                            </div>
                            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                              {visibleFonts.map((option) => {
                                const active = selected.font === option.value
                                return (
                                  <button
                                    key={option.value}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() =>
                                      updateSelected({ font: option.value })
                                    }
                                    className={`flex flex-col items-start rounded-[3px] border px-2.5 py-2 text-left transition ${FOCUS_RING} ${
                                      active
                                        ? "border-[#BF3131] bg-[#FEF3E2] shadow-[2px_2px_0_rgba(191,49,49,0.18)]"
                                        : "border-[#2A0A0A]/10 bg-[#FFFBF3] hover:border-[#BF3131]/40 hover:bg-[#FEF3E2]/60"
                                    }`}
                                  >
                                    <span className="flex w-full items-center justify-between gap-1">
                                      <span
                                        className="text-xl leading-none text-[#2A0A0A]"
                                        style={{
                                          fontFamily: stripFontFamily(
                                            option.value,
                                          ),
                                          fontWeight: stripFontWeight(
                                            option.value,
                                          ),
                                        }}
                                      >
                                        Aa
                                      </span>
                                      {active ? (
                                        <svg
                                          viewBox="0 0 24 24"
                                          className="h-3.5 w-3.5 shrink-0 text-[#BF3131]"
                                          fill="none"
                                          stroke="currentColor"
                                          strokeWidth="3"
                                          strokeLinecap="round"
                                          strokeLinejoin="round"
                                          aria-hidden="true"
                                        >
                                          <path d="M5 12.5l4.5 4.5L20 7" />
                                        </svg>
                                      ) : null}
                                    </span>
                                    <span className="mt-1 w-full truncate text-[10px] font-bold uppercase tracking-[0.08em] text-[#7A3E32]">
                                      {option.label}
                                    </span>
                                    <span className="w-full truncate text-[10px] text-[#9A7568]">
                                      {option.note}
                                    </span>
                                  </button>
                                )
                              })}
                            </div>
                          </EditorSection>

                          <EditorSection title="Warna" meta={currentColor}>
                            <div className="flex flex-wrap gap-1.5">
                              {TEXT_COLORS.map((color) => {
                                const active =
                                  (selected.color ?? "").toUpperCase() ===
                                  color.toUpperCase()
                                const checkColor = isLightColor(color)
                                  ? "#2A0A0A"
                                  : "#FEF3E2"
                                return (
                                  <button
                                    key={color}
                                    type="button"
                                    aria-label={`Warna ${color}`}
                                    aria-pressed={active}
                                    onClick={() => updateSelected({ color })}
                                    style={{ backgroundColor: color }}
                                    className={`flex h-7 w-7 items-center justify-center rounded-full border transition ${
                                      active
                                        ? "border-[#2A0A0A] ring-2 ring-[#BF3131] ring-offset-1"
                                        : "border-[#2A0A0A]/20 hover:-translate-y-0.5 hover:border-[#2A0A0A]/40"
                                    } ${FOCUS_RING}`}
                                  >
                                    {active ? (
                                      <svg
                                        viewBox="0 0 24 24"
                                        className="h-3.5 w-3.5"
                                        style={{ color: checkColor }}
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="3"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        aria-hidden="true"
                                      >
                                        <path d="M5 12.5l4.5 4.5L20 7" />
                                      </svg>
                                    ) : null}
                                  </button>
                                )
                              })}
                            </div>

                            <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[2px] border border-dashed border-[#BF3131]/35 bg-[#FEF3E2]/40 px-2 py-1.5 transition hover:border-[#BF3131]/70 hover:bg-[#FEF3E2]/70">
                              <span
                                className="relative flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#2A0A0A]/20 shadow-[inset_0_0_0_2px_rgba(255,251,243,0.85)]"
                                style={{ backgroundColor: currentColor }}
                              >
                                <input
                                  type="color"
                                  value={currentColor.toLowerCase()}
                                  onChange={(event) =>
                                    updateSelected({
                                      color: event.target.value.toUpperCase(),
                                    })
                                  }
                                  aria-label="Pilih warna kustom"
                                  className={`absolute inset-0 h-full w-full cursor-pointer opacity-0 ${FOCUS_RING}`}
                                />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block text-[9px] font-bold uppercase tracking-[0.16em] text-[#7A5A50]">
                                  Warna kustom
                                </span>
                                <span className="block font-mono text-[11px] font-semibold tabular-nums text-[#2A0A0A]">
                                  {currentColor}
                                </span>
                              </span>
                              <span className="shrink-0 text-[10px] font-bold uppercase tracking-[0.1em] text-[#BF3131]">
                                Pilih
                              </span>
                            </label>
                          </EditorSection>
                        </>
                      ) : null}

                      <EditorSection title="Urutan & aksi">
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => moveSelected("front")}
                            className={BTN_GHOST}
                          >
                            Ke depan
                          </button>
                          <button
                            type="button"
                            onClick={() => moveSelected("back")}
                            className={BTN_GHOST}
                          >
                            Ke belakang
                          </button>
                          <button
                            type="button"
                            onClick={duplicateSelected}
                            className={`${BTN_GHOST} col-span-2`}
                          >
                            Duplikat objek
                          </button>
                        </div>
                      </EditorSection>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-[3px] border border-dashed border-[#BF3131]/30 bg-[#FEF3E2]/40 px-3 py-5 text-center">
                    <span
                      className="mx-auto flex h-9 w-9 items-center justify-center rounded-full border border-[#BF3131]/25 bg-[#FFFBF3] text-[#BF3131]"
                      aria-hidden="true"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className="h-4 w-4"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M4 20l6.5-1.5L20 9a2.1 2.1 0 0 0-3-3L7.5 15.5z" />
                        <path d="M14.5 5.5L18.5 9.5" />
                      </svg>
                    </span>
                    <p className="mt-2 text-xs font-semibold text-[#2A0A0A]">
                      Belum ada objek dipilih
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-[#7A5A50]">
                      Tambahkan teks, sticker, atau pose, lalu ketuk objeknya
                      di strip untuk mengatur font dan warnanya. Tarik tuas di
                      sudut objek untuk ukuran dan rotasi.
                    </p>
                  </div>
                )}
              </div>
            </aside>
          </div>
        </div>

        <div className="flex flex-col gap-2 border-t border-dashed border-[#BF3131]/25 bg-[#FEF3E2]/40 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <button
            type="button"
            onClick={() => {
              setOverlays([])
              setFilter("none")
              setSelectedId(null)
            }}
            className={BTN_GHOST}
            disabled={overlays.length === 0 && filter === "none"}
          >
            Hapus semua dekorasi
          </button>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
            {error ? (
              <p className="text-xs font-medium text-[#BF3131]">{error}</p>
            ) : (
              <span className="hidden text-[10px] font-medium text-[#9A7568] sm:block">
                PNG · resolusi penuh
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                void handleSave()
              }}
              disabled={isSaving}
              className={BTN_PRIMARY}
            >
              {isSaving ? applyBusyLabel : applyLabel}
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
