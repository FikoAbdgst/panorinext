/* eslint-disable @next/next/no-img-element */

import type { StoredPhoto } from "@/lib/live/client-helpers";
import type { LiveFrame } from "@/lib/live/types";

function percent(value: number, total: number): string {
  return `${(value / total) * 100}%`;
}

/**
 * Pratinjau frame live di dalam room. Tiap slot berisi satu foto gabungan
 * host + tamu. Ukuran bingkai selalu menjaga rasio asli frame; `maxHeightVh`
 * membatasi tinggi tanpa memaksa lebar (yang sebelumnya membuat frame gepeng).
 */
export function LiveStripPreview({
  frame,
  photos,
  className = "",
  showEmptyLabels = true,
  maxHeightVh,
}: {
  frame: LiveFrame;
  photos: Array<StoredPhoto | null>;
  className?: string;
  showEmptyLabels?: boolean;
  /** Batas tinggi dalam vh (mis. 46). Lebar menyesuaikan agar rasio tetap. */
  maxHeightVh?: number;
}) {
  const aspectRatio = frame.width / frame.height;
  return (
    <div
      className={`relative mx-auto w-full overflow-hidden rounded-lg bg-[#FEF3E2] shadow-[0_16px_36px_-26px_rgba(42,10,10,0.65)] ${className}`}
      style={{
        aspectRatio: `${frame.width} / ${frame.height}`,
        ...(maxHeightVh
          ? { maxWidth: `min(100%, ${aspectRatio * maxHeightVh}vh)` }
          : {}),
      }}
    >
      {frame.slots.map((slot, index) => {
        const photo = photos[index] ?? null;
        return (
          <div
            key={index}
            className="absolute overflow-hidden bg-[#BF3131]/16"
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
                alt={`Foto berdua slot ${index + 1}`}
                draggable={false}
                className="h-full w-full select-none object-cover"
              />
            ) : showEmptyLabels ? (
              <span className="flex h-full w-full items-center justify-center px-1 text-center text-[9px] font-bold uppercase tracking-[0.08em] text-[#5B3A32]/70">
                Berdua · {index + 1}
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
