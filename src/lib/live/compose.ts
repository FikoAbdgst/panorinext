import { composeStrip } from "@/lib/frames/compose-strip";
import { loadImageFromUrl } from "@/lib/frames/image";

import type { LiveFrame } from "./types";

export const LIVE_CAPTURE_MAX_DIMENSION = 1600;
export const LIVE_EXPORT_MIN_WIDTH = 1080;
export const LIVE_EXPORT_MAX_WIDTH = 2160;
export const LIVE_PREVIEW_WIDTH = 420;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
          return;
        }
        reject(new Error("Gagal membuat gambar"));
      },
      type,
      quality,
    );
  });
}

/**
 * Ambil frame dari elemen video lokal menjadi JPEG. Resolusi dibatasi 1600px
 * sisi terpanjang supaya transfer data channel + memori HP tetap ringan.
 * Frame diambil apa adanya (tidak ikut mirror CSS preview).
 */
export async function captureVideoFrame(video: HTMLVideoElement): Promise<Blob> {
  const sourceWidth = video.videoWidth;
  const sourceHeight = video.videoHeight;
  if (!sourceWidth || !sourceHeight) {
    throw new Error("Kamera belum siap. Tunggu sebentar lalu coba lagi.");
  }
  const scale = Math.min(
    1,
    LIVE_CAPTURE_MAX_DIMENSION / Math.max(sourceWidth, sourceHeight),
  );
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas tidak tersedia di browser ini.");
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(video, 0, 0, width, height);
  return canvasToBlob(canvas, "image/jpeg", 0.9);
}

/**
 * Komposit photostrip live memakai pipeline frame PanoriCam.
 *
 * `photos` sejajar dengan `frame.slots`: genap = foto host, ganjil = foto tamu.
 * Untuk preview sebagian, slot yang belum terisi boleh `null`.
 */
export async function composeLiveStrip(
  frame: LiveFrame,
  photos: Array<CanvasImageSource | null>,
  options?: { preview?: boolean },
): Promise<{ blob: Blob; width: number; height: number }> {
  const fullWidth = clamp(
    Math.max(frame.width, LIVE_EXPORT_MIN_WIDTH),
    LIVE_EXPORT_MIN_WIDTH,
    LIVE_EXPORT_MAX_WIDTH,
  );
  const outputWidth = options?.preview ? LIVE_PREVIEW_WIDTH : fullWidth;
  const scale = outputWidth / frame.width;
  const outputHeight = Math.max(1, Math.round(frame.height * scale));
  const scaledSlots = frame.slots.map((slot) => ({
    ...slot,
    x: slot.x * scale,
    y: slot.y * scale,
    w: slot.w * scale,
    h: slot.h * scale,
  }));

  const overlay = await loadImageFromUrl(frame.imageUrl);
  try {
    const composed = composeStrip({
      width: outputWidth,
      height: outputHeight,
      slots: scaledSlots,
      photos,
      overlay: overlay.image,
    });

    const output = document.createElement("canvas");
    output.width = outputWidth;
    output.height = outputHeight;
    const ctx = output.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas tidak tersedia di browser ini.");
    }
    const overscan = Math.max(2, Math.ceil(scale * 4));
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, outputWidth, outputHeight);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(
      composed,
      -overscan,
      -overscan,
      outputWidth + overscan * 2,
      outputHeight + overscan * 2,
    );

    return {
      blob: await canvasToBlob(output, "image/png"),
      width: outputWidth,
      height: outputHeight,
    };
  } finally {
    if (overlay.objectUrl) {
      URL.revokeObjectURL(overlay.objectUrl);
    }
  }
}
