import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

import type { PrintFulfillment } from "@/lib/supabase/database.types";

/**
 * Quote bertanda tangan: client hanya boleh memegang hasil hitungan server,
 * lalu server memverifikasi ulang saat order dibuat.
 */

const QUOTE_VERSION = 1;

export type QuotePayload = {
  v: number;
  pid: number;
  qty: number;
  ful: PrintFulfillment;
  lat: number | null;
  lng: number | null;
  dkm: number | null;
  zid: number | null;
  ship: number;
  unit: number;
  sub: number;
  total: number;
  iat: number;
  exp: number;
};

function getSecret(): string {
  return (
    process.env.PRINT_QUOTE_SECRET ??
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    "panoricam-print-quote-dev-secret"
  );
}

function base64UrlEncode(value: string): string {
  return Buffer.from(value, "utf8").toString("base64url");
}

function base64UrlDecode(value: string): string {
  return Buffer.from(value, "base64url").toString("utf8");
}

function sign(payload: string): string {
  return createHmac("sha256", getSecret()).update(payload).digest("base64url");
}

export function createPrintQuote(
  input: Omit<QuotePayload, "v" | "iat" | "exp">,
  ttlMinutes: number,
): { token: string; expiresAt: string; payload: QuotePayload } {
  const now = Date.now();
  const ttlMs = Math.min(Math.max(ttlMinutes, 5), 24 * 60) * 60 * 1000;
  const payload: QuotePayload = {
    ...input,
    v: QUOTE_VERSION,
    iat: now,
    exp: now + ttlMs,
  };
  const body = base64UrlEncode(JSON.stringify(payload));
  return {
    token: `${body}.${sign(body)}`,
    expiresAt: new Date(payload.exp).toISOString(),
    payload,
  };
}

export function verifyPrintQuote(token: string): QuotePayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, signature] = parts;
  if (!body || !signature) return null;

  const expected = sign(body);
  const provided = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (
    provided.length !== expectedBuffer.length ||
    !timingSafeEqual(provided, expectedBuffer)
  ) {
    return null;
  }

  try {
    const payload = JSON.parse(base64UrlDecode(body)) as QuotePayload;
    if (payload.v !== QUOTE_VERSION) return null;
    if (!Number.isFinite(payload.exp) || payload.exp < Date.now()) return null;
    if (!Number.isFinite(payload.pid) || !Number.isInteger(payload.pid)) {
      return null;
    }
    if (!Number.isInteger(payload.qty) || payload.qty < 1) return null;
    if (payload.ful !== "pickup" && payload.ful !== "delivery") return null;
    return payload;
  } catch {
    return null;
  }
}
