import { NextResponse } from "next/server";

import { loadPrintConfig } from "@/lib/print/queries";

/** Konfigurasi harga & pengaturan untuk modal Cetak & Kirim. */
export async function GET() {
  const config = await loadPrintConfig();

  // Harga hanya boleh datang dari admin. Kalau database belum siap, jangan
  // tampilkan angka apa pun supaya customer tidak melihat harga karangan.
  if (!config.ready) {
    return NextResponse.json(
      {
        success: false,
        message:
          "Harga cetak belum diatur admin. Hubungi admin lewat WhatsApp untuk info harga.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    { success: true, config },
    { headers: { "Cache-Control": "no-store" } },
  );
}
