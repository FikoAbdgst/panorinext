import Image from "next/image";

import type { FlipbookAsset } from "@/lib/flipbook/types";

/**
 * Overlay frame flipbook lewat optimizer Next.
 *
 * PNG sumber bisa 2880 x 1620 dan lebih dari 2 MB. Optimizer menyajikan
 * WebP kecil sesuai ukuran tampil, jadi thumbnail pemilih frame dan halaman
 * flipbook tidak lagi mengunduh aset penuh satu per satu.
 */
export function FrameAssetImage({
  asset,
  sizes,
  className,
  quality = 72,
  priority = false,
}: {
  asset: FlipbookAsset;
  /** Petunjuk lebar tampil untuk memilih varian yang tepat. */
  sizes: string;
  className?: string;
  quality?: number;
  priority?: boolean;
}) {
  return (
    <Image
      src={asset.imageUrl}
      alt=""
      fill
      sizes={sizes}
      quality={quality}
      priority={priority}
      draggable={false}
      className={className}
    />
  );
}
