"use client"

/* eslint-disable @next/next/no-img-element */

import { useState } from "react";

import type { FlipbookAsset } from "@/lib/flipbook/types";

/** Lebar varian kecil untuk lembar tambahan animasi hover thumbnail. */
const THUMBNAIL_WIDTH = 640;

/**
 * URL varian kecil overlay frame lewat optimizer Next.
 *
 * Dipakai hanya untuk halaman tambahan animasi hover, bukan untuk cover kartu:
 * PNG overlay 4K (6–7 MB) tidak perlu diunduh utuh ke browser untuk lembar
 * sekecil kartu. Quality 75 sesuai nilai `images.qualities` bawaan Next 16.
 */
export function frameThumbnailUrl(imageUrl: string): string {
  return `/_next/image?url=${encodeURIComponent(imageUrl)}&w=${THUMBNAIL_WIDTH}&q=75`;
}

export type FrameAssetImageVariant = "raw" | "thumb";

/**
 * Overlay frame flipbook.
 *
 * Cover memakai `variant="raw"` (URL asli Supabase). PNG overlay bisa 4K dan
 * 6–7 MB; optimizer Next punya timeout upstream 7 detik yang bisa berujung 504
 * bila beberapa file besar diminta bersamaan, sehingga cover bisa tampil
 * kosong. URL asli juga dipakai untuk preload kamera dan komposisi kanvas,
 * jadi browser cukup menyimpan satu salinan di cache.
 *
 * `variant="thumb"` memakai optimizer berukuran kecil untuk lembar tambahan
 * saat hover, dengan fallback ke URL asli bila optimizer gagal.
 */
export function FrameAssetImage({
  asset,
  className,
  eager = false,
  variant = "raw",
  onLoad,
  onError,
}: {
  asset: FlipbookAsset;
  className?: string;
  eager?: boolean;
  variant?: FrameAssetImageVariant;
  onLoad?: () => void;
  onError?: () => void;
}) {
  const [thumbFailed, setThumbFailed] = useState(false);
  const useThumb = variant === "thumb" && !thumbFailed;
  const src = useThumb ? frameThumbnailUrl(asset.imageUrl) : asset.imageUrl;

  return (
    <img
      key={src}
      src={src}
      alt=""
      draggable={false}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      onLoad={onLoad}
      onError={() => {
        if (useThumb) {
          setThumbFailed(true);
          return;
        }
        onError?.();
      }}
      className={`absolute inset-0 h-full w-full ${className ?? ""}`}
    />
  );
}
