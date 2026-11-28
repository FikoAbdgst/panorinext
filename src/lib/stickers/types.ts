export type StickerKind = "emoji" | "image";

/** Baris tabel `stickers` untuk panel admin. */
export type StickerRow = {
  id: number;
  name: string;
  kind: StickerKind;
  glyph: string | null;
  image_path: string | null;
  category: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

/** Sticker aktif yang dikirim ke editor booth (sudah berisi URL publik). */
export type BoothSticker = {
  id: number;
  name: string;
  kind: StickerKind;
  glyph: string | null;
  imageUrl: string | null;
  category: string | null;
};
