import type { FrameSlot } from "@/lib/frames/types";
import type { BoothSticker } from "@/lib/stickers/types";

/** Data frame yang dibutuhkan halaman booth. */
export type BoothFrame = {
  id: number;
  name: string;
  /** URL publik overlay PNG (frame.frames). */
  imageUrl: string | null;
  width: number;
  height: number;
  slots: FrameSlot[];
  isFree: boolean;
};

/** Frame pada modal "Ganti frame" di booth. */
export type BoothFrameOption = BoothFrame & {
  categoryName: string | null;
  /** False untuk frame premium yang belum terbuka untuk sesi ini. */
  isAccessible: boolean;
};

export type { BoothSticker };
