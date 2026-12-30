import { NextResponse } from "next/server";

import { isLiveFeatureConfigured } from "@/lib/live/config";
import {
  liveError,
  readJsonBody,
  readPositiveInt,
  readString,
} from "@/lib/live/http";
import {
  getLiveFrameById,
  getLiveRoomByCode,
  isLiveRoomCompleted,
  isLiveRoomExpired,
  updateLiveRoomFrame,
} from "@/lib/live/queries";
import {
  isValidRoomCode,
  normalizeRoomCode,
  verifyHostToken,
} from "@/lib/live/tokens";

/** Status ringkas room untuk pengecekan tamu saat host terputus. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/live/rooms/[code]">,
) {
  const { code: rawCode } = await params;
  const code = normalizeRoomCode(rawCode);
  if (!isValidRoomCode(code)) {
    return NextResponse.json(
      { success: false, status: "not_found" },
      { status: 404 },
    );
  }

  try {
    const room = await getLiveRoomByCode(code);
    if (!room) {
      return NextResponse.json(
        { success: false, status: "not_found" },
        { status: 404 },
      );
    }
    if (isLiveRoomCompleted(room)) {
      return NextResponse.json({
        success: true,
        status: room.result_token ? "completed" : "closed",
      });
    }
    if (isLiveRoomExpired(room.expires_at)) {
      return NextResponse.json({ success: true, status: "expired" });
    }
    return NextResponse.json({ success: true, status: "open" });
  } catch (error) {
    console.error("[live] gagal memuat status room:", error);
    return liveError("Gagal memuat status room.", 500);
  }
}

/** Host mengganti frame live (hanya sebelum sesi/pengambilan pertama). */
export async function PATCH(
  request: Request,
  { params }: RouteContext<"/api/live/rooms/[code]">,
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

  if (!hostToken) {
    return liveError("Hanya host yang bisa mengganti frame.", 403);
  }
  if (!frameId) {
    return liveError("Frame tidak valid.", 400);
  }

  try {
    const room = await getLiveRoomByCode(code);
    if (!room) {
      return liveError("Room tidak ditemukan.", 404);
    }
    if (isLiveRoomCompleted(room)) {
      return liveError(
        "Kode room ini sudah dipakai untuk satu sesi. Buat room baru untuk sesi berikutnya.",
        410,
        "room_used",
      );
    }
    if (isLiveRoomExpired(room.expires_at)) {
      return liveError("Room sudah kedaluwarsa.", 410);
    }
    if (!verifyHostToken(hostToken, room.host_token_hash)) {
      return liveError("Hanya host yang bisa mengganti frame.", 403);
    }
    const frame = await getLiveFrameById(frameId);
    if (!frame) {
      return liveError(
        "Frame tidak tersedia untuk live. Pilih frame photostrip yang punya slot foto.",
        422,
      );
    }
    await updateLiveRoomFrame(code, frame.id);
    return NextResponse.json({ success: true, frameId: frame.id });
  } catch (error) {
    console.error("[live] gagal mengganti frame:", error);
    return liveError("Gagal menyimpan pilihan frame. Coba lagi.", 500);
  }
}
