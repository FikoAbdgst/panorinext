import "server-only";

import { connection } from "next/server";

import { createAdminClient } from "@/lib/supabase/admin";
import {
  isSupabaseAdminConfigured,
  warnSupabaseNotConfigured,
} from "@/lib/supabase/config";
import type {
  BoothPoseReference,
  PoseReferenceRow,
} from "@/lib/pose-references/types";
import { getPoseReferencePublicUrl } from "@/lib/pose-references/url";

const POSE_REFERENCE_COLUMNS =
  "id, title, category, image_path, is_active, sort_order, created_at, updated_at";

/** Semua referensi pose (termasuk nonaktif) untuk panel admin. */
export async function listPoseReferences(): Promise<PoseReferenceRow[]> {
  await connection();
  if (!isSupabaseAdminConfigured()) {
    warnSupabaseNotConfigured();
    return [];
  }

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("pose_references")
    .select(POSE_REFERENCE_COLUMNS)
    .order("sort_order", { ascending: true })
    .order("title", { ascending: true });

  if (error) {
    throw new Error(`Gagal memuat referensi pose: ${error.message}`);
  }

  return data ?? [];
}

/** Referensi pose aktif untuk kamera booth dan flipbook. */
export async function listActivePoseReferences(): Promise<
  BoothPoseReference[]
> {
  await connection();
  if (!isSupabaseAdminConfigured()) {
    warnSupabaseNotConfigured();
    return [];
  }

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("pose_references")
    .select(POSE_REFERENCE_COLUMNS)
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
    .order("title", { ascending: true });

  if (error) {
    throw new Error(`Gagal memuat referensi pose: ${error.message}`);
  }

  return (data ?? []).map((item) => ({
    id: item.id,
    title: item.title,
    category: item.category,
    imageUrl: getPoseReferencePublicUrl(item.image_path),
  }));
}
