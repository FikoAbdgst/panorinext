import { FLIPBOOK_PAGE_COUNT } from "@/lib/constants";
import type { FrameSlot } from "@/lib/frames/types";

/** Halaman pembuka, halaman foto, atau penutup flipbook. */
export type FlipbookAssetKind = "cover" | "page" | "back";

/**
 * Satu area bolong pada sampul.
 *
 * `x`/`y`/`w`/`h` adalah kotak pembungkus dalam piksel PNG asli. `mask`
 * menyimpan bentuk aslinya (hasil magic wand) sebagai bitmask run-length, jadi
 * areanya bebas dan tidak harus kotak. Cutout lama tanpa `mask` dianggap kotak
 * penuh.
 */
export type FlipbookCutout = FrameSlot & {
  mask?: string;
};

/**
 * Satu overlay PNG di dalam tipe frame flipbook.
 *
 * `pageIndex` bernilai 0 untuk sampul/penutup, dan 1..10 untuk overlay halaman.
 * `slots` opsional; bila kosong, foto mengisi penuh area overlay.
 */
export type FlipbookAsset = {
  id: number;
  kind: FlipbookAssetKind;
  pageIndex: number;
  imageUrl: string;
  width: number;
  height: number;
  slots: FrameSlot[];
  /**
   * Area kosong pada sampul. Koordinat memakai piksel PNG asli. Area ini
   * ditampilkan kosong di layar dan dibuat transparan saat PNG diekspor,
   * supaya bisa dilubangi saat dicetak.
   */
  cutouts: FlipbookCutout[];
};

/**
 * Satu TIPE frame flipbook berisi 12 overlay:
 * 1 sampul + 10 halaman + 1 penutup.
 *
 * `pages` selalu berurutan halaman 1..10. Nilai `null` berarti aset belum
 * diunggah (hanya mungkin terlihat di panel admin).
 */
export type FlipbookFrame = {
  id: number;
  name: string;
  slug: string;
  isActive: boolean;
  sortOrder: number;
  cover: FlipbookAsset | null;
  pages: Array<FlipbookAsset | null>;
  back: FlipbookAsset | null;
};

/** Tipe frame dianggap siap dipakai user bila 12 overlay sudah lengkap. */
export function isFlipbookFrameComplete(frame: FlipbookFrame): boolean {
  return Boolean(frame.cover && frame.back) && frame.pages.every(Boolean);
}

/**
 * Menentukan overlay mana yang dipakai foto ke-`index` (mulai dari 0).
 *
 * Foto lebih banyak dari overlay (18 foto, 10 overlay): overlay dibagi rata
 * sepanjang klip, jadi overlay 1 dipakai foto paling awal dan overlay
 * terakhir dipakai foto paling akhir. Jika jumlahnya sama, pemetaannya
 * satu-satu.
 */
export function overlayIndexFor(
  index: number,
  overlayCount: number,
  photoCount: number = FLIPBOOK_PAGE_COUNT,
): number {
  if (overlayCount <= 0 || photoCount <= 0) {
    return 0;
  }
  const mapped = Math.floor((index * overlayCount) / photoCount);
  return Math.max(0, Math.min(overlayCount - 1, mapped));
}

/** Overlay untuk foto ke-`index`, sesuai pemetaan `overlayIndexFor`. */
export function pageAssetAt<T>(
  pages: ReadonlyArray<T | null>,
  index: number,
): T | null {
  if (pages.length === 0) {
    return null;
  }
  return pages[overlayIndexFor(index, pages.length)] ?? null;
}

/** Urutan label aset untuk panel admin. */
export function flipbookAssetLabel(
  kind: FlipbookAssetKind,
  pageIndex: number,
): string {
  if (kind === "cover") {
    return "Sampul";
  }
  if (kind === "back") {
    return "Penutup";
  }
  return `Halaman ${String(pageIndex).padStart(2, "0")}`;
}