import "server-only";

import { STORAGE_BUCKETS } from "@/lib/constants";
import { loadGeneralSettings } from "@/lib/settings/queries";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  isSupabaseAdminConfigured,
  warnSupabaseNotConfigured,
} from "@/lib/supabase/config";
import { publicStorageUrl } from "@/lib/supabase/storage";
import type {
  PrintFulfillment,
  PrintOrderStatus,
  PrintPaymentMethod,
} from "@/lib/supabase/database.types";

import type {
  PrintConfig,
  PrintProduct,
  PrintSettings,
  PrintZone,
} from "./types";

export const DEFAULT_PRINT_SETTINGS: PrintSettings = {
  studioName: "PanoriCam",
  studioAddress:
    "Jl. Caringin No.274, Babakan, Kec. Babakan Ciparay, Kota Bandung, Jawa Barat 40222",
  studioLat: -6.9447,
  studioLng: 107.5793,
  pickupEnabled: true,
  deliveryEnabled: true,
  maxDeliveryKm: 10,
  quoteTtlMinutes: 30,
  addressPolicy:
    "Kesalahan alamat yang menyebabkan pengiriman gagal bukan tanggung jawab PanoriCam. Pastikan nama penerima, nomor rumah, RT/RW, kelurahan, kecamatan, dan kode pos sudah benar.",
  adminWhatsapp: null,
  ewalletNumber: "0895413770137",
  ewalletName: "PanoriCam",
  qrisImageUrl: "/qris.jpg",
};

type SettingsRow = {
  studio_name: string;
  studio_address: string;
  studio_lat: number;
  studio_lng: number;
  pickup_enabled: boolean;
  delivery_enabled: boolean;
  max_delivery_km: number;
  quote_ttl_minutes: number;
  address_policy: string;
  admin_whatsapp: string | null;
};

type ProductRow = {
  id: number;
  name: string;
  description: string | null;
  image_path: string | null;
  price: number;
  min_qty: number;
  max_qty: number;
  is_active: boolean;
  sort_order: number;
};

type ZoneRow = {
  id: number;
  label: string;
  min_km: number;
  max_km: number;
  price: number;
  is_active: boolean;
  sort_order: number;
};

function fallbackConfig(): PrintConfig {
  return {
    ready: false,
    products: [],
    zones: [],
    settings: DEFAULT_PRINT_SETTINGS,
  };
}

/**
 * Baca produk, zona, dan pengaturan dari database. Saat Supabase belum
 * dikonfigurasi, kembalikan daftar kosong (ready=false) supaya tidak ada
 * harga hardcode yang tampil ke customer — harga wajib dari admin.
 */
export async function loadPrintConfig(): Promise<PrintConfig> {
  if (!isSupabaseAdminConfigured()) {
    warnSupabaseNotConfigured();
    return fallbackConfig();
  }

  try {
    const supabase = createAdminClient();
    const [settingsResult, productsResult, zonesResult, general] =
      await Promise.all([
        supabase
          .from("print_settings")
          .select("*")
          .eq("id", true)
          .maybeSingle(),
        supabase
          .from("print_products")
          .select(
            "id, name, description, price, min_qty, max_qty, is_active, sort_order, image_path",
          )
          .eq("is_active", true)
          .order("sort_order", { ascending: true })
          .order("id", { ascending: true }),
        supabase
          .from("print_shipping_zones")
          .select("id, label, min_km, max_km, price, is_active, sort_order")
          .eq("is_active", true)
          .order("sort_order", { ascending: true })
          .order("min_km", { ascending: true }),
        loadGeneralSettings(),
      ]);

    if (settingsResult.error || productsResult.error || zonesResult.error) {
      console.warn(
        "[print] gagal memuat konfigurasi:",
        settingsResult.error?.message ??
          productsResult.error?.message ??
          zonesResult.error?.message,
      );
      return fallbackConfig();
    }

    const settingsRow = settingsResult.data as SettingsRow | null;
    const products = (productsResult.data ?? []) as ProductRow[];
    const zones = (zonesResult.data ?? []) as ZoneRow[];

    // Radius antar tidak diatur terpisah: diambil dari batas atas zona aktif
    // tertinggi supaya satu sumber kebenaran (tab Zona ongkir).
    const maxZoneKm = zones.reduce(
      (max, zone) => Math.max(max, Number(zone.max_km)),
      0,
    );

    return {
      ready: true,
      settings: settingsRow
        ? {
            studioName: settingsRow.studio_name,
            studioAddress: settingsRow.studio_address,
            studioLat: settingsRow.studio_lat,
            studioLng: settingsRow.studio_lng,
            pickupEnabled: settingsRow.pickup_enabled,
            deliveryEnabled: settingsRow.delivery_enabled,
            maxDeliveryKm:
              maxZoneKm > 0
                ? maxZoneKm
                : Number(
                    settingsRow.max_delivery_km ??
                      DEFAULT_PRINT_SETTINGS.maxDeliveryKm,
                  ),
            quoteTtlMinutes: settingsRow.quote_ttl_minutes,
            addressPolicy: settingsRow.address_policy,
            adminWhatsapp: settingsRow.admin_whatsapp,
            // Data pembayaran tinggal di Pengaturan umum (app_settings).
            ewalletNumber:
              general.ewalletNumber || DEFAULT_PRINT_SETTINGS.ewalletNumber,
            ewalletName:
              general.ewalletName || DEFAULT_PRINT_SETTINGS.ewalletName,
            qrisImageUrl: general.qrisImageUrl,
          }
        : DEFAULT_PRINT_SETTINGS,
      products: products.map((row) => ({
        id: row.id,
        name: row.name,
        description: row.description,
        imagePath: row.image_path,
        imageUrl: publicStorageUrl(
          STORAGE_BUCKETS.productImages,
          row.image_path,
        ),
        price: row.price,
        minQty: row.min_qty,
        maxQty: row.max_qty,
        isActive: row.is_active,
        sortOrder: row.sort_order,
      })),
      zones: zones.map((row) => ({
        id: row.id,
        label: row.label,
        minKm: Number(row.min_km),
        maxKm: Number(row.max_km),
        price: row.price,
        isActive: row.is_active,
        sortOrder: row.sort_order,
      })),
    };
  } catch (error) {
    console.warn(
      "[print] gagal memuat konfigurasi:",
      error instanceof Error ? error.message : error,
    );
    return fallbackConfig();
  }
}

// ---------------------------------------------------------------------------
// Admin queries
// ---------------------------------------------------------------------------

export type AdminPrintOrder = {
  id: number;
  orderId: string;
  status: PrintOrderStatus;
  productName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  fulfillment: PrintFulfillment;
  customerName: string;
  whatsappNumber: string;
  address: string | null;
  addressNote: string | null;
  latitude: number | null;
  longitude: number | null;
  distanceKm: number | null;
  zoneLabel: string | null;
  shippingCost: number;
  totalAmount: number;
  paymentMethod: PrintPaymentMethod;
  paymentProofUrl: string | null;
  photoUrl: string | null;
  adminNote: string | null;
  trackingNumber: string | null;
  createdAt: string;
};

export type PrintOrderCounts = Record<PrintOrderStatus | "all", number>;

const ORDER_STATUSES: PrintOrderStatus[] = [
  "pending",
  "confirmed",
  "processing",
  "shipped",
  "completed",
  "cancelled",
];

type OrderRow = {
  id: number;
  order_id: string;
  status: PrintOrderStatus;
  product_name: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
  fulfillment: PrintFulfillment;
  customer_name: string;
  whatsapp_number: string;
  address: string | null;
  address_note: string | null;
  latitude: number | null;
  longitude: number | null;
  distance_km: number | null;
  zone_label: string | null;
  shipping_cost: number;
  total_amount: number;
  payment_method: PrintPaymentMethod;
  payment_proof: string | null;
  photo_path: string;
  admin_note: string | null;
  tracking_number: string | null;
  created_at: string;
};

async function signedUrl(
  bucket: string,
  path: string | null,
): Promise<string | null> {
  if (!path) return null;
  const supabase = createAdminClient();
  const { data } = await supabase.storage
    .from(bucket)
    .createSignedUrl(path, 60 * 60);
  return data?.signedUrl ?? null;
}

export async function listPrintOrders(
  status: PrintOrderStatus | "all",
): Promise<AdminPrintOrder[]> {
  if (!isSupabaseAdminConfigured()) return [];

  const supabase = createAdminClient();
  let query = supabase
    .from("print_orders")
    .select(
      "id, order_id, status, product_name, quantity, unit_price, subtotal, fulfillment, customer_name, whatsapp_number, address, address_note, latitude, longitude, distance_km, zone_label, shipping_cost, total_amount, payment_method, payment_proof, photo_path, admin_note, tracking_number, created_at",
    )
    .order("created_at", { ascending: false });

  if (status !== "all") {
    query = query.eq("status", status);
  }

  const { data, error } = await query;
  if (error || !data) {
    console.warn("[print] gagal memuat order:", error?.message);
    return [];
  }

  const rows = data as OrderRow[];
  return Promise.all(
    rows.map(async (row) => ({
      id: row.id,
      orderId: row.order_id,
      status: row.status,
      productName: row.product_name,
      quantity: row.quantity,
      unitPrice: row.unit_price,
      subtotal: row.subtotal,
      fulfillment: row.fulfillment,
      customerName: row.customer_name,
      whatsappNumber: row.whatsapp_number,
      address: row.address,
      addressNote: row.address_note,
      latitude: row.latitude,
      longitude: row.longitude,
      distanceKm: row.distance_km === null ? null : Number(row.distance_km),
      zoneLabel: row.zone_label,
      shippingCost: row.shipping_cost,
      totalAmount: row.total_amount,
      paymentMethod: row.payment_method,
      paymentProofUrl: await signedUrl(
        STORAGE_BUCKETS.paymentProofs,
        row.payment_proof,
      ),
      photoUrl: await signedUrl(STORAGE_BUCKETS.photoResults, row.photo_path),
      adminNote: row.admin_note,
      trackingNumber: row.tracking_number,
      createdAt: row.created_at,
    })),
  );
}

export async function countPrintOrders(): Promise<PrintOrderCounts> {
  const counts: PrintOrderCounts = {
    all: 0,
    pending: 0,
    confirmed: 0,
    processing: 0,
    shipped: 0,
    completed: 0,
    cancelled: 0,
  };
  if (!isSupabaseAdminConfigured()) return counts;

  const supabase = createAdminClient();
  const results = await Promise.all(
    ORDER_STATUSES.map((status) =>
      supabase
        .from("print_orders")
        .select("id", { count: "exact", head: true })
        .eq("status", status),
    ),
  );

  ORDER_STATUSES.forEach((status, index) => {
    const count = results[index].count ?? 0;
    counts[status] = count;
    counts.all += count;
  });
  return counts;
}

/** Semua produk, termasuk yang nonaktif — untuk panel admin. */
export async function listAllPrintProducts(): Promise<PrintProduct[]> {
  if (!isSupabaseAdminConfigured()) return [];

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("print_products")
    .select("id, name, description, price, min_qty, max_qty, is_active, sort_order, image_path")
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });

  if (error || !data) {
    console.warn("[print] gagal memuat produk:", error?.message);
    return [];
  }

  return (data as ProductRow[]).map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    imagePath: row.image_path,
    imageUrl: publicStorageUrl(STORAGE_BUCKETS.productImages, row.image_path),
    price: row.price,
    minQty: row.min_qty,
    maxQty: row.max_qty,
    isActive: row.is_active,
    sortOrder: row.sort_order,
  }));
}

/** Semua zona, termasuk yang nonaktif — untuk panel admin. */
export async function listAllPrintZones(): Promise<PrintZone[]> {
  if (!isSupabaseAdminConfigured()) return [];

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("print_shipping_zones")
    .select("id, label, min_km, max_km, price, is_active, sort_order")
    .order("sort_order", { ascending: true })
    .order("min_km", { ascending: true });

  if (error || !data) {
    console.warn("[print] gagal memuat zona:", error?.message);
    return [];
  }

  return (data as ZoneRow[]).map((row) => ({
    id: row.id,
    label: row.label,
    minKm: Number(row.min_km),
    maxKm: Number(row.max_km),
    price: row.price,
    isActive: row.is_active,
    sortOrder: row.sort_order,
  }));
}

