import type { FrameSlot } from "@/lib/frames/types";

export type LiveRole = "host" | "guest";

/** Frame photostrip dengan minimal 1 slot yang bisa dipakai di live booth. */
export type LiveFrame = {
  id: number;
  name: string;
  imageUrl: string;
  width: number;
  height: number;
  slots: FrameSlot[];
  /** Jumlah putaran jepret = jumlah slot. Tiap slot berisi foto host + tamu. */
  roundCount: number;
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
  /** Hanya dikirim sekali saat tamu pertama mengklaim kursi. */
  guestToken?: string;
  room: LiveRoomState;
};

/** Susunan foto host + tamu di dalam satu slot frame live. */
export type LiveSlotLayoutMode = "side" | "stack";

export const LIVE_CONTROL_TOPIC = "panoricam-live-control";
/** Foto mentah tamu → host untuk disusun per slot. */
export const LIVE_PHOTO_TOPIC = "panoricam-live-photo";
/** Foto gabungan slot host → tamu untuk pratinjau hasil di sisi tamu. */
export const LIVE_SLOT_TOPIC = "panoricam-live-slot";

export type LiveControlMessage =
  | {
      type: "state";
      frameId: number | null;
      completedRounds: number;
      result: LiveResultInfo | null;
      backgroundId?: string | null;
      layout?: LiveSlotLayoutMode;
    }
  | { type: "frame"; frameId: number }
  | { type: "background"; backgroundId: string }
  | { type: "layout"; layout: LiveSlotLayoutMode }
  | {
      type: "capture_start";
      round: number;
      frameId: number;
      countdownMs: number;
      layout?: LiveSlotLayoutMode;
    }
  | { type: "capture_failed"; round: number; message: string }
  | { type: "capture_cancel"; round: number; message: string }
  | { type: "round_complete"; round: number }
  | { type: "result"; result: LiveResultInfo }
  | { type: "reset" }
  | { type: "room_closed" };
