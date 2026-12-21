/** Baris tabel `booth_backgrounds` untuk panel admin. */
export type BackgroundRow = {
  id: number;
  name: string;
  image_path: string;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

/** Latar aktif yang dikirim ke booth photostrip. */
export type BoothBackground = {
  id: number;
  name: string;
  imageUrl: string;
};
