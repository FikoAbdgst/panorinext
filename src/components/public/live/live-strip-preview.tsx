/* eslint-disable @next/next/no-img-element */

import type { StoredPhoto } from "@/lib/live/client-helpers";
import type { LiveFrame } from "@/lib/live/types";

function percent(value: number, total: number): string {
  return `${(value / total) * 100}%`;
}

/**
 * Pratinjau frame live di dalam room. Slot genap = host, ganjil = tamu.
 * Foto yang sudah diambil host ditampilkan di posisi slot masing-masing.
 */
export function LiveStripPreview({
  frame,
  photos,
  className = "",
  showEmptyLabels = true,
}: {
  frame: LiveFrame;
  photos: Array<StoredPhoto | null>;
  className?: string;
  showEmptyLabels?: boolean;
}) {
  return (
    <div
      className={`relative mx-auto w-full overflow-hidden rounded-lg bg-[#FEF3E2] shadow-[0_16px_36px_-26px_rgba(42,10,10,0.65)] ${className}`}
      style={{ aspectRatio: `${frame.width} / ${frame.height}` }}
    >
      {frame.slots.map((slot, index) => {
        const photo = photos[index] ?? null;
        const isHost = index % 2 === 0;
        return (
          <div
            key={index}
            className={`absolute overflow-hidden ${
              isHost ? "bg-[#BF3131]/18" : "bg-[#2A0A0A]/14"
            }`}
            style={{
              left: percent(slot.x, frame.width),
              top: percent(slot.y, frame.height),
              width: percent(slot.w, frame.width),
              height: percent(slot.h, frame.height),
              transform: slot.rotation
                ? `rotate(${slot.rotation}deg)`
                : undefined,
              transformOrigin: "center",
            }}
          >
            {photo ? (
              <img
                src={photo.objectUrl}
                alt={`Foto ${isHost ? "host" : "tamu"} slot ${index + 1}`}
                draggable={false}
                className="h-full w-full select-none object-cover"
              />
            ) : showEmptyLabels ? (
              <span className="flex h-full w-full items-center justify-center px-1 text-center text-[9px] font-bold uppercase tracking-[0.08em] text-[#5B3A32]/70">
                {isHost ? `Host · ${Math.floor(index / 2) + 1}` : `Tamu · ${Math.floor(index / 2) + 1}`}
              </span>
            ) : null}
          </div>
        );
      })}
      <img
        src={frame.imageUrl}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full select-none object-fill"
      />
    </div>
  );
}
