import { NextResponse } from "next/server";

import { STORAGE_BUCKETS } from "@/lib/constants";
import { LIVE_RESULT_TTL_DAYS, isLiveFeatureConfigured } from "@/lib/live/config";
import {
  liveError,
  readJsonBody,
  readPositiveInt,
  readString,
} from "@/lib/live/http";
import { buildLiveResultInfo } from "@/lib/live/links";
import {
  cleanupExpiredLiveData,
  createLiveResultRow,
  getLiveFrameById,
  getLiveResultByToken,
  getLiveRoomByCode,
  isLiveRoomCompleted,
  isLiveRoomExpired,
} from "@/lib/live/queries";
import {
  generateResultToken,
  isValidRoomCode,
  normalizeRoomCode,
  verifyHostToken,
} from "@/lib/live/tokens";
import { createAdminClient } from "@/lib/supabase/admin";

const MAX_RESULT_DIMENSION = 10000;

/**
 * Siapkan hasil live: buat token acak, signed upload URL untuk PNG, dan baris
 * `live_results` (berlaku 7 hari). Host lalu mengunggah PNG langsung ke
 * Supabase Storage memakai signed upload URL tersebut.
 */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/live/rooms/[code]/result">,
) {
  if (!isLiveFeatureConfigured()) {
    return liveError("Fitur live photobooth belum dikonfigurasi.", 503, "not_configured");
  }

  const { code: rawCode } = await params;
  const code = normalizeRoomCode(rawCode);
  if (!isValidRoomCode(code)) {
    return liveError("Room tidak ditemukan.", 404);
  }

  const body = await readJsonBody(request);
  const hostToken = readString(body.hostToken);
  const frameId = readPositiveInt(body.frameId);
  const width = readPositiveInt(body.width);
  const height = readPositiveInt(body.height);

  if (!hostToken) {
    return liveError("Hanya host yang bisa menyimpan hasil.", 403);
  }
  if (!frameId) {
    return liveError("Frame tidak valid.", 400);
  }
  if (
    !width ||
    !height ||
    width > MAX_RESULT_DIMENSION ||
    height > MAX_RESULT_DIMENSION
  ) {
    return liveError("Ukuran hasil tidak valid.", 400);
  }

  try {
    const room = await getLiveRoomByCode(code);
    if (!room) {
      return liveError("Room tidak ditemukan.", 404);
    }
    if (isLiveRoomExpired(room.expires_at)) {
      return liveError("Room sudah kedaluwarsa.", 410);
    }
    if (!verifyHostToken(hostToken, room.host_token_hash)) {
      return liveError("Hanya host yang bisa menyimpan hasil.", 403);
    }
    if (isLiveRoomCompleted(room)) {
      // Idempoten: kalau penyimpanan sebelumnya sudah selesai tetapi respons
      // hilang, kembalikan hasil yang sama tanpa membuat baris baru.
      if (room.result_token) {
        const existing = await getLiveResultByToken(room.result_token);
        if (existing && existing.room_code === code) {
          return NextResponse.json({
            success: true,
            alreadyCompleted: true,
            result: buildLiveResultInfo(existing.token, existing.expires_at),
          });
        }
      }
      return liveError(
        "Kode room ini sudah dipakai untuk satu sesi. Buat room baru untuk sesi berikutnya.",
        410,
        "room_used",
      );
    }

    const frame = await getLiveFrameById(frameId);
    if (!frame) {
      return liveError("Frame live tidak ditemukan.", 422);
    }

    await cleanupExpiredLiveData();

    const supabase = createAdminClient();
    const resultToken = generateResultToken();
    const imagePath = `results/${resultToken}.png`;
    const expiresAt = new Date(
      Date.now() + LIVE_RESULT_TTL_DAYS * 24 * 60 * 60 * 1000,
    ).toISOString();

    const { data: upload, error: uploadError } = await supabase.storage
      .from(STORAGE_BUCKETS.liveResults)
      .createSignedUploadUrl(imagePath, { upsert: false });
    if (uploadError || !upload) {
      return liveError("Gagal menyiapkan unggahan hasil.", 500);
    }

    await createLiveResultRow({
      token: resultToken,
      roomCode: code,
      frameId: frame.id,
      frameName: frame.name,
      imagePath,
      width,
      height,
      expiresAt,
    });

    return NextResponse.json({
      success: true,
      result: buildLiveResultInfo(resultToken, expiresAt),
      upload: {
        path: upload.path,
        token: upload.token,
      },
    });
  } catch (error) {
    console.error("[live] gagal menyimpan hasil:", error);
    return liveError("Gagal menyimpan hasil live. Coba lagi.", 500);
  }
}
