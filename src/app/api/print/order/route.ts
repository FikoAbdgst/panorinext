import { NextResponse } from "next/server";

import { STORAGE_BUCKETS } from "@/lib/constants";
import { isValidWhatsapp, normalizeWhatsapp, validateAddress } from "@/lib/print/address";
import { estimateRoadDistanceKm } from "@/lib/print/distance";
import { computePrintPrice } from "@/lib/print/pricing";
import { loadPrintConfig } from "@/lib/print/queries";
import { verifyPrintQuote } from "@/lib/print/quote";
import type {
  PrintFulfillment,
  PrintPaymentMethod,
} from "@/lib/supabase/database.types";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  isSupabaseAdminConfigured,
  warnSupabaseNotConfigured,
} from "@/lib/supabase/config";

const PAYMENT_METHODS = new Set<PrintPaymentMethod>(["bank_transfer", "qris"]);

const PROOF_EXTENSION: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
};

const MAX_PROOF_BYTES = 2048 * 1024;
const PHOTO_PATH_PATTERN =
  /^print-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.png$/i;

function fail(message: string, status: number) {
  return NextResponse.json({ success: false, message }, { status });
}

function asString(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value.trim() : "";
}

export async function POST(request: Request) {
  if (!isSupabaseAdminConfigured()) {
    warnSupabaseNotConfigured();
    return fail("Layanan cetak belum dikonfigurasi. Hubungi admin.", 503);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("Data pesanan tidak valid.", 400);
  }

  const quoteToken = asString(form.get("quote_token"));
  if (!quoteToken) {
    return fail("Sesi harga tidak ditemukan. Muat ulang lalu coba lagi.", 422);
  }
  const quote = verifyPrintQuote(quoteToken);
  if (!quote) {
    return fail(
      "Harga sudah kedaluwarsa. Kembali ke langkah produk lalu hitung ulang.",
      409,
    );
  }

  const customerName = asString(form.get("customer_name"));
  const whatsappNumber = asString(form.get("whatsapp_number"));
  const address = asString(form.get("address"));
  const addressNote = asString(form.get("address_note"));
  const addressConfirmed = asString(form.get("address_confirmed")) === "true";
  const paymentMethod = asString(form.get("payment_method"));
  const photoPath = asString(form.get("photo_path"));
  const proof = form.get("payment_proof");

  if (!Number.isInteger(quote.pid) || quote.pid <= 0) {
    return fail("Produk pada sesi harga tidak valid.", 422);
  }
  if (quote.ful !== "pickup" && quote.ful !== "delivery") {
    return fail("Metode pengambilan tidak valid.", 422);
  }
  if (quote.qty < 1 || quote.qty > 20) {
    return fail("Jumlah cetak tidak valid.", 422);
  }

  if (customerName.length < 2 || customerName.length > 255) {
    return fail("Nama penerima wajib diisi (2–255 karakter).", 422);
  }
  if (!isValidWhatsapp(whatsappNumber)) {
    return fail("Nomor WhatsApp belum valid.", 422);
  }
  if (!PAYMENT_METHODS.has(paymentMethod as PrintPaymentMethod)) {
    return fail("Metode pembayaran tidak valid.", 422);
  }
  if (!PHOTO_PATH_PATTERN.test(photoPath)) {
    return fail("File foto tidak valid. Ulangi proses cetak.", 422);
  }
  if (!(proof instanceof File) || proof.size === 0) {
    return fail("Bukti pembayaran wajib diunggah.", 422);
  }
  const extension = PROOF_EXTENSION[proof.type];
  if (!extension) {
    return fail("Bukti pembayaran harus berupa JPG atau PNG.", 422);
  }
  if (proof.size > MAX_PROOF_BYTES) {
    return fail("Bukti pembayaran maksimal 2 MB.", 422);
  }

  const config = await loadPrintConfig();
  if (!config.ready) {
    return fail("Layanan cetak belum dikonfigurasi. Hubungi admin.", 503);
  }

  const product = config.products.find((item) => item.id === quote.pid);
  if (!product) {
    return fail("Produk tidak ditemukan atau sedang nonaktif.", 422);
  }

  const fulfillment = quote.ful as PrintFulfillment;
  if (fulfillment === "pickup" && !config.settings.pickupEnabled) {
    return fail("Ambil di studio sedang tidak tersedia.", 422);
  }
  if (fulfillment === "delivery") {
    if (!config.settings.deliveryEnabled) {
      return fail("Antar ke alamat sedang tidak tersedia.", 422);
    }

    const validation = validateAddress({
      name: customerName,
      whatsapp: whatsappNumber,
      address,
      addressNote,
      latitude: quote.lat,
      longitude: quote.lng,
    });
    if (!validation.ok) {
      return fail(validation.errors[0]?.message ?? "Alamat belum lengkap.", 422);
    }
    if (!addressConfirmed) {
      return fail("Centang konfirmasi alamat sebelum mengirim pesanan.", 422);
    }

    const distanceKm = estimateRoadDistanceKm(
      config.settings.studioLat,
      config.settings.studioLng,
      quote.lat as number,
      quote.lng as number,
    );
    if (distanceKm > config.settings.maxDeliveryKm) {
      return fail(
        `Alamat di luar cakupan antar (maksimal ${config.settings.maxDeliveryKm} km).`,
        422,
      );
    }
  }

  const price = computePrintPrice({
    product,
    quantity: quote.qty,
    fulfillment,
    zones: config.zones,
    distanceKm: quote.dkm,
  });
  if (!price.ok) {
    return fail(price.message, 422);
  }

  // Harga berubah setelah quote dibuat (admin mengedit tarif) → minta ulang.
  if (
    price.unitPrice !== quote.unit ||
    price.subtotal !== quote.sub ||
    price.shippingCost !== quote.ship ||
    price.totalAmount !== quote.total
  ) {
    return fail(
      "Harga sudah berubah. Kembali ke langkah produk lalu hitung ulang.",
      409,
    );
  }

  try {
    const supabase = createAdminClient();

    const { data: storedPhoto, error: photoError } = await supabase.storage
      .from(STORAGE_BUCKETS.photoResults)
      .list("", { search: photoPath, limit: 1 });
    if (
      photoError ||
      !storedPhoto?.some((item) => item.name === photoPath)
    ) {
      return fail("Foto strip belum terunggah. Ulangi proses cetak.", 422);
    }

    const proofPath = `${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await supabase.storage
      .from(STORAGE_BUCKETS.paymentProofs)
      .upload(proofPath, proof, { contentType: proof.type, upsert: false });
    if (uploadError) {
      return fail(`Gagal mengunggah bukti pembayaran: ${uploadError.message}`, 500);
    }

    const isDelivery = fulfillment === "delivery";
    const { data: order, error: insertError } = await supabase
      .from("print_orders")
      .insert({
        product_id: product.id,
        product_name: product.name,
        quantity: quote.qty,
        unit_price: price.unitPrice,
        subtotal: price.subtotal,
        fulfillment,
        customer_name: customerName,
        whatsapp_number: normalizeWhatsapp(whatsappNumber),
        address: isDelivery ? address : null,
        address_note: isDelivery && addressNote ? addressNote : null,
        latitude: isDelivery ? quote.lat : null,
        longitude: isDelivery ? quote.lng : null,
        distance_km: price.distanceKm,
        zone_id: price.zone?.id ?? null,
        zone_label: price.zone?.label ?? null,
        shipping_cost: price.shippingCost,
        total_amount: price.totalAmount,
        photo_path: photoPath,
        payment_method: paymentMethod as PrintPaymentMethod,
        payment_proof: proofPath,
        address_confirmed_at: isDelivery ? new Date().toISOString() : null,
      })
      .select("order_id, total_amount, status")
      .single();

    if (insertError || !order) {
      await supabase.storage
        .from(STORAGE_BUCKETS.paymentProofs)
        .remove([proofPath]);
      return fail(
        `Gagal menyimpan pesanan: ${insertError?.message ?? "unknown error"}`,
        500,
      );
    }

    return NextResponse.json({
      success: true,
      message:
        "Pesanan diterima. Kirim bukti pembayaran sudah tersimpan; admin akan memverifikasi.",
      order: {
        orderId: order.order_id,
        totalAmount: order.total_amount,
        status: order.status,
        paymentMethod,
      },
    });
  } catch (error) {
    return fail(
      `Terjadi kesalahan: ${error instanceof Error ? error.message : "unknown error"}`,
      500,
    );
  }
}
