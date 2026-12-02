"use client"

import { FramePickerThumb } from "@/components/public/flipbook/frame-picker-thumb"
import { FLIPBOOK_CLIP_SECONDS, FLIPBOOK_PAGE_COUNT } from "@/lib/constants"
import type { FlipbookFrame } from "@/lib/flipbook/types"

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FEF3E2]"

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

export function FlipbookWizard({
  frames,
  selectedFrameId,
  onSelectFrame,
  onStartCapture,
}: {
  frames: FlipbookFrame[]
  selectedFrameId: number | null
  onSelectFrame: (id: number) => void
  onStartCapture: () => void
}) {
  return (
    <div className="border border-[#BF3131]/25 bg-[#FFFBF3] p-6 shadow-[0_24px_60px_-48px_rgba(42,10,10,0.8)] sm:p-8">
      <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#BF3131]">
        Flipbook · {FLIPBOOK_CLIP_SECONDS} detik · {FLIPBOOK_PAGE_COUNT} halaman
      </p>
      <h2 className="mt-2 text-balance text-3xl font-extrabold leading-[0.98] tracking-[-0.04em] text-[#2A0A0A] sm:text-4xl">
        Pilih frame flipbook.
      </h2>
      <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#5B3A32]">
        Frame PNG dipakai di setiap halaman. Ketuk satu frame untuk langsung
        membuka kamera, lalu rekam video {FLIPBOOK_CLIP_SECONDS} detik. Videonya
        otomatis jadi {FLIPBOOK_PAGE_COUNT} foto, lalu diputar sebagai flipbook.
      </p>

      {frames.length > 0 ? (
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {frames.map((frame) => {
            const active = frame.id === selectedFrameId
            return (
              <button
                key={frame.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  onSelectFrame(frame.id)
                  onStartCapture()
                }}
                title={`Pakai frame ${frame.name}`}
                className={`relative flex flex-col overflow-hidden rounded-[2px] border-2 bg-[#FEF3E2]/50 p-2 transition ${
                  active
                    ? "border-[#BF3131] bg-[#FEF3E2] shadow-[3px_3px_0_#BF3131]"
                    : "border-[#BF3131]/20 hover:border-[#BF3131]/60"
                } ${FOCUS_RING}`}
              >
                <span className="relative flex h-28 w-full items-center justify-center overflow-hidden bg-[#FFFBF3] sm:h-32">
                  <FramePickerThumb frame={frame} />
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
      ) : (
        <div className="mt-6 border border-dashed border-[#BF3131]/30 bg-[#FEF3E2]/50 p-6 text-center">
          <p className="text-sm font-bold text-[#2A0A0A]">
            Belum ada frame flipbook.
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[#7A5A50]">
            Frame flipbook akan muncul di sini setelah tersedia.
          </p>
        </div>
      )}

      {frames.length > 0 ? (
        <p className="mt-4 text-xs leading-relaxed text-[#7A5A50]">
          Ketuk salah satu frame untuk langsung membuka kamera. Kamera butuh
          izin browser saat pertama kali dipakai.
        </p>
      ) : null}
    </div>
  )
}
