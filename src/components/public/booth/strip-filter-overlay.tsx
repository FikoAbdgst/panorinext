"use client";

import {
  stripFilterPreset,
  type StripFilterValue,
} from "@/lib/booth/decorate";

const GRAIN_DATA_URL =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='128' height='128'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

/**
 * Lapisan pratinjau untuk efek filter yang tidak bisa dilakukan CSS filter
 * murni (tint, vignette, grain). Letakkan di atas video/gambar kamera, di
 * bawah kontrol UI. Hasil capture memakai `applyStripFilterEffects` di
 * `decorate.ts` dengan parameter yang sama.
 */
export function StripFilterOverlay({
  filter,
  className,
}: {
  filter: StripFilterValue;
  className?: string;
}) {
  const preset = stripFilterPreset(filter);
  if (preset.value === "none") return null;

  const grainOpacity = Math.min(0.62, preset.grain * 0.85);

  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className ?? ""}`}
    >
      {preset.tint && preset.tint.opacity > 0 ? (
        <span
          className="absolute inset-0"
          style={{
            backgroundColor: preset.tint.color,
            opacity: preset.tint.opacity,
            mixBlendMode: preset.tint.blend,
          }}
        />
      ) : null}
      {preset.vignette > 0 ? (
        <span
          className="absolute inset-0"
          style={{
            background: `radial-gradient(ellipse at center, rgba(0, 0, 0, 0) 46%, rgba(0, 0, 0, ${preset.vignette}) 100%)`,
          }}
        />
      ) : null}
      {grainOpacity > 0 ? (
        <span
          className="absolute inset-0"
          style={{
            backgroundImage: GRAIN_DATA_URL,
            backgroundSize: "128px 128px",
            opacity: grainOpacity,
            mixBlendMode: "overlay",
          }}
        />
      ) : null}
    </span>
  );
}
