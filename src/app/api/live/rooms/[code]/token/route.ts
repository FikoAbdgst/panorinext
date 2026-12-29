import { NextResponse } from "next/server";

import { isLiveFeatureConfigured } from "@/lib/live/config";
import { liveError, readJsonBody, readString } from "@/lib/live/http";
import { createLiveParticipantToken } from "@/lib/live/livekit";
import {
  getLiveRoomByCode,
  isLiveRoomCompleted,
  isLiveRoomExpired,
} from "@/lib/live/queries";
import {
  normalizeRoomCode,
  isValidRoomCode,
  verifyHostToken,
} from "@/lib/live/tokens";

/**
 * Terbitkan token LiveKit untuk host/tamu. Host dikenali dari host token;
 * tanpa token valid, peserta masuk sebagai tamu.
 */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/live/rooms/[code]/token">,
) {
  if (!isLiveFeatureConfigured()) {
    return liveError(
      "Fitur live photobooth belum dikonfigurasi. Isi kredensial Supabase dan LiveKit di environment server.",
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

  try {
    const room = await getLiveRoomByCode(code);
    if (!room) {
      return liveError("Room tidak ditemukan.", 404);
    }
    if (isLiveRoomCompleted(room)) {
      return liveError(
        "Kode room ini sudah dipakai untuk satu sesi. Minta host membuat room baru.",
        410,
        "room_used",
      );
    }
    if (isLiveRoomExpired(room.expires_at)) {
      return liveError("Room sudah kedaluwarsa. Minta host membuat room baru.", 410);
    }

    const role =
      hostToken && verifyHostToken(hostToken, room.host_token_hash)
        ? "host"
        : "guest";

    const tokenData = await createLiveParticipantToken({ code, role });
    return NextResponse.json({
      success: true,
      token: tokenData.token,
      serverUrl: tokenData.serverUrl,
      role,
      identity: tokenData.identity,
      name: tokenData.name,
      room: {
        code: room.code,
        frameId: room.frame_id,
        expiresAt: room.expires_at,
      },
    });
  } catch (error) {
    console.error("[live] gagal menerbitkan token:", error);
    const message = error instanceof Error ? error.message : String(error ?? "");
    if (/invalid token|unauthor|forbidden|\b401\b|\b403\b|api key|secret/i.test(message)) {
      return liveError(
        "Kredensial server LiveKit tidak valid. Periksa LIVEKIT_API_KEY dan LIVEKIT_API_SECRET di .env.local, lalu restart server.",
        503,
        "livekit_auth_failed",
      );
    }
    return liveError(
      "Gagal menyiapkan koneksi video. Periksa koneksi lalu coba lagi.",
      502,
    );
  }
}
