import type { FrameSlot } from "@/lib/frames/types";

export type LiveRole = "host" | "guest";

/** Frame gratis dengan jumlah slot genap yang bisa dipakai di live booth. */
export type LiveFrame = {
  id: number;
  name: string;
  imageUrl: string;
  width: number;
  height: number;
  slots: FrameSlot[];
  /** Jumlah putaran jepret = jumlah slot / 2 (host + tamu per putaran). */
  pairCount: number;
};

export type LiveRoomState = {
  code: string;
  frameId: number | null;
  expiresAt: string;
};

/** Info hasil yang aman dikirim ke client (tanpa path storage). */
export type LiveResultInfo = {
  token: string;
  /** Halaman hasil publik: /live/hasil/{token}. */
  url: string;
  /** Endpoint gambar yang redirect ke signed URL. */
  imageUrl: string;
  /** Endpoint unduhan dengan Content-Disposition attachment. */
  downloadUrl: string;
  expiresAt: string;
};

export type LiveTokenResponse = {
  success: true;
  token: string;
  serverUrl: string;
  role: LiveRole;
  identity: string;
  name: string;
  room: LiveRoomState;
};

export const LIVE_CONTROL_TOPIC = "panoricam-live-control";
export const LIVE_PHOTO_TOPIC = "panoricam-live-photo";

export type LiveControlMessage =
  | {
      type: "state";
      frameId: number | null;
      completedRounds: number;
      result: LiveResultInfo | null;
    }
  | { type: "frame"; frameId: number }
  | { type: "capture_start"; round: number; frameId: number; countdownMs: number }
  | { type: "capture_failed"; round: number; message: string }
  | { type: "capture_cancel"; round: number; message: string }
  | { type: "round_complete"; round: number }
  | { type: "result"; result: LiveResultInfo }
  | { type: "reset" };
