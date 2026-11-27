import { NextResponse } from "next/server";

import { STORAGE_BUCKETS } from "@/lib/constants";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  isSupabaseAdminConfigured,
  warnSupabaseNotConfigured,
} from "@/lib/supabase/config";

/**
 * Signed upload URL untuk foto strip. Browser mengunggah langsung ke Supabase
 * agar tidak melewati batas body request Vercel.
 */
export async function POST() {
  if (!isSupabaseAdminConfigured()) {
    warnSupabaseNotConfigured();
    return NextResponse.json(
      { success: false, message: "Layanan cetak belum dikonfigurasi." },
      { status: 503 },
    );
  }

  try {
    const supabase = createAdminClient();
    const path = `print-${crypto.randomUUID()}.png`;
    const { data, error } = await supabase.storage
      .from(STORAGE_BUCKETS.photoResults)
      .createSignedUploadUrl(path, { upsert: false });

    if (error || !data) {
      return NextResponse.json(
        { success: false, message: "Gagal menyiapkan unggahan foto." },
        { status: 500 },
      );
    }

    return NextResponse.json({
      success: true,
      path: data.path,
      token: data.token,
    });
  } catch {
    return NextResponse.json(
      { success: false, message: "Gagal menyiapkan unggahan foto." },
      { status: 500 },
    );
  }
}
