"use server";

import { revalidatePath } from "next/cache";

import { STORAGE_BUCKETS } from "@/lib/constants";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/auth";
import { isSupabaseAdminConfigured } from "@/lib/supabase/config";
import type { StickerKind } from "@/lib/stickers/types";

export type StickerFormState = {
  status: "idle" | "error" | "success";
  message?: string;
};

const IMAGE_PATH_PATTERN =
  /^sticker-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpe?g|webp)$/i;

type StickerFields = {
  name: string;
  kind: StickerKind;
  glyph: string | null;
  imagePath: string | null;
  category: string | null;
  isActive: boolean;
  sortOrder: number;
};

function asString(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function readFields(formData: FormData): { error: string } | StickerFields {
  const name = asString(formData, "name");
  const kind: StickerKind =
    asString(formData, "kind") === "image" ? "image" : "emoji";
  const glyph = asString(formData, "glyph");
  const imagePath = asString(formData, "image_path");
  const category = asString(formData, "category");
  const sortOrder = Number(asString(formData, "sort_order"));
  const isActive = formData.get("is_active") === "on";

  if (!name) {
    return { error: "Nama sticker wajib diisi." };
  }
  if (name.length > 80) {
    return { error: "Nama sticker maksimal 80 karakter." };
  }
  if (category.length > 40) {
    return { error: "Kategori maksimal 40 karakter." };
  }
  if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 9999) {
    return { error: "Urutan harus bilangan bulat 0–9999." };
  }

  if (kind === "emoji") {
    if (!glyph) {
      return { error: "Isi satu emoji untuk sticker emoji." };
    }
    if (glyph.length > 12) {
      return { error: "Emoji terlalu panjang. Gunakan satu karakter emoji." };
    }
    return {
      name,
      kind,
      glyph,
      imagePath: null,
      category: category || null,
      isActive,
      sortOrder,
    };
  }

  if (!imagePath) {
    return { error: "Unggah gambar sticker terlebih dahulu." };
  }
  if (!IMAGE_PATH_PATTERN.test(imagePath)) {
    return { error: "Gambar sticker tidak valid. Unggah ulang gambarnya." };
  }

  return {
    name,
    kind,
    glyph: null,
    imagePath,
    category: category || null,
    isActive,
    sortOrder,
  };
}

function revalidateStickers() {
  revalidatePath("/admin/stickers");
  revalidatePath("/booth");
}

/** Signed upload URL untuk gambar sticker. */
export async function createStickerImageUploadUrlAction(): Promise<
  { path: string; token: string } | { error: string }
> {
  await requireAdmin();

  if (!isSupabaseAdminConfigured()) {
    return { error: "Supabase belum dikonfigurasi." };
  }

  try {
    const supabase = createAdminClient();
    const path = `sticker-${crypto.randomUUID()}.png`;
    const { data, error } = await supabase.storage
      .from(STORAGE_BUCKETS.stickers)
      .createSignedUploadUrl(path, { upsert: false });

    if (error || !data) {
      return { error: "Gagal menyiapkan unggahan gambar." };
    }

    return { path: data.path, token: data.token };
  } catch {
    return { error: "Gagal menyiapkan unggahan gambar." };
  }
}

export async function createStickerAction(
  _prevState: StickerFormState,
  formData: FormData,
): Promise<StickerFormState> {
  await requireAdmin();

  const fields = readFields(formData);
  if ("error" in fields) {
    return { status: "error", message: fields.error };
  }

  const supabase = createAdminClient();
  const { error } = await supabase.from("stickers").insert({
    name: fields.name,
    kind: fields.kind,
    glyph: fields.glyph,
    image_path: fields.imagePath,
    category: fields.category,
    is_active: fields.isActive,
    sort_order: fields.sortOrder,
  });
  if (error) {
    return { status: "error", message: `Gagal menyimpan sticker: ${error.message}` };
  }

  revalidateStickers();
  return { status: "success", message: "Sticker berhasil ditambahkan!" };
}

export async function updateStickerAction(
  stickerId: number,
  _prevState: StickerFormState,
  formData: FormData,
): Promise<StickerFormState> {
  await requireAdmin();

  if (!Number.isInteger(stickerId) || stickerId <= 0) {
    return { status: "error", message: "ID sticker tidak valid." };
  }

  const fields = readFields(formData);
  if ("error" in fields) {
    return { status: "error", message: fields.error };
  }

  const supabase = createAdminClient();
  const { data: existing } = await supabase
    .from("stickers")
    .select("image_path")
    .eq("id", stickerId)
    .maybeSingle();

  const { error } = await supabase
    .from("stickers")
    .update({
      name: fields.name,
      kind: fields.kind,
      glyph: fields.glyph,
      image_path: fields.imagePath,
      category: fields.category,
      is_active: fields.isActive,
      sort_order: fields.sortOrder,
    })
    .eq("id", stickerId);
  if (error) {
    return {
      status: "error",
      message: `Gagal memperbarui sticker: ${error.message}`,
    };
  }

  const previousImage = existing?.image_path ?? null;
  if (previousImage && previousImage !== fields.imagePath) {
    await supabase.storage
      .from(STORAGE_BUCKETS.stickers)
      .remove([previousImage]);
  }

  revalidateStickers();
  return { status: "success", message: "Sticker berhasil diperbarui!" };
}

export async function deleteStickerAction(
  formData: FormData,
): Promise<{ success: boolean; message?: string }> {
  await requireAdmin();

  const id = Number(String(formData.get("id") ?? "").trim());
  if (!Number.isInteger(id) || id <= 0) {
    return { success: false, message: "ID sticker tidak valid." };
  }

  const supabase = createAdminClient();
  const { data: existing } = await supabase
    .from("stickers")
    .select("image_path")
    .eq("id", id)
    .maybeSingle();

  const { error } = await supabase.from("stickers").delete().eq("id", id);
  if (error) {
    return { success: false, message: `Gagal menghapus sticker: ${error.message}` };
  }

  if (existing?.image_path) {
    await supabase.storage
      .from(STORAGE_BUCKETS.stickers)
      .remove([existing.image_path]);
  }

  revalidateStickers();
  return { success: true };
}
