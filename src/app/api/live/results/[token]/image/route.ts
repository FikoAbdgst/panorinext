import { NextResponse } from "next/server";

import { STORAGE_BUCKETS } from "@/lib/constants";
import { isSupabaseAdminConfigured } from "@/lib/supabase/config";
import { createAdminClient } from "@/lib/supabase/admin";
import { getLiveResultByToken } from "@/lib/live/queries";
import { isValidResultToken } from "@/lib/live/tokens";

/**
 * Redirect ke signed URL gambar hasil live. Dipakai sebagai `<img src>` di
 * room dan halaman hasil, serta tombol unduh (`?download=1`).
 */
export async function GET(
  request: Request,
  { params }: RouteContext<"/api/live/results/[token]/image">,
) {
  const { token } = await params;
  if (!isValidResultToken(token) || !isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { success: false, message: "Hasil tidak ditemukan." },
      { status: 404 },
    );
  }

  try {
    const result = await getLiveResultByToken(token);
    if (!result) {
      return NextResponse.json(
        { success: false, message: "Hasil tidak ditemukan atau sudah kedaluwarsa." },
        { status: 404 },
      );
    }

    const wantsDownload = new URL(request.url).searchParams.has("download");
    const supabase = createAdminClient();
    const { data, error } = await supabase.storage
      .from(STORAGE_BUCKETS.liveResults)
      .createSignedUrl(
        result.image_path,
        60 * 5,
        wantsDownload ? { download: "panoricam-live.png" } : undefined,
      );

    if (error || !data?.signedUrl) {
      return NextResponse.json(
        { success: false, message: "Gambar hasil tidak tersedia." },
        { status: 404 },
      );
    }

    return NextResponse.redirect(data.signedUrl, {
      status: 302,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("[live] gagal membuka gambar hasil:", error);
    return NextResponse.json(
      { success: false, message: "Gagal membuka gambar hasil." },
      { status: 500 },
    );
  }
}
