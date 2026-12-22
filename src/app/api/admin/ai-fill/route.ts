import { NextResponse } from "next/server";

import { sanitizeAiFillRequest } from "@/lib/admin/ai-fill";
import { generateAiFill } from "@/lib/admin/ai-fill-provider";
import { getAdminOrNull } from "@/lib/supabase/auth";

const MAX_BODY_BYTES = 2_500_000;

/**
 * Isi otomatis nama/kategori/deskripsi form CRUD admin.
 * Hanya bisa dipanggil admin yang sedang login.
 */
export async function POST(request: Request) {
  const admin = await getAdminOrNull();
  if (!admin) {
    return NextResponse.json(
      { error: "Sesi admin berakhir. Silakan masuk lagi." },
      { status: 401 },
    );
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return NextResponse.json(
      { error: "Gambar terlalu besar untuk dianalisis AI." },
      { status: 413 },
    );
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format permintaan tidak valid." },
      { status: 400 },
    );
  }

  const parsed = sanitizeAiFillRequest(raw);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const result = await generateAiFill(parsed.request);
  return NextResponse.json(result, {
    headers: { "Cache-Control": "no-store" },
  });
}
