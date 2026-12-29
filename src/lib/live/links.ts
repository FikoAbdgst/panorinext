import type { LiveResultInfo } from "./types";

/** Bangun URL publik + endpoint gambar/unduhan untuk token hasil live. */
export function buildLiveResultInfo(
  token: string,
  expiresAt: string,
): LiveResultInfo {
  return {
    token,
    url: `/live/hasil/${token}`,
    imageUrl: `/api/live/results/${token}/image`,
    downloadUrl: `/api/live/results/${token}/image?download=1`,
    expiresAt,
  };
}

const LIVE_DATE_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

/** Format tanggal kedaluwarsa dengan zona waktu Jakarta (stabil server/client). */
export function formatLiveDateTime(value: string | number | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return `${LIVE_DATE_FORMATTER.format(date)} WIB`;
}

export function formatLiveSlots(slotCount: number): string {
  return `${slotCount} slot · ${Math.floor(slotCount / 2)}× jepret`;
}
