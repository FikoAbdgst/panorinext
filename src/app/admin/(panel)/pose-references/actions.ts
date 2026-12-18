"use server";

import { revalidatePath } from "next/cache";

import { STORAGE_BUCKETS } from "@/lib/constants";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/auth";
import { isSupabaseAdminConfigured } from "@/lib/supabase/config";
import { getNextSortOrder } from "@/lib/supabase/next-sort-order";

export type PoseReferenceFormState = {
  status: "idle" | "error" | "success";
  message?: string;
};

const IMAGE_PATH_PATTERN =
  /^pose-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpe?g|webp)$/i;

type PoseReferenceFields = {
  title: string;
  category: string | null;
  imagePath: string;
  isActive: boolean;
};

function asString(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function readFields(
  formData: FormData,
): { error: string } | PoseReferenceFields {
  const title = asString(formData, "title");
  const categoryRaw = asString(formData, "category");
  const imagePath = asString(formData, "image_path");
  const isActive = formData.get("is_active") === "on";

  if (!title) {
    return { error: "Judul referensi wajib diisi." };
  }
  if (title.length > 80) {
    return { error: "Judul referensi maksimal 80 karakter." };
  }
  if (categoryRaw.length > 40) {
    return { error: "Kategori maksimal 40 karakter." };
  }

  if (!imagePath) {
    return { error: "Unggah gambar referensi terlebih dahulu." };
  }
  if (!IMAGE_PATH_PATTERN.test(imagePath)) {
    return { error: "Gambar referensi tidak valid. Unggah ulang gambarnya." };
  }

  return {
    title,
    category: categoryRaw || null,
    imagePath,
    isActive,
  };
}

function revalidatePoseReferences() {
  revalidatePath("/admin/pose-references");
  revalidatePath("/booth");
  revalidatePath("/flipbook");
}

/** Signed upload URL untuk gambar referensi pose. */
export async function createPoseReferenceImageUploadUrlAction(): Promise<
  { path: string; token: string } | { error: string }
> {
  await requireAdmin();

  if (!isSupabaseAdminConfigured()) {
    return { error: "Supabase belum dikonfigurasi." };
  }

  try {
    const supabase = createAdminClient();
    const path = `pose-${crypto.randomUUID()}.png`;
    const { data, error } = await supabase.storage
      .from(STORAGE_BUCKETS.poseReferences)
      .createSignedUploadUrl(path, { upsert: false });

    if (error || !data) {
      return { error: "Gagal menyiapkan unggahan gambar." };
    }

    return { path: data.path, token: data.token };
  } catch {
    return { error: "Gagal menyiapkan unggahan gambar." };
  }
}

export async function createPoseReferenceAction(
  _prevState: PoseReferenceFormState,
  formData: FormData,
): Promise<PoseReferenceFormState> {
  await requireAdmin();

  const fields = readFields(formData);
  if ("error" in fields) {
    return { status: "error", message: fields.error };
  }

  const supabase = createAdminClient();
  const sortOrder = await getNextSortOrder("pose_references");
  const { error } = await supabase.from("pose_references").insert({
    title: fields.title,
    category: fields.category,
    image_path: fields.imagePath,
    is_active: fields.isActive,
    sort_order: sortOrder,
  });
  if (error) {
    return {
      status: "error",
      message: `Gagal menyimpan referensi: ${error.message}`,
    };
  }

  revalidatePoseReferences();
  return { status: "success", message: "Referensi pose berhasil ditambahkan!" };
}

export async function updatePoseReferenceAction(
  referenceId: number,
  _prevState: PoseReferenceFormState,
  formData: FormData,
): Promise<PoseReferenceFormState> {
  await requireAdmin();

  if (!Number.isInteger(referenceId) || referenceId <= 0) {
    return { status: "error", message: "ID referensi tidak valid." };
  }

  const fields = readFields(formData);
  if ("error" in fields) {
    return { status: "error", message: fields.error };
  }

  const supabase = createAdminClient();
  const { data: existing } = await supabase
    .from("pose_references")
    .select("image_path")
    .eq("id", referenceId)
    .maybeSingle();

  const { error } = await supabase
    .from("pose_references")
    .update({
      title: fields.title,
      category: fields.category,
      image_path: fields.imagePath,
      is_active: fields.isActive,
    })
    .eq("id", referenceId);
  if (error) {
    return {
      status: "error",
      message: `Gagal memperbarui referensi: ${error.message}`,
    };
  }

  const previousImage = existing?.image_path ?? null;
  if (previousImage && previousImage !== fields.imagePath) {
    await supabase.storage
      .from(STORAGE_BUCKETS.poseReferences)
      .remove([previousImage]);
  }

  revalidatePoseReferences();
  return { status: "success", message: "Referensi pose berhasil diperbarui!" };
}

export async function deletePoseReferenceAction(
  formData: FormData,
): Promise<{ success: boolean; message?: string }> {
  await requireAdmin();

  const id = Number(String(formData.get("id") ?? "").trim());
  if (!Number.isInteger(id) || id <= 0) {
    return { success: false, message: "ID referensi tidak valid." };
  }

  const supabase = createAdminClient();
  const { data: existing } = await supabase
    .from("pose_references")
    .select("image_path")
    .eq("id", id)
    .maybeSingle();

  const { error } = await supabase
    .from("pose_references")
    .delete()
    .eq("id", id);
  if (error) {
    return {
      success: false,
      message: `Gagal menghapus referensi: ${error.message}`,
    };
  }

  if (existing?.image_path) {
    await supabase.storage
      .from(STORAGE_BUCKETS.poseReferences)
      .remove([existing.image_path]);
  }

  revalidatePoseReferences();
  return { success: true };
}
