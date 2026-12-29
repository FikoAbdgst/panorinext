import { NextResponse } from "next/server";

import { STORAGE_BUCKETS } from "@/lib/constants";
import { isLiveFeatureConfigured } from "@/lib/live/config";
import { liveError, readJsonBody, readString } from "@/lib/live/http";
import { buildLiveResultInfo } from "@/lib/live/links";
import {
  getLiveResultByToken,
  getLiveRoomByCode,
  isLiveRoomCompleted,
  isLiveRoomExpired,
  markLiveRoomCompleted,
} from "@/lib/live/queries";
import {
  isValidResultToken,
  isValidRoomCode,
  normalizeRoomCode,
  verifyHostToken,
} from "@/lib/live/tokens";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Kunci room live setelah photostrip berhasil diunggah. Dipanggil host tepat
 * setelah upload PNG selesai; setelah ini kode room tidak bisa dipakai lagi.
 */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/live/rooms/[code]/complete">,
) {
  if (!isLiveFeatureConfigured()) {
    return liveError(
      "Fitur live photobooth belum dikonfigurasi.",
      503,
      "not_configured",
    );
  }

  const { code: rawCode } = await params;
  const code = normalizeRoomCode(rawCode);
  if (!isValidRoomCode(code)) {
    return liveError("Room tidak ditemukan.", 404);
  }

  const body = await readJsonBody(request);
  const hostToken = readString(body.hostToken);
  const resultToken = readString(body.resultToken);

  if (!hostToken) {
    return liveError("Hanya host yang bisa menyelesaikan sesi.", 403);
  }
  if (!isValidResultToken(resultToken)) {
    return liveError("Hasil tidak valid.", 400);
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
      return liveError("Hanya host yang bisa menyelesaikan sesi.", 403);
    }

    if (isLiveRoomCompleted(room)) {
      if (room.result_token === resultToken) {
        const existing = await getLiveResultByToken(resultToken);
        if (existing && existing.room_code === code) {
          return NextResponse.json({
            success: true,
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

    const result = await getLiveResultByToken(resultToken);
    if (!result || result.room_code !== code) {
      return liveError("Hasil tidak ditemukan.", 404);
    }

    const supabase = createAdminClient();
    const { data: signed, error: signedError } = await supabase.storage
      .from(STORAGE_BUCKETS.liveResults)
      .createSignedUrl(result.image_path, 60);
    if (signedError || !signed?.signedUrl) {
      return liveError(
        "File photostrip belum terunggah. Coba simpan hasil lagi.",
        409,
      );
    }

    const marked = await markLiveRoomCompleted(code, resultToken);
    if (!marked) {
      const latest = await getLiveRoomByCode(code);
      if (latest?.result_token === resultToken) {
        return NextResponse.json({
          success: true,
          result: buildLiveResultInfo(result.token, result.expires_at),
        });
      }
      return liveError(
        "Kode room ini sudah dipakai untuk satu sesi. Buat room baru untuk sesi berikutnya.",
        410,
        "room_used",
      );
    }

    return NextResponse.json({
      success: true,
      result: buildLiveResultInfo(result.token, result.expires_at),
    });
  } catch (error) {
    console.error("[live] gagal mengunci room:", error);
    return liveError("Gagal menyelesaikan sesi live. Coba lagi.", 500);
  }
}
