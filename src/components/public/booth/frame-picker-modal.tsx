"use client"

/* eslint-disable @next/next/no-img-element */

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"

import type { BoothFrameOption } from "@/lib/booth/types"

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFBF3]"

const CHIP_BASE =
  "inline-flex min-h-9 items-center rounded-full border px-3 text-xs font-semibold transition"

const CHIP_ACTIVE =
  "border-[#BF3131] bg-[#BF3131] text-[#FEF3E2]"
const CHIP_IDLE =
  "border-[#BF3131]/25 bg-[#FFFBF3]/70 text-[#7A3E32] hover:border-[#BF3131]/50 hover:text-[#2A0A0A]"

type AccessFilter = "all" | "free" | "premium"

export function FramePickerModal({
  frames,
  currentFrameId,
  onSelect,
  onClose,
}: {
  frames: BoothFrameOption[]
  currentFrameId: number
  onSelect: (frame: BoothFrameOption) => void
  onClose: () => void
}) {
  const [search, setSearch] = useState("")
  const [category, setCategory] = useState("all")
  const [accessFilter, setAccessFilter] = useState<AccessFilter>("all")

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [onClose])

  const categories = useMemo(() => {
    const set = new Set<string>()
    for (const frame of frames) {
      if (frame.categoryName) set.add(frame.categoryName)
    }
    return [...set].sort((a, b) => a.localeCompare(b))
  }, [frames])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return frames.filter((frame) => {
      if (term && !frame.name.toLowerCase().includes(term)) return false
      if (category !== "all" && (frame.categoryName ?? "") !== category) {
        return false
      }
      if (accessFilter === "free" && !frame.isFree) return false
      if (accessFilter === "premium" && frame.isFree) return false
      return true
    })
  }, [frames, search, category, accessFilter])

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center overflow-y-auto bg-[#2A0A0A]/65 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="framePickerTitle"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="booth-sheet relative flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-[16px] border border-[#BF3131]/25 bg-[#FFFBF3] shadow-[0_-18px_50px_-30px_rgba(42,10,10,0.6)] sm:max-h-[88vh] sm:rounded-[3px] sm:shadow-[0_24px_60px_-30px_rgba(42,10,10,0.55)]">
        <div className="border-b border-dashed border-[#BF3131]/25 px-4 pb-3 pt-4 sm:px-6 sm:pb-4 sm:pt-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2
                id="framePickerTitle"
                className="text-xl font-bold tracking-[-0.02em] text-[#2A0A0A]"
              >
                Ganti frame
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#7A5A50]">
                Foto yang sudah kamu ambil tetap dipakai bila jumlah slotnya
                sama.
              </p>
            </div>
            <button
              type="button"
              aria-label="Tutup"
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

          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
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
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari nama frame…"
                aria-label="Cari frame"
                className={`min-h-11 w-full rounded-[2px] border border-[#BF3131]/30 bg-[#FFFBF3] py-2.5 pl-9 pr-3 text-sm text-[#2A0A0A] placeholder:text-[#9A7568] transition focus:border-[#BF3131] focus:outline-none focus:ring-2 focus:ring-[#BF3131]/20 ${FOCUS_RING}`}
              />
            </div>

            <div
              role="group"
              aria-label="Filter akses"
              className="flex gap-1.5"
            >
              {(
                [
                  { value: "all", label: "Semua" },
                  { value: "free", label: "Gratis" },
                  { value: "premium", label: "Premium" },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={accessFilter === option.value}
                  onClick={() => setAccessFilter(option.value)}
                  className={`${CHIP_BASE} ${
                    accessFilter === option.value ? CHIP_ACTIVE : CHIP_IDLE
                  } ${FOCUS_RING}`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {categories.length > 0 ? (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <button
                type="button"
                aria-pressed={category === "all"}
                onClick={() => setCategory("all")}
                className={`${CHIP_BASE} ${
                  category === "all" ? CHIP_ACTIVE : CHIP_IDLE
                } ${FOCUS_RING}`}
              >
                Semua kategori
              </button>
              {categories.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={category === item}
                  onClick={() => setCategory(item)}
                  className={`${CHIP_BASE} ${
                    category === item ? CHIP_ACTIVE : CHIP_IDLE
                  } ${FOCUS_RING}`}
                >
                  {item}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
          {filtered.length === 0 ? (
            <div className="border border-dashed border-[#BF3131]/35 bg-[#FEF3E2]/60 px-6 py-14 text-center">
              <p className="text-base font-bold text-[#2A0A0A]">
                Frame tidak ditemukan.
              </p>
              <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-[#6B4A40]">
                Coba kata kunci lain atau ubah filter kategori.
              </p>
            </div>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {filtered.map((option) => {
                const isActive = option.id === currentFrameId
                return (
                  <li key={option.id}>
                    {option.isAccessible ? (
                      <button
                        type="button"
                        onClick={() => onSelect(option)}
                        aria-current={isActive ? "true" : undefined}
                        className={`group flex w-full flex-col overflow-hidden rounded-[2px] border text-left transition ${
                          isActive
                            ? "border-[#BF3131] bg-[#FEF3E2] shadow-[3px_3px_0_#BF3131]"
                            : "border-[#BF3131]/20 bg-[#FFFBF3] hover:-translate-y-0.5 hover:border-[#BF3131]/60 hover:shadow-[3px_3px_0_rgba(191,49,49,0.25)]"
                        } ${FOCUS_RING}`}
                      >
                        <FrameThumb option={option} isActive={isActive} />
                      </button>
                    ) : (
                      <Link
                        href="/premium"
                        className={`group flex w-full flex-col overflow-hidden rounded-[2px] border border-dashed border-[#BF3131]/30 bg-[#FFFBF3] text-left transition hover:border-[#BF3131] ${FOCUS_RING}`}
                      >
                        <FrameThumb option={option} isActive={false} locked />
                        <span className="border-t border-[#BF3131]/15 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#BF3131]">
                          Buka paket premium
                        </span>
                      </Link>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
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

function FrameThumb({
  option,
  isActive,
  locked = false,
}: {
  option: BoothFrameOption
  isActive: boolean
  locked?: boolean
}) {
  return (
    <>
      <span className="relative block aspect-[4/5] w-full overflow-hidden bg-[#FEF3E2]">
        <span
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,rgba(191,49,49,0.1),transparent_70%)]"
        />
        {option.imageUrl ? (
          <img
            src={option.imageUrl}
            alt=""
            loading="lazy"
            className="absolute inset-0 h-full w-full object-contain p-1.5 transition duration-200 group-hover:scale-[1.03]"
          />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center p-2 text-center text-[10px] font-semibold uppercase tracking-[0.12em] text-[#BF3131]/60">
            Tanpa overlay
          </span>
        )}

        <span className="absolute left-1.5 top-1.5 flex flex-wrap gap-1">
          {isActive ? (
            <span className="rounded-[2px] bg-[#BF3131] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.1em] text-[#FEF3E2]">
              Dipakai
            </span>
          ) : null}
          {option.isFree ? (
            <span className="rounded-[2px] bg-[#FEF3E2]/90 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.1em] text-[#7A3E32]">
              Gratis
            </span>
          ) : (
            <span className="rounded-[2px] bg-[#2A0A0A]/80 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.1em] text-[#FEF3E2]">
              Premium
            </span>
          )}
        </span>

        {locked ? (
          <span className="absolute inset-0 flex items-center justify-center bg-[#2A0A0A]/45">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#FEF3E2] text-[#BF3131] shadow">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              >
                <rect x="5" y="10" width="14" height="10" rx="1.5" />
                <path d="M8 10V7a4 4 0 018 0v3" />
              </svg>
            </span>
          </span>
        ) : null}
      </span>

      <span className="block w-full px-2.5 py-2">
        <span className="block truncate text-xs font-semibold text-[#2A0A0A]">
          {option.name}
        </span>
        <span className="mt-0.5 block truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-[#7A5A50]">
          {option.slots.length} foto
          {option.categoryName ? ` · ${option.categoryName}` : ""}
        </span>
      </span>
    </>
  )
}
