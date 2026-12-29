"use client";

import { useEffect } from "react";

import { formatLiveSlots } from "@/lib/live/links";
import type { LiveFrame } from "@/lib/live/types";

import { LiveFrameThumb } from "./live-frame-thumb";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFBF3]";

export function LiveFramePickerModal({
  frames,
  currentFrameId,
  saving,
  onSelect,
  onClose,
}: {
  frames: LiveFrame[];
  currentFrameId: number | null;
  saving: boolean;
  onSelect: (frame: LiveFrame) => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[75] flex items-end justify-center overflow-y-auto bg-[#2A0A0A]/65 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="liveFramePickerTitle"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="relative flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl border border-[#BF3131]/25 bg-[#FFFBF3] shadow-[0_24px_60px_-30px_rgba(42,10,10,0.55)] sm:max-h-[88vh] sm:rounded-2xl">
        <div className="border-b border-dashed border-[#BF3131]/25 px-4 pb-4 pt-5 sm:px-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2
                id="liveFramePickerTitle"
                className="text-xl font-bold tracking-[-0.02em] text-[#2A0A0A]"
              >
                Pilih frame live
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#7A5A50]">
                Hanya frame dengan jumlah slot genap. Tiap putaran mengisi 2
                slot: host lalu tamu.
              </p>
            </div>
            <button
              type="button"
              aria-label="Tutup pemilih frame"
              onClick={onClose}
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[#7A5A50] transition hover:bg-[#BF3131]/8 hover:text-[#2A0A0A] ${FOCUS_RING}`}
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
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A5A50]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#BF3131]/45" />
              Slot host
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#2A0A0A]/25" />
              Slot tamu
            </span>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          {frames.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#BF3131]/25 bg-[#FEF3E2]/60 px-5 py-10 text-center">
              <p className="text-sm font-semibold text-[#2A0A0A]">
                Belum ada frame yang cocok untuk live.
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#7A5A50]">
                Tambahkan frame gratis dengan jumlah slot genap (2, 4, 6, …)
                dari panel admin.
              </p>
            </div>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {frames.map((frame) => {
                const active = frame.id === currentFrameId;
                return (
                  <li key={frame.id}>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => onSelect(frame)}
                      aria-pressed={active}
                      className={`group flex w-full flex-col items-stretch rounded-xl border p-2.5 text-left transition disabled:cursor-wait disabled:opacity-60 ${FOCUS_RING} ${
                        active
                          ? "border-[#BF3131] bg-[#FEF3E2] shadow-[0_10px_24px_-18px_rgba(191,49,49,0.8)]"
                          : "border-[#BF3131]/15 bg-[#FEF3E2]/50 hover:border-[#BF3131]/45 hover:bg-[#FEF3E2]"
                      }`}
                    >
                      <div className="flex h-36 items-center justify-center overflow-hidden rounded-lg bg-[#FEF3E2]/70">
                        <LiveFrameThumb frame={frame} className="h-32" />
                      </div>
                      <div className="mt-2.5 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#2A0A0A]">
                            {frame.name}
                          </p>
                          <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#7A5A50]">
                            {formatLiveSlots(frame.slots.length)}
                          </p>
                        </div>
                        {active ? (
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#BF3131] text-[#FEF3E2]">
                            <svg
                              aria-hidden="true"
                              viewBox="0 0 24 24"
                              className="h-3 w-3"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2.4"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M5 12.5l4.5 4.5L20 7" />
                            </svg>
                          </span>
                        ) : null}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
