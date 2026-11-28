export const APP_NAME = "PanoriCam";

export const BRAND = {
  primary: "#BF3131",
  primaryLight: "#F16767",
  cream: "#FEF3E2",
} as const;

/**
 * Ukuran "standar" overlay frame, dalam piksel.
 * Hanya pedoman lunak: admin tetap boleh mengunggah ukuran lain, tapi akan
 * diberi peringatan (bukan diblokir) jika berbeda dari nilai ini.
 */
export const FRAME_STANDARD_SIZE = { width: 380, height: 1000 } as const;

/** Bucket Supabase Storage. */
export const STORAGE_BUCKETS = {
  frames: "frames",
  flipbookFrames: "flipbook-frames",
  paymentProofs: "payment-proofs",
  photoResults: "photo-results",
  productImages: "print-products",
  stickers: "stickers",
  general: "general",
} as const;

/** Durasi video rekaman flipbook, dalam detik. */
export const FLIPBOOK_CLIP_SECONDS = 6;

/** Jumlah foto yang diambil dari video per detik. */
export const FLIPBOOK_FPS = 3;

/** Satu sesi flipbook = 6 detik x 3 foto/detik = 18 halaman foto. */
export const FLIPBOOK_PAGE_COUNT = FLIPBOOK_CLIP_SECONDS * FLIPBOOK_FPS;

/**
 * Jumlah overlay halaman per tipe frame di admin. Foto ke-11 dan seterusnya
 * dibagi rata ke overlay yang ada (lihat `overlayIndexFor`).
 */
export const FLIPBOOK_OVERLAY_PAGE_COUNT = 10;

/** Jarak antar foto (ms) saat merekam. */
export const FLIPBOOK_FRAME_INTERVAL_MS = 1000 / FLIPBOOK_FPS;

/** Total durasi rekaman (ms). */
export const FLIPBOOK_CLIP_MS = FLIPBOOK_CLIP_SECONDS * 1000;

/** Total durasi putar flipbook (detik): seluruh foto diputar dalam waktu ini. */
export const FLIPBOOK_PLAYBACK_SECONDS = 4;

/** Durasi tampil tiap foto saat diputar (ms). */
export const FLIPBOOK_PLAYBACK_INTERVAL_MS =
  (FLIPBOOK_PLAYBACK_SECONDS * 1000) / FLIPBOOK_PAGE_COUNT;