"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseAdminConfigured } from "@/lib/supabase/config";

/** Tambah counter pemakaian frame (dipanggil saat booth dibuka). */
export async function incrementFrameUsedAction(frameId: number): Promise<void> {
  if (!Number.isInteger(frameId) || frameId <= 0) return;
  if (!isSupabaseAdminConfigured()) return;

  const supabase = createAdminClient();
  await supabase.rpc("increment_frame_used", { p_frame_id: frameId });
}
