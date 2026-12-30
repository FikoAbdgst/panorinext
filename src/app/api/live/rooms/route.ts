import { NextResponse } from "next/server";

import { LIVE_ROOM_TTL_HOURS, isLiveFeatureConfigured } from "@/lib/live/config";
import { liveError, readJsonBody, readPositiveInt } from "@/lib/live/http";
import {
  cleanupExpiredLiveData,
  createLiveRoomRow,
  listLiveFrames,
} from "@/lib/live/queries";
import {
  generateHostToken,
  generateRoomCode,
  hashHostToken,
} from "@/lib/live/tokens";

/**
 * Buat room live baru. Mengembalikan kode room + host token (sekali saja).
 * Frame default dipilih dari frame photostrip pertama bila tidak ditentukan.
 */
export async function POST(request: Request) {
  if (!isLiveFeatureConfigured()) {
    return liveError(
      "Fitur live photobooth belum dikonfigurasi. Isi kredensial Supabase dan LiveKit di environment server.",
      503,
      "not_configured",
    );
  }

  try {
    const body = await readJsonBody(request);
    await cleanupExpiredLiveData();

    const frames = await listLiveFrames();
    const requestedFrameId = readPositiveInt(body.frameId);
    const selectedFrame =
      frames.find((frame) => frame.id === requestedFrameId) ?? frames[0] ?? null;

    const hostToken = generateHostToken();
    const hostTokenHash = hashHostToken(hostToken);
    const expiresAt = new Date(
      Date.now() + LIVE_ROOM_TTL_HOURS * 60 * 60 * 1000,
    ).toISOString();

    let code = "";
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const candidate = generateRoomCode();
      const room = await createLiveRoomRow({
        code: candidate,
        hostTokenHash,
        frameId: selectedFrame?.id ?? null,
        expiresAt,
      });
      if (room) {
        code = room.code;
        break;
      }
    }

    if (!code) {
      return liveError("Gagal membuat kode room unik. Coba lagi.", 500);
    }

    return NextResponse.json({
      success: true,
      code,
      hostToken,
      sharePath: `/live/${code}`,
      expiresAt,
    });
  } catch (error) {
    console.error("[live] gagal membuat room:", error);
    return liveError("Gagal membuat room live. Coba lagi.", 500);
  }
}
