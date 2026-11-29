"use client"

/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useRef, useState } from "react"

import type { BoothSticker } from "@/lib/booth/types"
import {
  STRIP_FILTERS,
  STRIP_FONTS,
  TEXT_COLORS,
  composeDecoratedStrip,
  createOverlayId,
  stripFilterCss,
  stripFontFamily,
  type StripFilterValue,
  type StripFont,
  type StripOverlay,
} from "@/lib/booth/decorate"
import { loadImage } from "@/lib/frames/image"

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFBF3]"

const BTN_PRIMARY = `inline-flex min-h-11 items-center justify-center gap-2 rounded-[2px] bg-[#BF3131] px-4 py-2.5 text-sm font-semibold text-[#FEF3E2] shadow-[3px_3px_0_#7A1C1C] transition hover:bg-[#A02828] disabled:pointer-events-none disabled:opacity-50 ${FOCUS_RING}`

const BTN_SECONDARY = `inline-flex min-h-11 items-center justify-center gap-2 rounded-[2px] border border-[#BF3131]/35 bg-[#FFFBF3]/70 px-4 py-2.5 text-sm font-semibold text-[#BF3131] transition hover:bg-[#FFFBF3] disabled:pointer-events-none disabled:opacity-50 ${FOCUS_RING}`

const BTN_GHOST = `inline-flex min-h-10 items-center justify-center gap-1.5 rounded-[2px] px-3 py-2 text-xs font-semibold text-[#7A3E32] transition hover:bg-[#BF3131]/8 hover:text-[#2A0A0A] ${FOCUS_RING}`

const INPUT_CLASS =
  "min-h-11 w-full rounded-[2px] border border-[#BF3131]/30 bg-[#FFFBF3] px-3 py-2.5 text-sm text-[#2A0A0A] placeholder:text-[#9A7568] transition focus:border-[#BF3131] focus:outline-none focus:ring-2 focus:ring-[#BF3131]/20"

const CHIP_BASE =
  "inline-flex min-h-9 items-center rounded-full border px-3 text-xs font-semibold transition"

const CHIP_ACTIVE = "border-[#BF3131] bg-[#BF3131] text-[#FEF3E2]"
const CHIP_IDLE =
  "border-[#BF3131]/25 bg-[#FFFBF3]/70 text-[#7A3E32] hover:border-[#BF3131]/50 hover:text-[#2A0A0A]"

type EditorTab = "teks" | "sticker"

const MIN_SIZE = 0.02
const MAX_SIZE = 0.6

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

function clampSize(value: number): number {
  return Math.min(MAX_SIZE, Math.max(MIN_SIZE, value))
}

function normalizeRotation(value: number): number {
  return (((Math.round(value) + 180) % 360) + 360) % 360 - 180
}

function layerLabel(overlay: StripOverlay): string {
  if (overlay.type === "text") {
    const text = (overlay.text ?? "").replace(/\s+/g, " ").trim()
    return text.length > 16 ? `${text.slice(0, 16)}…` : text || "Teks"
  }
  return overlay.label ?? "Sticker"
}

function layerFontWeight(font: StripFont | undefined): number {
  if (font === "script") return 400
  if (font === "mono") return 600
  return 700
}

export function StripEditor({
  baseImage,
  stickers,
  initialOverlays,
  initialFilter,
  onClose,
  onApply,
}: {
  baseImage: string
  stickers: BoothSticker[]
  initialOverlays: StripOverlay[]
  initialFilter: StripFilterValue
  onClose: () => void
  onApply: (result: {
    image: string
    overlays: StripOverlay[]
    filter: StripFilterValue
  }) => void
}) {
  const [overlays, setOverlays] = useState<StripOverlay[]>(() =>
    initialOverlays.map((overlay) => ({ ...overlay })),
  )
  const [filter, setFilter] = useState<StripFilterValue>(initialFilter)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [tab, setTab] = useState<EditorTab>("teks")
  const [stickerSearch, setStickerSearch] = useState("")
  const [aspectRatio, setAspectRatio] = useState(4 / 5)
  const [stageWidth, setStageWidth] = useState(360)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const stageRef = useRef<HTMLDivElement | null>(null)
  const dragCleanupRef = useRef<(() => void) | null>(null)

  const selected = overlays.find((overlay) => overlay.id === selectedId) ?? null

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
    const node = stageRef.current
    if (!node) return
    const update = () => setStageWidth(node.clientWidth || 360)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [onClose])

  useEffect(() => {
    return () => dragCleanupRef.current?.()
  }, [])

  const filteredStickers = useMemo(() => {
    const term = stickerSearch.trim().toLowerCase()
    return stickers.filter(
      (sticker) => !term || sticker.name.toLowerCase().includes(term),
    )
  }, [stickers, stickerSearch])

  /** Satu tombol menambahkan paket teks bawaan: nama, tanggal, dan tagline. */
  function addTextBundle() {
    const date = new Date().toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    })
    const presets: Array<{
      text: string
      y: number
      size: number
      font: StripFont
    }> = [
      { text: "Nama kamu", y: 0.08, size: 0.075, font: "display" },
      { text: date, y: 0.89, size: 0.045, font: "mono" },
      { text: "Best day ever", y: 0.94, size: 0.05, font: "display" },
    ]
    const created: StripOverlay[] = presets.map((preset) => ({
      id: createOverlayId(),
      type: "text",
      text: preset.text,
      x: 0.5,
      y: preset.y,
      size: preset.size,
      rotation: 0,
      color: "#FFFFFF",
      font: preset.font,
    }))
    setOverlays((current) => [...current, ...created])
    setSelectedId(created[0]?.id ?? null)
    setTab("teks")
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
    setOverlays((current) =>
      current.map((overlay) =>
        overlay.id === selectedId ? { ...overlay, ...patch } : overlay,
      ),
    )
  }

  function removeOverlay(id: string) {
    setOverlays((current) => current.filter((overlay) => overlay.id !== id))
    setSelectedId((current) => (current === id ? null : current))
  }

  function duplicateSelected() {
    if (!selected) return
    const copy: StripOverlay = {
      ...selected,
      id: createOverlayId(),
      x: clamp01(selected.x + 0.04),
      y: clamp01(selected.y + 0.04),
    }
    setOverlays((current) => [...current, copy])
    setSelectedId(copy.id)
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

    const rect = stage.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return
    const offsetX = (event.clientX - rect.left) / rect.width - overlay.x
    const offsetY = (event.clientY - rect.top) / rect.height - overlay.y

    dragCleanupRef.current?.()

    const handleMove = (moveEvent: PointerEvent) => {
      const x = clamp01(
        (moveEvent.clientX - rect.left) / rect.width - offsetX,
      )
      const y = clamp01(
        (moveEvent.clientY - rect.top) / rect.height - offsetY,
      )
      setOverlays((current) =>
        current.map((item) =>
          item.id === overlay.id ? { ...item, x, y } : item,
        ),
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

  /** Tarik sudut objek untuk mengubah ukuran tanpa lewat slider. */
  function startResize(
    event: React.PointerEvent<HTMLElement>,
    overlay: StripOverlay,
  ) {
    const wrapper = event.currentTarget.parentElement
    if (!wrapper) return
    event.preventDefault()
    event.stopPropagation()
    setSelectedId(overlay.id)

    const box = wrapper.getBoundingClientRect()
    if (box.width === 0 || box.height === 0) return
    const centerX = box.left + box.width / 2
    const centerY = box.top + box.height / 2
    const startDistance = Math.hypot(
      event.clientX - centerX,
      event.clientY - centerY,
    )
    if (startDistance < 4) return
    const startSize = overlay.size

    dragCleanupRef.current?.()

    const handleMove = (moveEvent: PointerEvent) => {
      const distance = Math.hypot(
        moveEvent.clientX - centerX,
        moveEvent.clientY - centerY,
      )
      const size = clampSize((startSize * distance) / startDistance)
      setOverlays((current) =>
        current.map((item) =>
          item.id === overlay.id ? { ...item, size } : item,
        ),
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

  /** Tarik titik di atas objek untuk memutar mengelilingi pusatnya. */
  function startRotate(
    event: React.PointerEvent<HTMLElement>,
    overlay: StripOverlay,
  ) {
    const stage = stageRef.current
    if (!stage) return
    event.preventDefault()
    event.stopPropagation()
    setSelectedId(overlay.id)

    const rect = stage.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return
    const centerX = rect.left + overlay.x * rect.width
    const centerY = rect.top + overlay.y * rect.height
    const startAngle = Math.atan2(
      event.clientY - centerY,
      event.clientX - centerX,
    )
    const startRotation = overlay.rotation ?? 0

    dragCleanupRef.current?.()

    const handleMove = (moveEvent: PointerEvent) => {
      const angle = Math.atan2(
        moveEvent.clientY - centerY,
        moveEvent.clientX - centerX,
      )
      const rotation = normalizeRotation(
        startRotation + ((angle - startAngle) * 180) / Math.PI,
      )
      setOverlays((current) =>
        current.map((item) =>
          item.id === overlay.id ? { ...item, rotation } : item,
        ),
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
      const image =
        overlays.length === 0 && filter === "none"
          ? baseImage
          : await composeDecoratedStrip(baseImage, overlays, filter)
      onApply({ image, overlays, filter })
    } catch {
      setError("Gagal menyusun hasil edit. Coba lagi.")
      setIsSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-[#2A0A0A]/70 backdrop-blur-[2px] sm:items-stretch sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="stripEditorTitle"
    >
      <div className="booth-sheet flex max-h-[96vh] w-full max-w-5xl flex-col overflow-hidden rounded-t-[16px] border border-[#BF3131]/25 bg-[#FFFBF3] shadow-[0_-18px_50px_-30px_rgba(42,10,10,0.6)] sm:my-auto sm:max-h-[calc(100vh-2rem)] sm:rounded-[3px]">
        <div className="flex items-start justify-between gap-4 border-b border-dashed border-[#BF3131]/25 px-4 py-3.5 sm:px-6">
          <div>
            <h2
              id="stripEditorTitle"
              className="text-lg font-bold tracking-[-0.02em] text-[#2A0A0A] sm:text-xl"
            >
              Edit strip
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[#7A5A50]">
              Tambah nama, sticker, dan filter. Geser elemen langsung di strip,
              tarik sudutnya untuk ukuran, tarik titik atas untuk rotasi, lalu
              simpan untuk kembali ke hasil.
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

        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="grid gap-4 p-4 sm:p-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
            <div className="min-w-0">
              <div className="flex justify-center rounded-[3px] border border-[#2A0A0A]/15 bg-[#1B0D0B] p-2 sm:p-3">
                <div
                  ref={stageRef}
                  className="relative w-full select-none overflow-visible rounded-[2px] bg-white"
                  style={{
                    aspectRatio: String(aspectRatio),
                    maxWidth: `calc(52vh * ${aspectRatio})`,
                  }}
                  onPointerDown={() => setSelectedId(null)}
                >
                  <img
                    src={baseImage}
                    alt="Strip yang akan diedit"
                    className="pointer-events-none absolute inset-0 h-full w-full"
                    style={{ filter: stripFilterCss(filter) }}
                  />

                  {overlays.map((overlay) => {
                    const isSelected = overlay.id === selectedId
                    const transform = `translate(-50%, -50%) rotate(${overlay.rotation}deg)`
                    const outline = isSelected
                      ? "outline outline-2 outline-offset-2 outline-[#BF3131]"
                      : "outline-none"

                    return (
                      <div
                        key={overlay.id}
                        className="absolute"
                        style={{
                          left: `${overlay.x * 100}%`,
                          top: `${overlay.y * 100}%`,
                          transform,
                          maxWidth: "100%",
                        }}
                      >
                        {overlay.type === "text" ? (
                          <button
                            type="button"
                            aria-label={`Teks: ${layerLabel(overlay)}`}
                            onPointerDown={(event) => startDrag(event, overlay)}
                            className={`block w-full cursor-grab touch-none whitespace-pre-line text-center active:cursor-grabbing ${outline}`}
                            style={{
                              color: overlay.color ?? "#FFFFFF",
                              fontFamily: stripFontFamily(overlay.font),
                              fontWeight: layerFontWeight(overlay.font),
                              fontSize: `${overlay.size * stageWidth}px`,
                              lineHeight: 1.16,
                              textShadow: "0 2px 6px rgba(0,0,0,0.35)",
                            }}
                          >
                            {overlay.text}
                          </button>
                        ) : overlay.imageUrl ? (
                          <button
                            type="button"
                            aria-label={`Sticker: ${layerLabel(overlay)}`}
                            onPointerDown={(event) => startDrag(event, overlay)}
                            className={`block cursor-grab touch-none active:cursor-grabbing ${outline}`}
                            style={{ width: overlay.size * stageWidth }}
                          >
                            <img
                              src={overlay.imageUrl}
                              alt=""
                              className="h-auto w-full"
                              draggable={false}
                            />
                          </button>
                        ) : null}

                        {isSelected ? (
                          <>
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute -top-8 left-1/2 h-3 w-px -translate-x-1/2 bg-[#BF3131]"
                            />
                            <span
                              aria-hidden="true"
                              title="Tarik untuk memutar"
                              onPointerDown={(event) =>
                                startRotate(event, overlay)
                              }
                              className="absolute -top-11 left-1/2 flex h-7 w-7 -translate-x-1/2 cursor-grab touch-none items-center justify-center rounded-full border-2 border-[#BF3131] bg-[#FFFBF3] text-[#BF3131] shadow-[0_1px_4px_rgba(42,10,10,0.35)] active:cursor-grabbing"
                            >
                              <svg
                                viewBox="0 0 24 24"
                                className="h-3.5 w-3.5"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              >
                                <path d="M20 12a8 8 0 1 1-2.6-5.9" />
                                <path d="M20 4v4h-4" />
                              </svg>
                            </span>
                            <span
                              aria-hidden="true"
                              title="Tarik untuk mengubah ukuran"
                              onPointerDown={(event) => startResize(event, overlay)}
                              className="absolute -bottom-2 -right-2 h-5 w-5 cursor-nwse-resize touch-none rounded-full border-2 border-[#BF3131] bg-[#FFFBF3] shadow-[0_1px_4px_rgba(42,10,10,0.35)]"
                            />
                          </>
                        ) : null}
                      </div>
                    )
                  })}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#7A5A50]">
                  Filter
                </span>
                {STRIP_FILTERS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={filter === option.value}
                    onClick={() => setFilter(option.value)}
                    className={`${CHIP_BASE} ${
                      filter === option.value ? CHIP_ACTIVE : CHIP_IDLE
                    } ${FOCUS_RING}`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>

              {overlays.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-1.5 border-t border-dashed border-[#BF3131]/25 pt-3">
                  {overlays.map((overlay) => {
                    const isSelected = overlay.id === selectedId
                    return (
                      <div
                        key={overlay.id}
                        className={`${CHIP_BASE} min-h-11 max-w-48 gap-1 pl-3 pr-1 ${
                          isSelected ? CHIP_ACTIVE : CHIP_IDLE
                        }`}
                      >
                        <button
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => setSelectedId(overlay.id)}
                          className={`min-w-0 flex-1 truncate text-left ${FOCUS_RING}`}
                        >
                          {layerLabel(overlay)}
                        </button>
                        <button
                          type="button"
                          aria-label={`Hapus ${layerLabel(overlay)}`}
                          title={`Hapus ${layerLabel(overlay)}`}
                          onClick={() => removeOverlay(overlay.id)}
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition hover:bg-[#BF3131]/10 ${FOCUS_RING}`}
                        >
                          <svg
                            viewBox="0 0 24 24"
                            className="h-4 w-4"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            aria-hidden="true"
                          >
                            <path d="M6 6l12 12M18 6 6 18" />
                          </svg>
                        </button>
                      </div>
                    )
                  })}
                </div>
              ) : null}
            </div>

            <div className="min-w-0 space-y-3">
              <div className="flex gap-1.5" role="tablist" aria-label="Panel edit">
                {(
                  [
                    { value: "teks", label: "Teks & nama" },
                    { value: "sticker", label: "Sticker" },
                  ] as const
                ).map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    role="tab"
                    aria-selected={tab === option.value}
                    onClick={() => setTab(option.value)}
                    className={`${CHIP_BASE} ${tab === option.value ? CHIP_ACTIVE : CHIP_IDLE} ${FOCUS_RING}`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>

              {tab === "teks" ? (
                <div className="space-y-2 rounded-[2px] border border-[#BF3131]/20 bg-[#FEF3E2]/50 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#7A5A50]">
                    Tambah teks
                  </p>
                  <button
                    type="button"
                    onClick={addTextBundle}
                    className={`${BTN_SECONDARY} w-full`}
                  >
                    + Tambah teks
                  </button>
                  <p className="text-[11px] leading-relaxed text-[#7A5A50]">
                    Sekali klik menambahkan nama, tanggal, dan tagline. Ketuk
                    teks di strip untuk menggeser atau mengubah isinya.
                  </p>
                </div>
              ) : (
                <div className="space-y-2 rounded-[2px] border border-[#BF3131]/20 bg-[#FEF3E2]/50 p-3">
                  <input
                    type="search"
                    value={stickerSearch}
                    onChange={(event) => setStickerSearch(event.target.value)}
                    placeholder="Cari sticker…"
                    aria-label="Cari sticker"
                    className={INPUT_CLASS}
                  />
                  {filteredStickers.length === 0 ? (
                    <p className="px-1 py-3 text-center text-xs leading-relaxed text-[#7A5A50]">
                      {stickers.length === 0
                        ? "Belum ada sticker aktif. Admin bisa menambahkannya di panel admin."
                        : "Sticker tidak ditemukan."}
                    </p>
                  ) : (
                    <div className="grid max-h-56 grid-cols-5 gap-1.5 overflow-y-auto pr-0.5">
                      {filteredStickers.map((sticker) => (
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
              )}

              {selected ? (
                <div className="space-y-3 rounded-[2px] border border-[#BF3131]/30 bg-[#FFFBF3] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#7A5A50]">
                      Elemen terpilih
                    </p>
                    <span className="max-w-32 truncate text-xs font-semibold text-[#2A0A0A]">
                      {layerLabel(selected)}
                    </span>
                  </div>

                  {selected.type === "text" ? (
                    <>
                      <label className="block">
                        <span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A5A50]">
                          Teks
                        </span>
                        <textarea
                          value={selected.text ?? ""}
                          maxLength={80}
                          rows={2}
                          onChange={(event) =>
                            updateSelected({ text: event.target.value })
                          }
                          className={`${INPUT_CLASS} resize-none`}
                        />
                      </label>

                      <div>
                        <span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A5A50]">
                          Font
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {STRIP_FONTS.map((option) => (
                            <button
                              key={option.value}
                              type="button"
                              aria-pressed={selected.font === option.value}
                              onClick={() => updateSelected({ font: option.value })}
                              style={{ fontFamily: stripFontFamily(option.value) }}
                              className={`${CHIP_BASE} ${
                                selected.font === option.value
                                  ? CHIP_ACTIVE
                                  : CHIP_IDLE
                              } ${FOCUS_RING}`}
                            >
                              {option.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A5A50]">
                          Warna
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {TEXT_COLORS.map((color) => (
                            <button
                              key={color}
                              type="button"
                              aria-label={`Warna ${color}`}
                              aria-pressed={
                                (selected.color ?? "").toUpperCase() ===
                                color.toUpperCase()
                              }
                              onClick={() => updateSelected({ color })}
                              style={{ backgroundColor: color }}
                              className={`h-8 w-8 rounded-full border transition ${
                                (selected.color ?? "").toUpperCase() ===
                                color.toUpperCase()
                                  ? "border-[#2A0A0A] ring-2 ring-[#BF3131]/40 ring-offset-1"
                                  : "border-[#2A0A0A]/20"
                              } ${FOCUS_RING}`}
                            />
                          ))}
                        </div>
                      </div>
                    </>
                  ) : null}

                  <label className="block">
                    <span className="flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A5A50]">
                      Ukuran
                      <span className="tabular-nums text-[#2A0A0A]">
                        {Math.round(selected.size * 100)}%
                      </span>
                    </span>
                    <input
                      type="range"
                      min={2}
                      max={60}
                      value={Math.round(selected.size * 100)}
                      onChange={(event) =>
                        updateSelected({ size: Number(event.target.value) / 100 })
                      }
                      className="mt-1.5 w-full accent-[#BF3131]"
                    />
                  </label>

                  <label className="block">
                    <span className="flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A5A50]">
                      Rotasi
                      <span className="tabular-nums text-[#2A0A0A]">
                        {selected.rotation}°
                      </span>
                    </span>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      value={selected.rotation}
                      onChange={(event) =>
                        updateSelected({ rotation: Number(event.target.value) })
                      }
                      className="mt-1.5 w-full accent-[#BF3131]"
                    />
                  </label>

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
                      className={BTN_GHOST}
                    >
                      Duplikat
                    </button>
                  </div>
                </div>
              ) : (
                <p className="rounded-[2px] border border-dashed border-[#BF3131]/30 bg-[#FEF3E2]/40 px-3 py-4 text-center text-xs leading-relaxed text-[#7A5A50]">
                  Tambah teks atau sticker, lalu ketuk elemennya untuk mengatur
                  ukuran, rotasi, dan warna.
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2 border-t border-dashed border-[#BF3131]/25 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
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

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            {error ? (
              <p className="text-xs font-medium text-[#BF3131]">{error}</p>
            ) : null}
            <button type="button" onClick={onClose} className={BTN_SECONDARY}>
              Kembali ke hasil
            </button>
            <button
              type="button"
              onClick={() => {
                void handleSave()
              }}
              disabled={isSaving}
              className={BTN_PRIMARY}
            >
              {isSaving ? "Menyimpan…" : "Simpan hasil"}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
