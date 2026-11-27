"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { STORAGE_BUCKETS } from "@/lib/constants";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/supabase/auth";
import { isSupabaseAdminConfigured } from "@/lib/supabase/config";
import type { Database } from "@/lib/supabase/database.types";
import type { PrintOrderStatus } from "@/lib/supabase/database.types";

const ORDER_STATUSES: PrintOrderStatus[] = [
  "pending",
  "confirmed",
  "processing",
  "shipped",
  "completed",
  "cancelled",
];

type PrintTab = "orders" | "products" | "zones" | "settings";

const IMAGE_PATH_PATTERN =
  /^(product|qris)-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpe?g|webp)$/i;

function back(tab: PrintTab, message: string, tone: "saved" | "error"): never {
  redirect(
    `/admin/print?tab=${tab}&${tone}=${encodeURIComponent(message)}`,
  );
}

function asString(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function asInt(formData: FormData, key: string): number {
  return Number(asString(formData, key));
}

function asNumber(formData: FormData, key: string): number {
  return Number(asString(formData, key).replace(",", "."));
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

export async function updatePrintOrderAction(formData: FormData): Promise<void> {
  await requireAdmin();

  const id = asInt(formData, "id");
  const status = asString(formData, "status") as PrintOrderStatus;
  const adminNote = asString(formData, "admin_note");
  const trackingNumber = asString(formData, "tracking_number");

  if (!Number.isInteger(id) || id <= 0) {
    back("orders", "Order tidak valid.", "error");
  }
  if (!ORDER_STATUSES.includes(status)) {
    back("orders", "Status pesanan tidak valid.", "error");
  }
  if (adminNote.length > 1000) {
    back("orders", "Catatan admin maksimal 1000 karakter.", "error");
  }
  if (trackingNumber.length > 120) {
    back("orders", "Nomor resi maksimal 120 karakter.", "error");
  }

  const supabase = createAdminClient();
  const { data: existing, error: readError } = await supabase
    .from("print_orders")
    .select("status")
    .eq("id", id)
    .maybeSingle();

  if (readError) {
    back("orders", `Gagal membaca order: ${readError.message}`, "error");
  }
  if (!existing) {
    back("orders", "Order tidak ditemukan.", "error");
  }

  const now = new Date().toISOString();
  const update: Database["public"]["Tables"]["print_orders"]["Update"] = {
    status,
    admin_note: adminNote || null,
    tracking_number: trackingNumber || null,
  };

  if (existing.status !== status) {
    if (status === "confirmed" || status === "processing") {
      update.reviewed_at = now;
    }
    if (status === "shipped") {
      update.shipped_at = now;
    }
    if (status === "completed") {
      update.completed_at = now;
    }
    if (status === "cancelled") {
      update.cancelled_at = now;
    }
  }

  const { error } = await supabase
    .from("print_orders")
    .update(update)
    .eq("id", id);

  if (error) {
    back("orders", `Gagal memperbarui order: ${error.message}`, "error");
  }

  revalidatePath("/admin/print");
  back("orders", "Status pesanan diperbarui.", "saved");
}

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------

type ProductFields = {
  name: string;
  description: string | null;
  imagePath: string | null;
  price: number;
  minQty: number;
  maxQty: number;
  isActive: boolean;
  sortOrder: number;
};

function readProductFields(
  formData: FormData,
): { error: string } | ProductFields {
  const name = asString(formData, "name");
  const description = asString(formData, "description");
  const imagePath = asString(formData, "image_path");
  const price = asInt(formData, "price");
  const minQty = asInt(formData, "min_qty");
  const maxQty = asInt(formData, "max_qty");
  const sortOrder = asInt(formData, "sort_order");
  const isActive = formData.get("is_active") === "on";

  if (!name) return { error: "Nama produk wajib diisi." };
  if (name.length > 120) return { error: "Nama produk maksimal 120 karakter." };
  if (description.length > 300) {
    return { error: "Deskripsi maksimal 300 karakter." };
  }
  if (imagePath && !IMAGE_PATH_PATTERN.test(imagePath)) {
    return { error: "Foto produk tidak valid. Unggah ulang gambarnya." };
  }
  if (!Number.isInteger(price) || price < 0) {
    return { error: "Harga harus bilangan bulat ≥ 0." };
  }
  if (!Number.isInteger(minQty) || minQty < 1 || minQty > 20) {
    return { error: "Jumlah minimum harus 1–20." };
  }
  if (!Number.isInteger(maxQty) || maxQty < 1 || maxQty > 20) {
    return { error: "Jumlah maksimum harus 1–20." };
  }
  if (maxQty < minQty) {
    return { error: "Jumlah maksimum tidak boleh lebih kecil dari minimum." };
  }
  if (!Number.isInteger(sortOrder) || sortOrder < 0) {
    return { error: "Urutan harus bilangan bulat ≥ 0." };
  }

  return {
    name,
    description: description || null,
    imagePath: imagePath || null,
    price,
    minQty,
    maxQty,
    isActive,
    sortOrder,
  };
}

/** Signed upload URL untuk foto contoh produk cetak. */
export async function createPrintProductImageUploadUrlAction(): Promise<
  { path: string; token: string } | { error: string }
> {
  await requireAdmin();

  if (!isSupabaseAdminConfigured()) {
    return { error: "Supabase belum dikonfigurasi." };
  }

  try {
    const supabase = createAdminClient();
    const path = `product-${crypto.randomUUID()}.png`;
    const { data, error } = await supabase.storage
      .from(STORAGE_BUCKETS.productImages)
      .createSignedUploadUrl(path, { upsert: false });

    if (error || !data) {
      return { error: "Gagal menyiapkan unggahan foto." };
    }

    return { path: data.path, token: data.token };
  } catch {
    return { error: "Gagal menyiapkan unggahan foto." };
  }
}

export async function createPrintProductAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const fields = readProductFields(formData);
  if ("error" in fields) back("products", fields.error, "error");

  const supabase = createAdminClient();
  const { error } = await supabase.from("print_products").insert({
    name: fields.name,
    description: fields.description,
    image_path: fields.imagePath,
    price: fields.price,
    min_qty: fields.minQty,
    max_qty: fields.maxQty,
    is_active: fields.isActive,
    sort_order: fields.sortOrder,
  });
  if (error) {
    back("products", `Gagal menambah produk: ${error.message}`, "error");
  }

  revalidatePath("/admin/print");
  back("products", "Produk cetak ditambahkan.", "saved");
}

export async function updatePrintProductAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = asInt(formData, "id");
  if (!Number.isInteger(id) || id <= 0) {
    back("products", "Produk tidak valid.", "error");
  }
  const fields = readProductFields(formData);
  if ("error" in fields) back("products", fields.error, "error");

  const supabase = createAdminClient();
  const { data: existing } = await supabase
    .from("print_products")
    .select("image_path")
    .eq("id", id)
    .maybeSingle();

  const { error } = await supabase
    .from("print_products")
    .update({
      name: fields.name,
      description: fields.description,
      image_path: fields.imagePath,
      price: fields.price,
      min_qty: fields.minQty,
      max_qty: fields.maxQty,
      is_active: fields.isActive,
      sort_order: fields.sortOrder,
    })
    .eq("id", id);
  if (error) {
    back("products", `Gagal memperbarui produk: ${error.message}`, "error");
  }

  const previousImage = existing?.image_path ?? null;
  if (previousImage && previousImage !== fields.imagePath) {
    await supabase.storage
      .from(STORAGE_BUCKETS.productImages)
      .remove([previousImage]);
  }

  revalidatePath("/admin/print");
  back("products", "Produk cetak diperbarui.", "saved");
}

export async function deletePrintProductAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = asInt(formData, "id");
  if (!Number.isInteger(id) || id <= 0) {
    back("products", "Produk tidak valid.", "error");
  }

  const supabase = createAdminClient();
  const { data: existing } = await supabase
    .from("print_products")
    .select("image_path")
    .eq("id", id)
    .maybeSingle();

  const { error } = await supabase
    .from("print_products")
    .delete()
    .eq("id", id);
  if (error) {
    back("products", `Gagal menghapus produk: ${error.message}`, "error");
  }

  if (existing?.image_path) {
    await supabase.storage
      .from(STORAGE_BUCKETS.productImages)
      .remove([existing.image_path]);
  }

  revalidatePath("/admin/print");
  back("products", "Produk cetak dihapus.", "saved");
}

// ---------------------------------------------------------------------------
// Shipping zones
// ---------------------------------------------------------------------------

type ZoneFields = {
  label: string;
  minKm: number;
  maxKm: number;
  price: number;
  isActive: boolean;
  sortOrder: number;
};

function readZoneFields(formData: FormData): { error: string } | ZoneFields {
  const label = asString(formData, "label");
  const minKm = asNumber(formData, "min_km");
  const maxKm = asNumber(formData, "max_km");
  const price = asInt(formData, "price");
  const sortOrder = asInt(formData, "sort_order");
  const isActive = formData.get("is_active") === "on";

  if (!label) return { error: "Label zona wajib diisi." };
  if (label.length > 80) return { error: "Label zona maksimal 80 karakter." };
  if (!Number.isFinite(minKm) || minKm < 0) {
    return { error: "Batas bawah jarak harus ≥ 0." };
  }
  if (!Number.isFinite(maxKm) || maxKm <= minKm) {
    return { error: "Batas atas harus lebih besar dari batas bawah." };
  }
  if (maxKm > 100) return { error: "Batas atas maksimal 100 km." };
  if (!Number.isInteger(price) || price < 0) {
    return { error: "Ongkir harus bilangan bulat ≥ 0." };
  }
  if (!Number.isInteger(sortOrder) || sortOrder < 0) {
    return { error: "Urutan harus bilangan bulat ≥ 0." };
  }

  return { label, minKm, maxKm, price, isActive, sortOrder };
}

async function findOverlappingZone(
  minKm: number,
  maxKm: number,
  excludeId?: number,
): Promise<string | null> {
  const supabase = createAdminClient();
  const { data } = await supabase
    .from("print_shipping_zones")
    .select("id, label, min_km, max_km");

  for (const zone of data ?? []) {
    if (excludeId && zone.id === excludeId) continue;
    const zoneMin = Number(zone.min_km);
    const zoneMax = Number(zone.max_km);
    if (minKm < zoneMax && maxKm > zoneMin) {
      return zone.label;
    }
  }
  return null;
}

export async function createPrintZoneAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const fields = readZoneFields(formData);
  if ("error" in fields) back("zones", fields.error, "error");

  const overlap = await findOverlappingZone(fields.minKm, fields.maxKm);
  if (overlap) {
    back("zones", `Zona tumpang tindih dengan "${overlap}".`, "error");
  }

  const supabase = createAdminClient();
  const { error } = await supabase.from("print_shipping_zones").insert({
    label: fields.label,
    min_km: fields.minKm,
    max_km: fields.maxKm,
    price: fields.price,
    is_active: fields.isActive,
    sort_order: fields.sortOrder,
  });
  if (error) {
    back("zones", `Gagal menambah zona: ${error.message}`, "error");
  }

  revalidatePath("/admin/print");
  back("zones", "Zona ongkir ditambahkan.", "saved");
}

export async function updatePrintZoneAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = asInt(formData, "id");
  if (!Number.isInteger(id) || id <= 0) {
    back("zones", "Zona tidak valid.", "error");
  }
  const fields = readZoneFields(formData);
  if ("error" in fields) back("zones", fields.error, "error");

  const overlap = await findOverlappingZone(fields.minKm, fields.maxKm, id);
  if (overlap) {
    back("zones", `Zona tumpang tindih dengan "${overlap}".`, "error");
  }

  const supabase = createAdminClient();
  const { error } = await supabase
    .from("print_shipping_zones")
    .update({
      label: fields.label,
      min_km: fields.minKm,
      max_km: fields.maxKm,
      price: fields.price,
      is_active: fields.isActive,
      sort_order: fields.sortOrder,
    })
    .eq("id", id);
  if (error) {
    back("zones", `Gagal memperbarui zona: ${error.message}`, "error");
  }

  revalidatePath("/admin/print");
  back("zones", "Zona ongkir diperbarui.", "saved");
}

export async function deletePrintZoneAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = asInt(formData, "id");
  if (!Number.isInteger(id) || id <= 0) {
    back("zones", "Zona tidak valid.", "error");
  }

  const supabase = createAdminClient();
  const { error } = await supabase
    .from("print_shipping_zones")
    .delete()
    .eq("id", id);
  if (error) {
    back("zones", `Gagal menghapus zona: ${error.message}`, "error");
  }

  revalidatePath("/admin/print");
  back("zones", "Zona ongkir dihapus.", "saved");
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export async function updatePrintSettingsAction(formData: FormData): Promise<void> {
  await requireAdmin();

  const studioName = asString(formData, "studio_name");
  const studioAddress = asString(formData, "studio_address");
  const studioLat = asNumber(formData, "studio_lat");
  const studioLng = asNumber(formData, "studio_lng");
  const quoteTtlMinutes = asInt(formData, "quote_ttl_minutes");
  const addressPolicy = asString(formData, "address_policy");
  const adminWhatsapp = asString(formData, "admin_whatsapp");
  const pickupEnabled = formData.get("pickup_enabled") === "on";
  const deliveryEnabled = formData.get("delivery_enabled") === "on";

  if (!studioName) back("settings", "Nama studio wajib diisi.", "error");
  if (!studioAddress) back("settings", "Alamat studio wajib diisi.", "error");
  if (!Number.isFinite(studioLat) || studioLat < -90 || studioLat > 90) {
    back("settings", "Latitude studio tidak valid.", "error");
  }
  if (!Number.isFinite(studioLng) || studioLng < -180 || studioLng > 180) {
    back("settings", "Longitude studio tidak valid.", "error");
  }
  if (
    !Number.isInteger(quoteTtlMinutes) ||
    quoteTtlMinutes < 5 ||
    quoteTtlMinutes > 1440
  ) {
    back("settings", "Masa berlaku quote harus 5–1440 menit.", "error");
  }
  if (!addressPolicy) {
    back("settings", "Kebijakan alamat wajib diisi.", "error");
  }

  const supabase = createAdminClient();
  const { error } = await supabase
    .from("print_settings")
    .update({
      studio_name: studioName,
      studio_address: studioAddress,
      studio_lat: studioLat,
      studio_lng: studioLng,
      pickup_enabled: pickupEnabled,
      delivery_enabled: deliveryEnabled,
      quote_ttl_minutes: quoteTtlMinutes,
      address_policy: addressPolicy,
      admin_whatsapp: adminWhatsapp || null,
    })
    .eq("id", true);

  if (error) {
    back("settings", `Gagal menyimpan pengaturan: ${error.message}`, "error");
  }

  revalidatePath("/admin/print");
  back("settings", "Pengaturan cetak disimpan.", "saved");
}
