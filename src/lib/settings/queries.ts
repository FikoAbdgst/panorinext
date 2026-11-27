import "server-only";

import { STORAGE_BUCKETS } from "@/lib/constants";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseAdminConfigured } from "@/lib/supabase/config";
import { publicStorageUrl } from "@/lib/supabase/storage";

/** QRIS bawaan (file statis di /public) sebelum admin mengunggah sendiri. */
export const DEFAULT_QRIS_IMAGE_URL = "/qris.jpg";

export type GeneralSettings = {
  qrisImagePath: string | null;
  qrisImageUrl: string;
  /** Nomor e-wallet / DANA tujuan transfer. */
  ewalletNumber: string;
  /** Nama pemilik rekening e-wallet. */
  ewalletName: string;
};

/** Pengaturan umum lintas fitur (dipakai juga oleh alur Cetak & Kirim). */
export async function loadGeneralSettings(): Promise<GeneralSettings> {
  const fallback: GeneralSettings = {
    qrisImagePath: null,
    qrisImageUrl: DEFAULT_QRIS_IMAGE_URL,
    ewalletNumber: "",
    ewalletName: "",
  };
  if (!isSupabaseAdminConfigured()) return fallback;

  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("app_settings")
      .select("qris_image_path, ewallet_number, ewallet_name")
      .eq("id", true)
      .maybeSingle();

    if (error) {
      console.warn("[settings] gagal memuat pengaturan umum:", error.message);
      return fallback;
    }

    const path = data?.qris_image_path ?? null;
    return {
      qrisImagePath: path,
      qrisImageUrl:
        publicStorageUrl(STORAGE_BUCKETS.general, path) ??
        DEFAULT_QRIS_IMAGE_URL,
      ewalletNumber: data?.ewallet_number ?? "",
      ewalletName: data?.ewallet_name ?? "",
    };
  } catch (error) {
    console.warn(
      "[settings] gagal memuat pengaturan umum:",
      error instanceof Error ? error.message : error,
    );
    return fallback;
  }
}
