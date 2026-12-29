import "server-only";

import { isSupabaseAdminConfigured } from "@/lib/supabase/config";

export type LiveKitConfig = {
  url: string;
  apiKey: string;
  apiSecret: string;
};

/** Room live berlaku 24 jam sejak dibuat. */
export const LIVE_ROOM_TTL_HOURS = 24;
/** Link/QR hasil live aktif 7 hari. */
export const LIVE_RESULT_TTL_DAYS = 7;

function hasValue(value: string | undefined): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * URL LiveKit dari dashboard biasanya `wss://...`. SDK server menerima ws/wss
 * dan mengonversinya sendiri; client butuh ws/wss, jadi http(s) dinormalkan.
 */
function normalizeLiveKitUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (trimmed.startsWith("https://")) {
    return `wss://${trimmed.slice("https://".length)}`;
  }
  if (trimmed.startsWith("http://")) {
    return `ws://${trimmed.slice("http://".length)}`;
  }
  return trimmed;
}

export function getLiveKitConfig(): LiveKitConfig | null {
  const url = process.env.LIVEKIT_URL;
  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;
  if (!hasValue(url) || !hasValue(apiKey) || !hasValue(apiSecret)) {
    return null;
  }
  const normalized = normalizeLiveKitUrl(url);
  if (!normalized.startsWith("ws://") && !normalized.startsWith("wss://")) {
    return null;
  }
  return {
    url: normalized,
    apiKey: apiKey.trim(),
    apiSecret: apiSecret.trim(),
  };
}

export function isLiveFeatureConfigured(): boolean {
  return Boolean(getLiveKitConfig() && isSupabaseAdminConfigured());
}

export const LIVE_SETUP_ENV_KEYS = [
  "LIVEKIT_URL",
  "LIVEKIT_API_KEY",
  "LIVEKIT_API_SECRET",
] as const;
