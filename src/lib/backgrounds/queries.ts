import "server-only";

import { connection } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";
import {
  isSupabaseAdminConfigured,
  warnSupabaseNotConfigured,
} from "@/lib/supabase/config";
import type { BackgroundRow, BoothBackground } from "@/lib/backgrounds/types";
import { getBackgroundPublicUrl } from "@/lib/backgrounds/url";

const BACKGROUND_COLUMNS =
  "id, name, image_path, is_active, sort_order, created_at, updated_at";

/** Semua latar (termasuk nonaktif) untuk panel admin. */
export async function listBackgrounds(): Promise<BackgroundRow[]> {
  await connection();
  if (!isSupabaseAdminConfigured()) {
    warnSupabaseNotConfigured();
    return [];
  }

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("booth_backgrounds")
    .select(BACKGROUND_COLUMNS)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (error) {
    throw new Error(`Gagal memuat latar booth: ${error.message}`);
  }

  return data ?? [];
}

/** Latar aktif untuk meja edit photostrip di halaman booth. */
export async function listActiveBackgrounds(): Promise<BoothBackground[]> {
  await connection();
  if (!isSupabaseAdminConfigured()) {
    warnSupabaseNotConfigured();
    return [];
  }

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("booth_backgrounds")
    .select(BACKGROUND_COLUMNS)
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (error) {
    throw new Error(`Gagal memuat latar booth: ${error.message}`);
  }

  return (data ?? []).map((item) => ({
    id: item.id,
    name: item.name,
    imageUrl: getBackgroundPublicUrl(item.image_path),
  }));
}
