import "server-only";

import { NextResponse } from "next/server";

export function liveError(message: string, status: number, code?: string) {
  return NextResponse.json(
    { success: false, message, ...(code ? { code } : {}) },
    { status },
  );
}

export async function readJsonBody(
  request: Request,
): Promise<Record<string, unknown>> {
  try {
    const value: unknown = await request.json();
    if (value && typeof value === "object" && !Array.isArray(value)) {
      return value as Record<string, unknown>;
    }
  } catch {
    // Body kosong / bukan JSON diperlakukan sebagai objek kosong.
  }
  return {};
}

export function readString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function readPositiveInt(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value > 0
    ? value
    : null;
}
