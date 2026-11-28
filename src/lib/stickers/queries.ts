import "server-only";

import { connection } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";
import {
  isSupabaseAdminConfigured,
  warnSupabaseNotConfigured,
} from "@/lib/supabase/config";
import type { BoothSticker, StickerKind, StickerRow } from "@/lib/stickers/types";
import { getStickerPublicUrl } from "@/lib/stickers/url";

const STICKER_COLUMNS =
  "id, name, kind, glyph, image_path, category, is_active, sort_order, created_at, updated_at";

function toRow(row: {
  id: number;
  name: string;
  kind: string;
  glyph: string | null;
  image_path: string | null;
  category: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}): StickerRow {
  return {
    ...row,
    kind: row.kind === "image" ? "image" : "emoji",
  };
}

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
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (error) {
    throw new Error(`Gagal memuat sticker: ${error.message}`);
  }

  return (data ?? []).map(toRow);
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
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (error) {
    throw new Error(`Gagal memuat sticker: ${error.message}`);
  }

  return (data ?? []).map((row) => {
    const sticker = toRow(row);
    const kind: StickerKind = sticker.kind;
    return {
      id: sticker.id,
      name: sticker.name,
      kind,
      glyph: sticker.glyph,
      imageUrl:
        kind === "image" && sticker.image_path
          ? getStickerPublicUrl(sticker.image_path)
          : null,
      category: sticker.category,
    };
  });
}
