import type { PrintProduct, PrintZone } from "./types";
import type { PrintFulfillment } from "@/lib/supabase/database.types";

export type PriceResult =
  | {
      ok: true;
      unitPrice: number;
      subtotal: number;
      shippingCost: number;
      totalAmount: number;
      zone: PrintZone | null;
      distanceKm: number | null;
    }
  | {
      ok: false;
      reason: "out_of_range" | "invalid_quantity";
      message: string;
    };

/**
 * Cari zona ongkir untuk jarak tertentu. Zona diurutkan naik; pada batas
 * (mis. 3,0 km) zona dengan batas bawah lebih tinggi yang menang.
 */
export function findZone(
  zones: PrintZone[],
  distanceKm: number,
): PrintZone | null {
  const sorted = [...zones].sort((a, b) => a.minKm - b.minKm);
  let match: PrintZone | null = null;
  for (const zone of sorted) {
    if (distanceKm >= zone.minKm && distanceKm <= zone.maxKm) {
      match = zone;
    }
  }
  return match;
}

export function computePrintPrice(input: {
  product: PrintProduct;
  quantity: number;
  fulfillment: PrintFulfillment;
  zones: PrintZone[];
  distanceKm: number | null;
}): PriceResult {
  const { product, quantity, fulfillment, zones, distanceKm } = input;

  if (
    !Number.isInteger(quantity) ||
    quantity < product.minQty ||
    quantity > product.maxQty
  ) {
    return {
      ok: false,
      reason: "invalid_quantity",
      message: `Jumlah harus antara ${product.minQty}–${product.maxQty}.`,
    };
  }

  const unitPrice = product.price;
  const subtotal = unitPrice * quantity;

  if (fulfillment === "pickup") {
    return {
      ok: true,
      unitPrice,
      subtotal,
      shippingCost: 0,
      totalAmount: subtotal,
      zone: null,
      distanceKm: null,
    };
  }

  if (distanceKm === null) {
    return {
      ok: false,
      reason: "out_of_range",
      message: "Titik alamat belum ditentukan.",
    };
  }

  const zone = findZone(zones, distanceKm);
  if (!zone) {
    return {
      ok: false,
      reason: "out_of_range",
      message:
        "Alamat berada di luar cakupan antar otomatis. Pilih ambil di studio atau hubungi admin.",
    };
  }

  const shippingCost = zone.price;
  return {
    ok: true,
    unitPrice,
    subtotal,
    shippingCost,
    totalAmount: subtotal + shippingCost,
    zone,
    distanceKm,
  };
}
