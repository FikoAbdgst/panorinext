import "server-only";

import { connection } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";
import {
  isSupabaseAdminConfigured,
  warnSupabaseNotConfigured,
} from "@/lib/supabase/config";
import type { BoothSticker, StickerRow } from "@/lib/stickers/types";
import { getStickerPublicUrl } from "@/lib/stickers/url";

const STICKER_COLUMNS =
  "id, name, image_path, is_active, sort_order, created_at, updated_at";

/** Semua sticker (termasuk nonaktif) untuk panel admin. */
export async function listStickers(): Promise<StickerRow[]> {
  await connection();
  if (!isSupabaseAdminConfigured()) {
    warnSupabaseNotConfigured();
    return [];
  }

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("stickers")
    .select(STICKER_COLUMNS)
    .not("image_path", "is", null)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (error) {
    throw new Error(`Gagal memuat sticker: ${error.message}`);
  }

  return data ?? [];
}

/** Sticker aktif untuk editor strip di halaman booth. */
export async function listActiveStickers(): Promise<BoothSticker[]> {
  await connection();
  if (!isSupabaseAdminConfigured()) {
    warnSupabaseNotConfigured();
    return [];
  }

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("stickers")
    .select(STICKER_COLUMNS)
    .not("image_path", "is", null)
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (error) {
    throw new Error(`Gagal memuat sticker: ${error.message}`);
  }

  return (data ?? []).map((sticker) => ({
    id: sticker.id,
    name: sticker.name,
    imageUrl: getStickerPublicUrl(sticker.image_path),
  }));
}
