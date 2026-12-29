/* eslint-disable @next/next/no-img-element */

import type { LiveFrame } from "@/lib/live/types";

function percent(value: number, total: number): string {
  return `${(value / total) * 100}%`;
}

/**
 * Pratinjau frame live: setiap slot (satu foto berisi host + tamu) diberi
 * rona merah brand, lalu overlay PNG frame digambar di atasnya.
 */
export function LiveFrameThumb({
  frame,
  className = "h-36",
}: {
  frame: LiveFrame;
  className?: string;
}) {
  return (
    <div
      className={`relative mx-auto shrink-0 ${className}`}
      style={{ aspectRatio: `${frame.width} / ${frame.height}` }}
    >
      <div className="absolute inset-0 overflow-hidden bg-[#FEF3E2]">
        {frame.slots.map((slot, index) => (
          <div
            key={index}
            className="absolute overflow-hidden bg-[#BF3131]/30"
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
            <span className="sr-only">Slot foto berdua {index + 1}</span>
          </div>
        ))}
      </div>
      {/* Overlay frame di atas area slot, sama seperti hasil komposit. */}
      <img
        src={frame.imageUrl}
        alt={`Frame ${frame.name}`}
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full select-none object-fill"
      />
    </div>
  );
}
