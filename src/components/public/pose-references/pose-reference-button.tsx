"use client"

/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useMemo, useState } from "react"
import { createPortal } from "react-dom"

import type { BoothPoseReference } from "@/lib/pose-references/types"

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FEF3E2]"

/**
 * Tombol opsional "Butuh ide pose?" untuk kamera booth/flipbook. Membuka
 * panel berisi galeri referensi pose dalam modal terpisah, jadi gambar
 * referensi hanya jadi panduan saat bergaya dan tidak pernah ikut masuk ke
 * hasil foto.
 */
export function PoseReferenceButton({
  references,
  triggerLabel = "Butuh ide pose?",
  triggerClassName,
  disabled = false,
  slotCount = 0,
  slotUsage,
  defaultSlot = 0,
  onSlotChange,
  onInsert,
}: {
  references: BoothPoseReference[]
  triggerLabel?: string
  triggerClassName?: string
  disabled?: boolean
  /** Jumlah slot frame. Bila > 0 dan onInsert diisi, pose bisa dimasukkan ke slot. */
  slotCount?: number
  /** Jumlah pose yang sudah ada di tiap slot, untuk penanda di pemilih slot. */
  slotUsage?: number[]
  /** Slot yang dipilih saat panel dibuka, mis. slot yang sedang akan difoto. */
  defaultSlot?: number
  /** Dipanggil saat pengguna memilih slot tujuan di panel referensi pose. */
  onSlotChange?: (slotIndex: number) => void
  onInsert?: (
    reference: BoothPoseReference,
    slotIndex: number,
  ) => Promise<void> | void
}) {
  const [open, setOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [category, setCategory] = useState<string>("all")
  const [selectedSlot, setSelectedSlot] = useState(0)
  const [isInserting, setIsInserting] = useState(false)
  const [insertError, setInsertError] = useState<string | null>(null)

  const canInsert = Boolean(onInsert && slotCount > 0)
  const clampSlot = useCallback(
    (index: number) =>
      Math.min(Math.max(index, 0), Math.max(slotCount - 1, 0)),
    [slotCount],
  )
  const activeSlot = clampSlot(selectedSlot)

  const categories = useMemo(() => {
    const set = new Set<string>()
    for (const item of references) {
      const value = item.category?.trim()
      if (value) set.add(value)
    }
    return [...set]
  }, [references])

  const filtered = useMemo(() => {
    if (category === "all") return references
    return references.filter((item) => item.category === category)
  }, [references, category])

  const selected =
    references.find((item) => item.id === selectedId) ?? null

  const closePanel = useCallback(() => {
    setOpen(false)
    setSelectedId(null)
    setCategory("all")
    setInsertError(null)
  }, [])

  const openPanel = useCallback(() => {
    const nextSlot = clampSlot(defaultSlot)
    setSelectedSlot(nextSlot)
    setInsertError(null)
    if (canInsert) onSlotChange?.(nextSlot)
    setOpen(true)
  }, [canInsert, clampSlot, defaultSlot, onSlotChange])

  const selectSlot = useCallback(
    (index: number) => {
      const nextSlot = clampSlot(index)
      setSelectedSlot(nextSlot)
      onSlotChange?.(nextSlot)
    },
    [clampSlot, onSlotChange],
  )

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closePanel()
    }
    window.addEventListener("keydown", onKeyDown)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      window.removeEventListener("keydown", onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [closePanel, open])

  const pickRandom = useCallback(() => {
    setInsertError(null)
    if (filtered.length === 0) return
    if (filtered.length === 1) {
      setSelectedId(filtered[0].id)
      return
    }
    const pool = filtered.filter((item) => item.id !== selectedId)
    const next = pool[Math.floor(Math.random() * pool.length)]
    if (next) setSelectedId(next.id)
  }, [filtered, selectedId])

  const handleInsert = useCallback(async () => {
    if (!selected || !onInsert || !canInsert || isInserting) return
    setIsInserting(true)
    setInsertError(null)
    try {
      onSlotChange?.(activeSlot)
      await onInsert(selected, activeSlot)
      closePanel()
    } catch {
      setInsertError(
        "Gagal memasukkan pose ke frame. Coba lagi atau pilih slot lain.",
      )
    } finally {
      setIsInserting(false)
    }
  }, [
    activeSlot,
    canInsert,
    closePanel,
    isInserting,
    onInsert,
    onSlotChange,
    selected,
  ])

  if (references.length === 0) return null

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={openPanel}
        className={
          triggerClassName ??
          `inline-flex min-h-9 items-center justify-center gap-1.5 rounded-[2px] border border-[#BF3131]/20 bg-[#FFFBF3] px-2 text-[11px] font-semibold text-[#7A3E32] transition hover:border-[#BF3131]/45 hover:bg-[#FEF3E2] disabled:pointer-events-none disabled:opacity-40 ${FOCUS_RING}`
        }
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="h-4 w-4 shrink-0"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="5" r="2.2" />
          <path d="M12 7.4v5.1M12 12.5l-3.2 7.5M12 12.5l3.2 7.5M5.5 9.5 12 11l6.5-1.5" />
        </svg>
        {triggerLabel}
      </button>

      {open
        ? createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Referensi pose"
          className="fixed inset-0 z-[90] flex items-end justify-center overflow-y-auto bg-[#2A0A0A]/65 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) closePanel()
          }}
        >
          <div className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-[16px] border border-[#BF3131]/25 bg-[#FFFBF3] p-4 shadow-[0_-18px_50px_-30px_rgba(42,10,10,0.6)] sm:rounded-[3px] sm:p-6 sm:shadow-[0_24px_60px_-30px_rgba(42,10,10,0.55)]">
            <div className="flex items-start justify-between gap-3 border-b border-dashed border-[#BF3131]/25 pb-3">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#BF3131]">
                  Ide pose
                </p>
                <h2 className="mt-0.5 text-lg font-extrabold leading-tight text-[#2A0A0A]">
                  {selected
                    ? selected.title
                    : canInsert
                      ? "Pilih pose, lalu slotnya"
                      : "Pilih pose yang kamu mau"}
                </h2>
                {selected?.category ? (
                  <p className="mt-0.5 text-xs text-[#7A5A50]">
                    {selected.category}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={closePanel}
                aria-label="Tutup referensi pose"
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[2px] text-[#7A5A50] transition hover:bg-[#BF3131]/8 hover:text-[#2A0A0A] ${FOCUS_RING}`}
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
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </div>

            {selected ? (
              <div className="mt-4 space-y-3">
                <div className="flex max-h-[55vh] items-center justify-center overflow-hidden rounded-[2px] border border-[#BF3131]/15 bg-[#FEF3E2]">
                  <img
                    src={selected.imageUrl}
                    alt={selected.title}
                    className="max-h-[55vh] w-auto max-w-full object-contain"
                  />
                </div>

                {canInsert ? (
                  <div className="rounded-[3px] border border-[#BF3131]/20 bg-[#FEF3E2]/60 p-2.5">
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#7A5A50]">
                      Pilih slot tujuan
                    </p>
                    <div
                      className="mt-1.5 flex flex-wrap gap-1.5"
                      role="group"
                      aria-label="Pilih slot pose"
                    >
                      {Array.from({ length: slotCount }, (_, index) => {
                        const active = activeSlot === index
                        const used = slotUsage?.[index] ?? 0
                        return (
                          <button
                            key={index}
                            type="button"
                            aria-pressed={active}
                            disabled={isInserting}
                            onClick={() => selectSlot(index)}
                            className={`inline-flex min-h-9 items-center justify-center gap-1 rounded-[2px] border px-3 text-[11px] font-semibold transition disabled:opacity-50 ${
                              active
                                ? "border-[#BF3131] bg-[#BF3131] text-[#FEF3E2]"
                                : "border-[#BF3131]/20 bg-[#FFFBF3] text-[#7A3E32] hover:border-[#BF3131]/45 hover:bg-[#FEF3E2]"
                            } ${FOCUS_RING}`}
                          >
                            Slot {index + 1}
                            {used > 0 ? (
                              <span
                                className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold tabular-nums ${
                                  active
                                    ? "bg-[#FEF3E2] text-[#BF3131]"
                                    : "bg-[#BF3131]/12 text-[#BF3131]"
                                }`}
                              >
                                {used}
                              </span>
                            ) : null}
                          </button>
                        )
                      })}
                    </div>
                    {slotUsage?.some((count) => count > 0) ? (
                      <p className="mt-1.5 text-[10px] leading-relaxed text-[#7A5A50]">
                        Angka kecil menunjukkan jumlah pose yang sudah ada di
                        slot itu.
                      </p>
                    ) : null}
                    {insertError ? (
                      <p className="mt-1.5 text-[11px] font-medium text-[#BF3131]">
                        {insertError}
                      </p>
                    ) : null}
                  </div>
                ) : null}

                {canInsert ? (
                  <button
                    type="button"
                    disabled={isInserting}
                    onClick={() => {
                      void handleInsert()
                    }}
                    className={`inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-[2px] bg-[#BF3131] px-4 py-2 text-xs font-semibold text-[#FEF3E2] transition hover:bg-[#A02828] disabled:pointer-events-none disabled:opacity-60 ${FOCUS_RING}`}
                  >
                    {isInserting
                      ? "Memasukkan pose…"
                      : `Masukkan ke Slot ${activeSlot + 1}`}
                  </button>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={isInserting}
                    onClick={() => setSelectedId(null)}
                    className={`inline-flex min-h-11 items-center justify-center rounded-[2px] border border-[#BF3131]/35 bg-[#FFFBF3] px-4 py-2 text-xs font-semibold text-[#BF3131] transition hover:border-[#BF3131] hover:bg-[#FEF3E2] disabled:opacity-50 ${FOCUS_RING}`}
                  >
                    Lihat galeri
                  </button>
                  <button
                    type="button"
                    disabled={isInserting}
                    onClick={pickRandom}
                    className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[2px] bg-[#BF3131] px-4 py-2 text-xs font-semibold text-[#FEF3E2] transition hover:bg-[#A02828] disabled:opacity-50 ${FOCUS_RING}`}
                  >
                    Acak lagi
                  </button>
                </div>

              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCategory("all")}
                      className={`min-h-9 rounded-[2px] border px-2.5 text-[11px] font-semibold transition ${
                        category === "all"
                          ? "border-[#BF3131] bg-[#BF3131] text-[#FEF3E2]"
                          : "border-[#BF3131]/20 bg-[#FFFBF3] text-[#7A3E32] hover:border-[#BF3131]/45"
                      } ${FOCUS_RING}`}
                    >
                      Semua
                    </button>
                    {categories.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setCategory(item)}
                        className={`min-h-9 rounded-[2px] border px-2.5 text-[11px] font-semibold transition ${
                          category === item
                            ? "border-[#BF3131] bg-[#BF3131] text-[#FEF3E2]"
                            : "border-[#BF3131]/20 bg-[#FFFBF3] text-[#7A3E32] hover:border-[#BF3131]/45"
                        } ${FOCUS_RING}`}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={pickRandom}
                    className={`inline-flex min-h-9 items-center justify-center rounded-[2px] bg-[#BF3131] px-3 py-1.5 text-[11px] font-semibold text-[#FEF3E2] transition hover:bg-[#A02828] ${FOCUS_RING}`}
                  >
                    Acak satu
                  </button>
                </div>

                {filtered.length === 0 ? (
                  <p className="py-6 text-center text-sm text-[#7A5A50]">
                    Belum ada referensi untuk kategori ini.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {filtered.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setInsertError(null)
                          setSelectedId(item.id)
                        }}
                        className={`group overflow-hidden rounded-[2px] border border-[#BF3131]/15 bg-[#FEF3E2] text-left transition hover:border-[#BF3131] ${FOCUS_RING}`}
                      >
                        <span className="block aspect-square overflow-hidden bg-[#FEF3E2]">
                          <img
                            src={item.imageUrl}
                            alt={item.title}
                            loading="lazy"
                            className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.03]"
                          />
                        </span>
                        <span className="block truncate px-2 py-1.5 text-[11px] font-semibold text-[#2A0A0A]">
                          {item.title}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <p className="mt-4 border-t border-dashed border-[#BF3131]/25 pt-3 text-[11px] leading-relaxed text-[#7A5A50]">
              {canInsert
                ? "Pose yang dimasukkan ikut ke hasil strip dan masih bisa diatur ukurannya atau dihapus di meja edit. Opsional, jadi boleh dilewati."
                : "Referensi hanya panduan saat bergaya. Gambar ini tidak ikut tersimpan ke hasil foto."}
            </p>
          </div>
        </div>,
        document.body,
      )
        : null}
    </>
  )
}
