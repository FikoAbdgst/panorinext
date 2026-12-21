"use server";

import { revalidatePath } from "next/cache";

import { STORAGE_BUCKETS } from "@/lib/constants";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/auth";
import { isSupabaseAdminConfigured } from "@/lib/supabase/config";
import { getNextSortOrder } from "@/lib/supabase/next-sort-order";

export type BackgroundFormState = {
  status: "idle" | "error" | "success";
  message?: string;
};

const IMAGE_PATH_PATTERN =
  /^background-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpe?g|webp)$/i;

type BackgroundFields = {
  name: string;
  imagePath: string;
  isActive: boolean;
};

function asString(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function readFields(formData: FormData): { error: string } | BackgroundFields {
  const name = asString(formData, "name");
  const imagePath = asString(formData, "image_path");
  const isActive = formData.get("is_active") === "on";

  if (!name) {
    return { error: "Nama latar wajib diisi." };
  }
  if (name.length > 80) {
    return { error: "Nama latar maksimal 80 karakter." };
  }

  if (!imagePath) {
    return { error: "Unggah gambar latar terlebih dahulu." };
  }
  if (!IMAGE_PATH_PATTERN.test(imagePath)) {
    return { error: "Gambar latar tidak valid. Unggah ulang gambarnya." };
  }

  return {
    name,
    imagePath,
    isActive,
  };
}

function revalidateBackgrounds() {
  revalidatePath("/admin/backgrounds");
  revalidatePath("/booth");
}

/** Signed upload URL untuk gambar latar booth. */
export async function createBackgroundImageUploadUrlAction(): Promise<
  { path: string; token: string } | { error: string }
> {
  await requireAdmin();

  if (!isSupabaseAdminConfigured()) {
    return { error: "Supabase belum dikonfigurasi." };
  }

  try {
    const supabase = createAdminClient();
    const path = `background-${crypto.randomUUID()}.png`;
    const { data, error } = await supabase.storage
      .from(STORAGE_BUCKETS.boothBackgrounds)
      .createSignedUploadUrl(path, { upsert: false });

    if (error || !data) {
      return { error: "Gagal menyiapkan unggahan gambar." };
    }

    return { path: data.path, token: data.token };
  } catch {
    return { error: "Gagal menyiapkan unggahan gambar." };
  }
}

export async function createBackgroundAction(
  _prevState: BackgroundFormState,
  formData: FormData,
): Promise<BackgroundFormState> {
  await requireAdmin();

  const fields = readFields(formData);
  if ("error" in fields) {
    return { status: "error", message: fields.error };
  }

  const supabase = createAdminClient();
  const sortOrder = await getNextSortOrder("booth_backgrounds");
  const { error } = await supabase.from("booth_backgrounds").insert({
    name: fields.name,
    image_path: fields.imagePath,
    is_active: fields.isActive,
    sort_order: sortOrder,
  });
  if (error) {
    return {
      status: "error",
      message: `Gagal menyimpan latar: ${error.message}`,
    };
  }

  revalidateBackgrounds();
  return { status: "success", message: "Latar booth berhasil ditambahkan!" };
}

export async function updateBackgroundAction(
  backgroundId: number,
  _prevState: BackgroundFormState,
  formData: FormData,
): Promise<BackgroundFormState> {
  await requireAdmin();

  if (!Number.isInteger(backgroundId) || backgroundId <= 0) {
    return { status: "error", message: "ID latar tidak valid." };
  }

  const fields = readFields(formData);
  if ("error" in fields) {
    return { status: "error", message: fields.error };
  }

  const supabase = createAdminClient();
  const { data: existing } = await supabase
    .from("booth_backgrounds")
    .select("image_path")
    .eq("id", backgroundId)
    .maybeSingle();

  const { error } = await supabase
    .from("booth_backgrounds")
    .update({
      name: fields.name,
      image_path: fields.imagePath,
      is_active: fields.isActive,
    })
    .eq("id", backgroundId);
  if (error) {
    return {
      status: "error",
      message: `Gagal memperbarui latar: ${error.message}`,
    };
  }

  const previousImage = existing?.image_path ?? null;
  if (previousImage && previousImage !== fields.imagePath) {
    await supabase.storage
      .from(STORAGE_BUCKETS.boothBackgrounds)
      .remove([previousImage]);
  }

  revalidateBackgrounds();
  return { status: "success", message: "Latar booth berhasil diperbarui!" };
}

export async function deleteBackgroundAction(
  formData: FormData,
): Promise<{ success: boolean; message?: string }> {
  await requireAdmin();

  const id = Number(String(formData.get("id") ?? "").trim());
  if (!Number.isInteger(id) || id <= 0) {
    return { success: false, message: "ID latar tidak valid." };
  }

  const supabase = createAdminClient();
  const { data: existing } = await supabase
    .from("booth_backgrounds")
    .select("image_path")
    .eq("id", id)
    .maybeSingle();

  const { error } = await supabase
    .from("booth_backgrounds")
    .delete()
    .eq("id", id);
  if (error) {
    return { success: false, message: `Gagal menghapus latar: ${error.message}` };
  }

  if (existing?.image_path) {
    await supabase.storage
      .from(STORAGE_BUCKETS.boothBackgrounds)
      .remove([existing.image_path]);
  }

  revalidateBackgrounds();
  return { success: true };
}
