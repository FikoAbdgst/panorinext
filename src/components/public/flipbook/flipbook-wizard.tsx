"use client"

import { FramePickerThumb } from "@/components/public/flipbook/frame-picker-thumb"
import { FLIPBOOK_CLIP_SECONDS, FLIPBOOK_PAGE_COUNT } from "@/lib/constants"
import type { FlipbookFrame } from "@/lib/flipbook/types"

export function FlipbookWizard({
  frames,
  selectedFrameId,
  onSelectFrame,
  onStartCapture,
}: {
  frames: FlipbookFrame[]
  selectedFrameId: number | null
  onSelectFrame: (id: number) => void | Promise<void>
  onStartCapture: () => void
}) {
  return (
    <div className="border border-[#BF3131]/25 bg-[#FFFBF3] p-5 shadow-[0_24px_60px_-48px_rgba(42,10,10,0.8)] sm:p-8">
      <h2 className="text-balance text-2xl font-extrabold leading-[1.02] tracking-[-0.035em] text-[#2A0A0A] sm:text-3xl">
        Pilih frame flipbook.
      </h2>
      <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#5B3A32]">
        Ketuk satu frame untuk membuka kamera, lalu rekam video{" "}
        {FLIPBOOK_CLIP_SECONDS} detik. Videonya otomatis jadi{" "}
        {FLIPBOOK_PAGE_COUNT} foto, lalu diputar sebagai flipbook.
      </p>

      {frames.length > 0 ? (
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {frames.map((frame) => {
            const active = frame.id === selectedFrameId
            return (
              <button
                key={frame.id}
                type="button"
                aria-pressed={active}
                aria-label={`Pakai frame ${frame.name}`}
                onClick={() => {
                  void Promise.resolve(onSelectFrame(frame.id)).then(() =>
                    onStartCapture(),
                  )
                }}
                className={`group relative flex flex-col overflow-hidden rounded-lg border-2 bg-[#FEF3E2]/50 p-2 text-left transition hover:border-[#BF3131]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FEF3E2] ${
                  active ? "border-[#BF3131]" : "border-[#BF3131]/20"
                }`}
              >
                <span className="relative flex h-28 w-full items-center justify-center overflow-hidden rounded-md bg-[#FFFBF3] sm:h-32">
                  <FramePickerThumb frame={frame} />
                </span>
                <span className="mt-2 flex w-full min-w-0 items-center justify-between gap-2">
                  <span className="min-w-0 flex-1 truncate text-xs font-semibold text-[#2A0A0A]">
                    {frame.name}
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#BF3131] px-2 py-1 text-[9px] font-bold uppercase tracking-[0.08em] text-[#FEF3E2]">
                    Pakai
                  </span>
                </span>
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
          Kamera akan meminta izin browser saat pertama kali dipakai.
        </p>
      ) : null}
    </div>
  )
}
