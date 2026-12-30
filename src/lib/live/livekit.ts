import "server-only";

import { AccessToken, RoomServiceClient } from "livekit-server-sdk";

import { getLiveKitConfig } from "./config";
import type { LiveRole } from "./types";

export function liveKitRoomName(code: string): string {
  return `panoricam-live-${code}`;
}

export function liveKitIdentity(code: string, role: LiveRole): string {
  return `${role}-${code}`;
}

/**
 * Pastikan room LiveKit ada dengan batas maksimal 2 peserta (host + tamu).
 * Room otomatis dibuat LiveKit saat peserta pertama join, tapi kita perlu
 * membuatnya lebih dulu agar `maxParticipants` dan timeout berlaku.
 */
export async function ensureLiveKitRoom(code: string): Promise<void> {
  const config = getLiveKitConfig();
  if (!config) {
    throw new Error("LiveKit belum dikonfigurasi");
  }
  const roomName = liveKitRoomName(code);
  const service = new RoomServiceClient(
    config.url,
    config.apiKey,
    config.apiSecret,
  );

  const existing = await service.listRooms([roomName]);
  if (existing.some((room) => room.name === roomName)) {
    return;
  }

  try {
    await service.createRoom({
      name: roomName,
      maxParticipants: 2,
      emptyTimeout: 900,
      departureTimeout: 20,
      metadata: JSON.stringify({ app: "panoricam-live", code }),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // Kalau dua peserta memanggil endpoint hampir bersamaan, salah satunya
    // bisa mendapat "already exists"; itu aman.
    if (!/exist/i.test(message)) {
      throw error;
    }
  }
}

/**
 * Hapus room LiveKit agar semua peserta langsung terputus. Best-effort:
 * room yang memang belum/tidak ada tidak dianggap error.
 */
export async function deleteLiveKitRoom(code: string): Promise<void> {
  const config = getLiveKitConfig();
  if (!config) return;
  const service = new RoomServiceClient(
    config.url,
    config.apiKey,
    config.apiSecret,
  );
  try {
    await service.deleteRoom(liveKitRoomName(code));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/not found|does not exist|\b404\b/i.test(message)) {
      console.warn("[live] gagal menghapus room LiveKit:", message);
    }
  }
}

export async function createLiveParticipantToken(input: {
  code: string;
  role: LiveRole;
}): Promise<{
  token: string;
  serverUrl: string;
  identity: string;
  name: string;
}> {
  const config = getLiveKitConfig();
  if (!config) {
    throw new Error("LiveKit belum dikonfigurasi");
  }

  await ensureLiveKitRoom(input.code);

  const identity = liveKitIdentity(input.code, input.role);
  const name = input.role === "host" ? "Host" : "Tamu";
  const accessToken = new AccessToken(config.apiKey, config.apiSecret, {
    identity,
    name,
    ttl: "2h",
    metadata: JSON.stringify({ app: "panoricam-live", code: input.code, role: input.role }),
  });
  accessToken.addGrant({
    roomJoin: true,
    room: liveKitRoomName(input.code),
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
  });

  return {
    token: await accessToken.toJwt(),
    serverUrl: config.url,
    identity,
    name,
  };
}
