import { NextResponse } from "next/server";

import { isLiveFeatureConfigured } from "@/lib/live/config";
import { liveError, readJsonBody, readString } from "@/lib/live/http";
import { deleteLiveKitRoom } from "@/lib/live/livekit";
import {
  closeLiveRoom,
  getLiveRoomByCode,
  isLiveRoomExpired,
} from "@/lib/live/queries";
import {
  isValidRoomCode,
  normalizeRoomCode,
  verifyHostToken,
} from "@/lib/live/tokens";

/**
 * Host menutup room secara permanen (mis. keluar dari room). Room ditandai
 * selesai tanpa hasil, lalu room LiveKit dihapus agar tamu langsung keluar.
 * Aman dipanggil berulang, termasuk lewat `navigator.sendBeacon` saat tab
 * host ditutup.
 */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/live/rooms/[code]/close">,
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
  if (!hostToken) {
    return liveError("Hanya host yang bisa menutup room.", 403);
  }

  try {
    const room = await getLiveRoomByCode(code);
    if (!room) {
      return liveError("Room tidak ditemukan.", 404);
    }
    if (!verifyHostToken(hostToken, room.host_token_hash)) {
      return liveError("Hanya host yang bisa menutup room.", 403);
    }

    // Room kedaluwarsa tidak perlu ditandai selesai supaya tetap terhapus
    // oleh cleanup; cukup putuskan panggilan yang mungkin masih tersisa.
    if (!room.completed_at && !isLiveRoomExpired(room.expires_at)) {
      await closeLiveRoom(code);
    }
    await deleteLiveKitRoom(code);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[live] gagal menutup room:", error);
    return liveError("Gagal menutup room live. Coba lagi.", 500);
  }
}
