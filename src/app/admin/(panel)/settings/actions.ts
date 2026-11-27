"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { STORAGE_BUCKETS } from "@/lib/constants";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/auth";
import { isSupabaseAdminConfigured } from "@/lib/supabase/config";

const IMAGE_PATH_PATTERN =
  /^(product|qris)-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpe?g|webp)$/i;

function back(message: string, tone: "saved" | "error"): never {
  redirect(
    `/admin/settings?${tone}=${encodeURIComponent(message)}`,
  );
}

/** Signed upload URL untuk gambar QRIS di pengaturan umum. */
export async function createGeneralImageUploadUrlAction(): Promise<
  { path: string; token: string } | { error: string }
> {
  await requireAdmin();

  if (!isSupabaseAdminConfigured()) {
    return { error: "Supabase belum dikonfigurasi." };
  }

  try {
    const supabase = createAdminClient();
    const path = `qris-${crypto.randomUUID()}.png`;
    const { data, error } = await supabase.storage
      .from(STORAGE_BUCKETS.general)
      .createSignedUploadUrl(path, { upsert: false });

    if (error || !data) {
      return { error: "Gagal menyiapkan unggahan gambar." };
    }

    return { path: data.path, token: data.token };
  } catch {
    return { error: "Gagal menyiapkan unggahan gambar." };
  }
}

export async function updateGeneralSettingsAction(
  formData: FormData,
): Promise<void> {
  await requireAdmin();

  if (!isSupabaseAdminConfigured()) {
    back("Supabase belum dikonfigurasi, pengaturan belum bisa disimpan.", "error");
  }

  const qrisImagePath = String(formData.get("qris_image_path") ?? "").trim();
  if (qrisImagePath && !IMAGE_PATH_PATTERN.test(qrisImagePath)) {
    back("Gambar QRIS tidak valid. Unggah ulang gambarnya.", "error");
  }

  const ewalletNumber = String(formData.get("ewallet_number") ?? "").trim();
  const ewalletName = String(formData.get("ewallet_name") ?? "").trim();
  if (!ewalletNumber) {
    back("Nomor e-wallet wajib diisi.", "error");
  }
  if (!ewalletName) {
    back("Nama pemilik e-wallet wajib diisi.", "error");
  }
  if (ewalletNumber.length > 40 || ewalletName.length > 80) {
    back("Nomor atau nama e-wallet terlalu panjang.", "error");
  }

  const supabase = createAdminClient();
  const { data: existing, error: readError } = await supabase
    .from("app_settings")
    .select("qris_image_path")
    .eq("id", true)
    .maybeSingle();

  if (readError) {
    back(`Gagal membaca pengaturan: ${readError.message}`, "error");
  }

  const nextPath = qrisImagePath || null;
  const { error } = await supabase
    .from("app_settings")
    .update({
      qris_image_path: nextPath,
      ewallet_number: ewalletNumber,
      ewallet_name: ewalletName,
    })
    .eq("id", true);

  if (error) {
    back(`Gagal menyimpan pengaturan: ${error.message}`, "error");
  }

  const previousPath = existing?.qris_image_path ?? null;
  if (previousPath && previousPath !== nextPath) {
    await supabase.storage
      .from(STORAGE_BUCKETS.general)
      .remove([previousPath]);
  }

  revalidatePath("/admin/settings");
  revalidatePath("/admin/print");
  revalidatePath("/");

  back(
    nextPath
      ? "Pengaturan umum disimpan."
      : "Pengaturan umum disimpan. QRIS kembali memakai gambar bawaan.",
    "saved",
  );
}
