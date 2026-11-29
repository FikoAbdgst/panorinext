/** Baris tabel `stickers` untuk panel admin. */
export type StickerRow = {
  id: number;
  name: string;
  image_path: string;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

/** Sticker aktif yang dikirim ke editor booth (sudah berisi URL publik). */
export type BoothSticker = {
  id: number;
  name: string;
  imageUrl: string;
};
