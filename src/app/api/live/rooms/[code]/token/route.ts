import { NextResponse } from "next/server";

import { isLiveFeatureConfigured } from "@/lib/live/config";
import { liveError, readJsonBody, readString } from "@/lib/live/http";
import { createLiveParticipantToken } from "@/lib/live/livekit";
import {
  claimLiveRoomGuest,
  getLiveRoomByCode,
  isLiveRoomCompleted,
  isLiveRoomExpired,
} from "@/lib/live/queries";
import {
  generateGuestToken,
  hashGuestToken,
  normalizeRoomCode,
  isValidRoomCode,
  verifyGuestToken,
  verifyHostToken,
} from "@/lib/live/tokens";
import type { LiveRole } from "@/lib/live/types";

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
  const guestToken = readString(body.guestToken);

  try {
    const room = await getLiveRoomByCode(code);
    if (!room) {
      return liveError("Room tidak ditemukan.", 404);
    }
    if (isLiveRoomCompleted(room)) {
      if (!room.result_token) {
        return liveError(
          "Room ini sudah ditutup oleh host. Minta host membuat room baru.",
          410,
          "room_closed",
        );
      }
      return liveError(
        "Kode room ini sudah dipakai untuk satu sesi. Minta host membuat room baru.",
        410,
        "room_used",
      );
    }
    if (isLiveRoomExpired(room.expires_at)) {
      return liveError("Room sudah kedaluwarsa. Minta host membuat room baru.", 410);
    }

    const isHost = Boolean(
      hostToken && verifyHostToken(hostToken, room.host_token_hash),
    );
    const role: LiveRole = isHost ? "host" : "guest";
    let issuedGuestToken: string | undefined;

    if (role === "guest" && room.guest_token_hash) {
      // Kursi tamu sudah diklaim: hanya perangkat tamu pertama (yang memegang
      // guest token) yang boleh reconnect.
      if (
        !guestToken ||
        !verifyGuestToken(guestToken, room.guest_token_hash)
      ) {
        return liveError(
          "Room ini sudah dimasuki tamu lain. Minta host membuat room baru untuk tamu yang berbeda.",
          409,
          "guest_taken",
        );
      }
    }

    const tokenData = await createLiveParticipantToken({ code, role });

    if (role === "guest" && !room.guest_token_hash) {
      // Klaim kursi tamu setelah token siap, secara atomik supaya dua tamu
      // yang membuka link bersamaan tidak bisa sama-sama masuk.
      const newGuestToken = generateGuestToken();
      const claimed = await claimLiveRoomGuest(
        code,
        hashGuestToken(newGuestToken),
      );
      if (claimed === false) {
        const latest = await getLiveRoomByCode(code);
        if (latest && isLiveRoomCompleted(latest)) {
          return liveError(
            "Kode room ini sudah dipakai untuk satu sesi. Minta host membuat room baru.",
            410,
            "room_used",
          );
        }
        return liveError(
          "Room ini sudah dimasuki tamu lain. Minta host membuat room baru untuk tamu yang berbeda.",
          409,
          "guest_taken",
        );
      }
      if (claimed === true) {
        issuedGuestToken = newGuestToken;
      }
    }

    return NextResponse.json({
      success: true,
      token: tokenData.token,
      serverUrl: tokenData.serverUrl,
      role,
      identity: tokenData.identity,
      name: tokenData.name,
      ...(issuedGuestToken ? { guestToken: issuedGuestToken } : {}),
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
