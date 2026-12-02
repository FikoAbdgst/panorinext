import Image from "next/image";

import type { FlipbookAsset } from "@/lib/flipbook/types";

/**
 * Overlay frame flipbook lewat optimizer Next.
 *
 * PNG sumber bisa 2880 x 1620 dan lebih dari 2 MB. Optimizer menyajikan
 * WebP kecil sesuai ukuran tampil, jadi thumbnail pemilih frame tidak
 * mengunduh aset penuh satu per satu.
 *
 * `eager` dipakai untuk lapisan yang sudah dipasang sebelum dibutuhkan
 * (mis. halaman flipbook mini di thumbnail). Tanpa itu browser menunda
 * pengunduhan sampai lapisan terlihat, dan animasi hover sempat menampilkan
 * lembar kosong.
 */
export function FrameAssetImage({
  asset,
  sizes,
  className,
  quality = 72,
  eager = false,
}: {
  asset: FlipbookAsset;
  /** Petunjuk lebar tampil untuk memilih varian yang tepat. */
  sizes: string;
  className?: string;
  quality?: number;
  eager?: boolean;
}) {
  return (
    <Image
      src={asset.imageUrl}
      alt=""
      fill
      sizes={sizes}
      quality={quality}
      loading={eager ? "eager" : "lazy"}
      draggable={false}
      className={className}
    />
  );
}
