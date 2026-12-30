"use client"

import {
  FACE_AR_EFFECTS,
  type FaceArEffectValue,
} from "@/lib/booth/face-ar"

import type { FaceArStatus } from "./use-face-ar"

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFBF3]"

/** Pemilih efek wajah AR yang dipakai di live room, booth, dan flipbook. */
export function FaceArPicker({
  value,
  onChange,
  disabled,
  status = "idle",
  onRetry,
  className,
}: {
  value: FaceArEffectValue
  onChange: (value: FaceArEffectValue) => void
  disabled?: boolean
  status?: FaceArStatus
  onRetry?: () => void
  className?: string
}) {
  const showStatus = value !== "none"

  return (
    <div className={className}>
      <div
        role="group"
        aria-label="Efek wajah AR"
        className="flex touch-pan-x gap-2 overflow-x-auto px-0.5 pb-1.5 [scrollbar-color:rgba(191,49,49,0.35)_transparent] [scrollbar-width:thin]"
      >
        {FACE_AR_EFFECTS.map((effect) => {
          const active = value === effect.value
          return (
            <button
              key={effect.value}
              type="button"
              aria-pressed={active}
              disabled={disabled}
              onClick={() => onChange(effect.value)}
              className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold transition disabled:pointer-events-none disabled:opacity-45 ${FOCUS_RING} ${
                active
                  ? "border-[#BF3131] bg-[#BF3131] text-[#FEF3E2] shadow-[0_4px_12px_-6px_rgba(191,49,49,0.85)]"
                  : "border-[#BF3131]/20 bg-[#FFFBF3] text-[#7A3E32] hover:border-[#BF3131]/45 hover:bg-[#FEF3E2]"
              }`}
            >
              <span
                aria-hidden="true"
                className="h-4 w-4 shrink-0 rounded-full border border-[#2A0A0A]/10"
                style={{ backgroundImage: effect.swatch }}
              />
              {effect.label}
            </button>
          )
        })}
      </div>
      {showStatus && status === "loading" ? (
        <p
          role="status"
          className="mt-1 flex items-center gap-1.5 text-[11px] leading-snug text-[#7A5A50]"
        >
          <span
            aria-hidden="true"
            className="h-3 w-3 shrink-0 animate-spin rounded-full border-2 border-[#BF3131]/25 border-t-[#BF3131]"
          />
          Menyiapkan pelacak wajah…
        </p>
      ) : null}
      {showStatus && status === "error" ? (
        <div
          role="status"
          className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px] leading-snug text-[#BF3131]"
        >
          <span>Pelacak wajah gagal dimuat.</span>
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              disabled={disabled}
              className={`inline-flex min-h-11 items-center rounded-full px-2 text-[11px] font-bold underline underline-offset-2 transition hover:bg-[#BF3131]/8 disabled:pointer-events-none disabled:opacity-45 ${FOCUS_RING}`}
            >
              Coba lagi
            </button>
          ) : null}
        </div>
      ) : null}
      {showStatus && status === "ready" ? (
        <p className="mt-1 hidden text-[11px] leading-snug text-[#7A5A50] sm:block">
          Efek mengikuti wajah dan ikut tersimpan ke foto.
        </p>
      ) : null}
    </div>
  )
}
