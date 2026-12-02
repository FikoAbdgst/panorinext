"use client"

import { useEffect, useMemo, useRef, useState } from "react"

import { FramePickerThumb } from "@/components/public/flipbook/frame-picker-thumb"
import type { FlipbookFrame } from "@/lib/flipbook/types"

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFBF3]"

function CheckIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-3.5 w-3.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 13l4 4L19 7" />
    </svg>
  )
}

export function FlipbookFramePickerModal({
  frames,
  selectedFrameId,
  onSelect,
  onClose,
}: {
  frames: FlipbookFrame[]
  selectedFrameId: number | null
  onSelect: (id: number) => void
  onClose: () => void
}) {
  const [search, setSearch] = useState("")
  const searchRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose()
      }
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    window.addEventListener("keydown", onKeyDown)
    searchRef.current?.focus()
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener("keydown", onKeyDown)
    }
  }, [onClose])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) {
      return frames
    }
    return frames.filter((frame) => frame.name.toLowerCase().includes(term))
  }, [frames, search])

  return (
    <div
      className="fixed inset-0 z-[85] flex items-end justify-center overflow-y-auto bg-[#2A0A0A]/65 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="flipbookFramePickerTitle"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose()
        }
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-[16px] border border-[#BF3131]/25 bg-[#FFFBF3] shadow-[0_-18px_50px_-30px_rgba(42,10,10,0.6)] sm:max-h-[88vh] sm:rounded-[3px] sm:shadow-[0_24px_60px_-30px_rgba(42,10,10,0.55)]">
        <div className="border-b border-dashed border-[#BF3131]/25 px-4 pb-3 pt-4 sm:px-6 sm:pb-4 sm:pt-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2
                id="flipbookFramePickerTitle"
                className="text-xl font-bold tracking-[-0.02em] text-[#2A0A0A]"
              >
                Ganti frame flipbook
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#7A5A50]">
                Foto yang sudah direkam tetap dipakai. Memilih frame lain akan
                mengatur ulang edit sampul.
              </p>
            </div>
            <button
              type="button"
              aria-label="Tutup pemilih frame"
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

          <div className="relative mt-3">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A5A50]"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            >
              <circle cx="11" cy="11" r="6.5" />
              <path d="M16 16l4 4" />
            </svg>
            <input
              ref={searchRef}
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari nama frame..."
              aria-label="Cari frame flipbook"
              className={`min-h-11 w-full rounded-[2px] border border-[#BF3131]/30 bg-[#FFFBF3] py-2.5 pl-9 pr-3 text-sm text-[#2A0A0A] placeholder:text-[#9A7568] transition focus:border-[#BF3131] focus:outline-none focus:ring-2 focus:ring-[#BF3131]/20 ${FOCUS_RING}`}
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {filtered.map((frame, index) => {
              const active = frame.id === selectedFrameId
              return (
                <button
                  key={frame.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    onSelect(frame.id)
                    onClose()
                  }}
                  title={frame.name}
                  className={`relative flex flex-col overflow-hidden rounded-[2px] border-2 bg-[#FEF3E2]/50 p-2 text-left transition ${
                    active
                      ? "border-[#BF3131] bg-[#FEF3E2] shadow-[3px_3px_0_#BF3131]"
                      : "border-[#BF3131]/20 hover:-translate-y-0.5 hover:border-[#BF3131]/60"
                  } ${FOCUS_RING}`}
                >
                  <span className="relative flex h-28 w-full items-center justify-center overflow-hidden bg-[#FFFBF3]">
                    <FramePickerThumb frame={frame} priority={index < 3} />
                  </span>
                  <span className="mt-2 w-full truncate text-center text-[10px] font-bold uppercase tracking-[0.1em] text-[#7A3E32]">
                    {frame.name}
                  </span>
                  {active ? (
                    <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#BF3131] text-[#FEF3E2]">
                      <CheckIcon />
                    </span>
                  ) : null}
                </button>
              )
            })}
          </div>

          {filtered.length === 0 ? (
            <div className="mt-4 border border-dashed border-[#BF3131]/30 bg-[#FEF3E2]/50 p-6 text-center">
              <p className="text-sm font-bold text-[#2A0A0A]">
                Frame tidak ditemukan.
              </p>
              <p className="mt-1 text-xs text-[#7A5A50]">
                Coba kata kunci lain.
              </p>
            </div>
          ) : null}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-dashed border-[#BF3131]/25 px-4 py-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7A5A50] sm:px-6">
          <span className="tabular-nums">
            {filtered.length} dari {frames.length} frame
          </span>
          <span>Frame aktif ditandai</span>
        </div>
      </div>
    </div>
  )
}
