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
  poseReferences: "pose-references",
  boothBackgrounds: "booth-backgrounds",
  liveResults: "live-results",
  general: "general",
} as const;

/** Durasi video rekaman flipbook, dalam detik. */
export const FLIPBOOK_CLIP_SECONDS = 6;

/** Satu sesi flipbook = 20 halaman foto, di luar cover (21 lembar total). */
export const FLIPBOOK_PAGE_COUNT = 20;

/**
 * Jumlah overlay halaman per tipe frame di admin. Foto lebih banyak dari
 * overlay, jadi 20 foto dibagi rata ke overlay yang ada (lihat
 * `overlayIndexFor`).
 */
export const FLIPBOOK_OVERLAY_PAGE_COUNT = 10;

/** Total durasi rekaman (ms). */
export const FLIPBOOK_CLIP_MS = FLIPBOOK_CLIP_SECONDS * 1000;

/** Jarak antar foto (ms) saat merekam: 20 foto dibagi rata sepanjang klip. */
export const FLIPBOOK_FRAME_INTERVAL_MS = FLIPBOOK_CLIP_MS / FLIPBOOK_PAGE_COUNT;

/** Total durasi putar flipbook (detik): seluruh foto diputar dalam waktu ini. */
export const FLIPBOOK_PLAYBACK_SECONDS = 2;

/** Durasi tampil tiap foto saat diputar (ms). */
export const FLIPBOOK_PLAYBACK_INTERVAL_MS =
  (FLIPBOOK_PLAYBACK_SECONDS * 1000) / FLIPBOOK_PAGE_COUNT;