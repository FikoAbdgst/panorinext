/**
 * Standar overlay flipbook. Kamera, halaman buku, dan pratinjau memakai
 * rasio yang sama supaya frame tidak tampil lebih kecil dari kamera.
 */
export const FLIPBOOK_FRAME_ASPECT = 16 / 9;
export const FLIPBOOK_FRAME_WIDTH = 1920;
export const FLIPBOOK_FRAME_HEIGHT = 1080;
export const FLIPBOOK_FRAME_SIZE_LABEL = "1920 × 1080 px (16:9)";

/**
 * Pita kosong di kiri setiap halaman foto (piksel kanvas 1200px) untuk lem
 * jilid saat flipbook dicetak. Isi frame/foto digeser ke kanan pita ini.
 */
export const FLIPBOOK_BINDING_MARGIN = 80;
