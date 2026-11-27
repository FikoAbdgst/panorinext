import { NextResponse } from "next/server";

import {
  estimateRoadDistanceKm,
  isFiniteCoordinate,
  isValidLatitude,
  isValidLongitude,
} from "@/lib/print/distance";
import { computePrintPrice } from "@/lib/print/pricing";
import { loadPrintConfig } from "@/lib/print/queries";
import { createPrintQuote } from "@/lib/print/quote";
import type { PrintFulfillment } from "@/lib/supabase/database.types";

function fail(message: string, status: number) {
  return NextResponse.json({ success: false, message }, { status });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("Data tidak valid.", 400);
  }

  const input = body as Record<string, unknown>;
  const productId = Number(input.productId);
  const quantity = Number(input.quantity);
  const fulfillment = input.fulfillment;

  if (!Number.isInteger(productId) || productId <= 0) {
    return fail("Produk cetak tidak valid.", 422);
  }
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
    return fail("Jumlah cetak tidak valid.", 422);
  }
  if (fulfillment !== "pickup" && fulfillment !== "delivery") {
    return fail("Metode pengambilan tidak valid.", 422);
  }

  const config = await loadPrintConfig();
  if (!config.ready) {
    return fail(
      "Layanan cetak belum dikonfigurasi. Hubungi admin melalui WhatsApp.",
      503,
    );
  }

  const product = config.products.find((item) => item.id === productId);
  if (!product) {
    return fail("Produk tidak ditemukan atau sedang nonaktif.", 422);
  }

  if (fulfillment === "pickup" && !config.settings.pickupEnabled) {
    return fail("Ambil di studio sedang tidak tersedia.", 422);
  }
  if (fulfillment === "delivery" && !config.settings.deliveryEnabled) {
    return fail("Antar ke alamat sedang tidak tersedia.", 422);
  }

  let latitude: number | null = null;
  let longitude: number | null = null;
  let distanceKm: number | null = null;

  if (fulfillment === "delivery") {
    const rawLat = Number(input.latitude);
    const rawLng = Number(input.longitude);
    if (
      !isFiniteCoordinate(rawLat) ||
      !isFiniteCoordinate(rawLng) ||
      !isValidLatitude(rawLat) ||
      !isValidLongitude(rawLng)
    ) {
      return fail("Tandai titik alamat di peta terlebih dahulu.", 422);
    }

    latitude = rawLat;
    longitude = rawLng;
    distanceKm = estimateRoadDistanceKm(
      config.settings.studioLat,
      config.settings.studioLng,
      latitude,
      longitude,
    );

    if (distanceKm > config.settings.maxDeliveryKm) {
      return NextResponse.json(
        {
          success: false,
          code: "out_of_range",
          message: `Alamat berada di luar cakupan antar (maksimal ${config.settings.maxDeliveryKm} km). Pilih ambil di studio atau hubungi admin.`,
          distanceKm,
        },
        { status: 422 },
      );
    }
  }

  const price = computePrintPrice({
    product,
    quantity,
    fulfillment: fulfillment as PrintFulfillment,
    zones: config.zones,
    distanceKm,
  });

  if (!price.ok) {
    return NextResponse.json(
      {
        success: false,
        code: price.reason,
        message: price.message,
        distanceKm,
      },
      { status: 422 },
    );
  }

  const { token, expiresAt } = createPrintQuote(
    {
      pid: product.id,
      qty: quantity,
      ful: fulfillment as PrintFulfillment,
      lat: latitude,
      lng: longitude,
      dkm: price.distanceKm,
      zid: price.zone?.id ?? null,
      ship: price.shippingCost,
      unit: price.unitPrice,
      sub: price.subtotal,
      total: price.totalAmount,
    },
    config.settings.quoteTtlMinutes,
  );

  return NextResponse.json(
    {
      success: true,
      quote: {
        token,
        expiresAt,
        productId: product.id,
        productName: product.name,
        quantity,
        unitPrice: price.unitPrice,
        subtotal: price.subtotal,
        fulfillment,
        distanceKm: price.distanceKm,
        zoneId: price.zone?.id ?? null,
        zoneLabel: price.zone?.label ?? null,
        shippingCost: price.shippingCost,
        totalAmount: price.totalAmount,
      },
      settings: {
        maxDeliveryKm: config.settings.maxDeliveryKm,
        quoteTtlMinutes: config.settings.quoteTtlMinutes,
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
