/** Baris tabel `pose_references` untuk panel admin. */
export type PoseReferenceRow = {
  id: number;
  title: string;
  category: string | null;
  image_path: string;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

/** Referensi pose aktif yang dikirim ke kamera booth/flipbook. */
export type BoothPoseReference = {
  id: number;
  title: string;
  category: string | null;
  imageUrl: string;
};
