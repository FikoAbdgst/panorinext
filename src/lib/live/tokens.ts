import "server-only";

import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

/** Tanpa I, O, 0, 1 supaya kode room mudah dibacakan/diketik. */
const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateRoomCode(length = 6): string {
  let code = "";
  for (let i = 0; i < length; i += 1) {
    code += ROOM_CODE_ALPHABET[randomInt(0, ROOM_CODE_ALPHABET.length)];
  }
  return code;
}

export function generateHostToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashHostToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function verifyHostToken(token: string, expectedHash: string): boolean {
  if (!token || !expectedHash) return false;
  const actual = Buffer.from(hashHostToken(token), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

export function generateGuestToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashGuestToken(token: string): string {
  return hashHostToken(token);
}

export function verifyGuestToken(token: string, expectedHash: string): boolean {
  return verifyHostToken(token, expectedHash);
}

export function generateResultToken(): string {
  return randomBytes(24).toString("base64url");
}

export function normalizeRoomCode(code: string): string {
  return code.trim().toUpperCase();
}

export function isValidRoomCode(code: string): boolean {
  return /^[A-HJ-NP-Z2-9]{6}$/.test(code);
}

export function isValidResultToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{20,64}$/.test(token);
}
