import { stripFilterCss, type StripFilterValue } from "@/lib/booth/decorate";
import { composeStrip } from "@/lib/frames/compose-strip";
import { getCoverSourceRect } from "@/lib/frames/geometry";
import { loadImageFromUrl } from "@/lib/frames/image";
import type { FrameSlot } from "@/lib/frames/types";

import type { LiveFrame, LiveStickerPlacement } from "./types";

export const LIVE_CAPTURE_MAX_DIMENSION = 1600;
export const LIVE_SLOT_PHOTO_MAX_DIMENSION = 1600;
export const LIVE_EXPORT_MIN_WIDTH = 1080;
export const LIVE_EXPORT_MAX_WIDTH = 2160;
export const LIVE_PREVIEW_WIDTH = 420;
/** Rasio fallback kamera saat belum ada frame atau slot belum valid. */
export const LIVE_PREVIEW_ASPECT = 4 / 3;

function sourceSize(
  source: CanvasImageSource,
): { width: number; height: number } | null {
  if (
    typeof HTMLImageElement !== "undefined" &&
    source instanceof HTMLImageElement
  ) {
    return {
      width: source.naturalWidth || source.width,
      height: source.naturalHeight || source.height,
    };
  }
  if (
    typeof HTMLVideoElement !== "undefined" &&
    source instanceof HTMLVideoElement
  ) {
    return { width: source.videoWidth, height: source.videoHeight };
  }
  const sized = source as { width?: number; height?: number };
  if (typeof sized.width === "number" && typeof sized.height === "number") {
    return { width: sized.width, height: sized.height };
  }
  return null;
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
): void {
  const size = sourceSize(source);
  if (!size || size.width <= 0 || size.height <= 0) return;
  const { sx, sy, sw, sh } = getCoverSourceRect(
    size.width,
    size.height,
    dw,
    dh,
  );
  ctx.drawImage(source, sx, sy, sw, sh, dx, dy, dw, dh);
}

export type LiveSlotRect = { x: number; y: number; w: number; h: number };

export type LiveSlotLayout = {
  width: number;
  height: number;
  divider: number;
  horizontal: boolean;
  host: LiveSlotRect;
  guest: LiveSlotRect;
  /** Rasio bingkai kamera per orang yang mengisi sel secara penuh. */
  personAspect: number;
};

/**
 * Geometri satu slot live: kanvas mengikuti rasio slot, lalu slot dibagi dua
 * untuk host & tamu. Slot lebar (>= 4:3) dibagi kiri/kanan, slot lainnya
 * dibagi atas/bawah. Rasio sel inilah yang dipakai kamera (pratinjau +
 * jepretan) supaya hasil di slot persis sama dengan yang dilihat pengguna.
 */
export function getLiveSlotLayout(
  slot: Pick<FrameSlot, "w" | "h">,
  options?: { maxDimension?: number },
): LiveSlotLayout {
  const slotAspect =
    slot.w > 0 && slot.h > 0 ? slot.w / slot.h : LIVE_PREVIEW_ASPECT;
  const maxDimension = options?.maxDimension ?? LIVE_SLOT_PHOTO_MAX_DIMENSION;
  const width =
    slotAspect >= 1
      ? maxDimension
      : Math.max(1, Math.round(maxDimension * slotAspect));
  const height =
    slotAspect >= 1
      ? Math.max(1, Math.round(maxDimension / slotAspect))
      : maxDimension;
  const divider = Math.max(2, Math.round(Math.min(width, height) * 0.008));
  const horizontal = slotAspect >= 4 / 3;
  if (horizontal) {
    const halfWidth = Math.max(1, (width - divider) / 2);
    return {
      width,
      height,
      divider,
      horizontal,
      host: { x: 0, y: 0, w: halfWidth, h: height },
      guest: { x: halfWidth + divider, y: 0, w: halfWidth, h: height },
      personAspect: halfWidth / height,
    };
  }
  const halfHeight = Math.max(1, (height - divider) / 2);
  return {
    width,
    height,
    divider,
    horizontal,
    host: { x: 0, y: 0, w: width, h: halfHeight },
    guest: { x: 0, y: halfHeight + divider, w: width, h: halfHeight },
    personAspect: width / halfHeight,
  };
}

/** Rasio bingkai kamera per orang untuk slot tertentu (fallback 4:3). */
export function getLiveSlotPersonAspect(
  slot: Pick<FrameSlot, "w" | "h"> | null | undefined,
): number {
  if (!slot || slot.w <= 0 || slot.h <= 0) return LIVE_PREVIEW_ASPECT;
  return getLiveSlotLayout(slot).personAspect;
}

/**
 * Gabungkan foto host + tamu menjadi SATU foto untuk satu slot frame.
 * Kanvas mengikuti rasio slot dan tiap orang mengisi selnya penuh (cover).
 * Karena kamera sudah memakai rasio sel yang sama (lihat `getLiveSlotLayout`),
 * tidak ada bagian foto yang terpotong tambahan saat disatukan.
 */
export async function composeLiveSlotPhoto(
  host: CanvasImageSource,
  guest: CanvasImageSource,
  slot: FrameSlot,
  options?: { maxDimension?: number },
): Promise<{ blob: Blob; width: number; height: number }> {
  const layout = getLiveSlotLayout(slot, options);
  const { width, height, divider, host: hostBox, guest: guestBox } = layout;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas tidak tersedia di browser ini.");
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = "#FFFBF3";
  ctx.fillRect(0, 0, width, height);

  drawCover(ctx, host, hostBox.x, hostBox.y, hostBox.w, hostBox.h);
  drawCover(ctx, guest, guestBox.x, guestBox.y, guestBox.w, guestBox.h);
  ctx.fillStyle = "#FFFBF3";
  if (layout.horizontal) {
    ctx.fillRect(hostBox.w, 0, divider, height);
  } else {
    ctx.fillRect(0, hostBox.h, width, divider);
  }

  return {
    blob: await canvasToBlob(canvas, "image/jpeg", 0.92),
    width,
    height,
  };
}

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

async function drawLiveStickers(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  stickers: LiveStickerPlacement[],
): Promise<void> {
  if (stickers.length === 0) return;
  // Kanvas hasil jepretan sudah dipotong ke bingkai kamera dan tidak
  // ter-mirror, sedangkan pratinjau self-view dicermin. Koordinat X sticker
  // dibalik agar posisinya sama dengan yang dilihat pengguna.
  for (const sticker of stickers) {
    try {
      const { image, objectUrl } = await loadImageFromUrl(sticker.imageUrl);
      try {
        const imageWidth = image.naturalWidth || image.width;
        const imageHeight = image.naturalHeight || image.height;
        if (!imageWidth || !imageHeight) continue;
        const centerX = width * (1 - clamp(sticker.x, 0, 1));
        const centerY = height * clamp(sticker.y, 0, 1);
        const drawWidth = Math.max(1, sticker.size * width);
        const drawHeight = (drawWidth * imageHeight) / imageWidth;
        ctx.save();
        ctx.translate(centerX, centerY);
        ctx.rotate((sticker.rotation * Math.PI) / 180);
        ctx.drawImage(image, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
        ctx.restore();
      } finally {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      }
    } catch {
      // Sticker gagal dimuat: foto tetap tersimpan tanpa sticker itu.
    }
  }
}

export type LiveCaptureOptions = {
  filter?: StripFilterValue;
  stickers?: LiveStickerPlacement[];
  previewAspect?: number;
};

/**
 * Ambil frame dari elemen video lokal atau kanvas pratinjau (yang sudah
 * membawa latar realtime) menjadi JPEG. Frame dipotong center ke rasio
 * kamera target (`previewAspect`, yaitu rasio sel per orang di slot frame)
 * supaya hasilnya persis seperti pratinjau dan tidak ada crop tambahan saat
 * disatukan. Resolusi dibatasi 1600px sisi terpanjang. Kanvas pratinjau tampil
 * cermin, jadi dibalik lagi di sini agar hasil foto tidak ter-mirror. Filter
 * dan sticker kamera dibakar ke foto dengan posisi yang mengikuti pratinjau.
 */
export async function captureVideoFrame(
  source: HTMLVideoElement | HTMLCanvasElement,
  options?: LiveCaptureOptions,
): Promise<Blob> {
  const isCanvas = source instanceof HTMLCanvasElement;
  const sourceWidth = isCanvas ? source.width : source.videoWidth;
  const sourceHeight = isCanvas ? source.height : source.videoHeight;
  if (!sourceWidth || !sourceHeight) {
    throw new Error("Kamera belum siap. Tunggu sebentar lalu coba lagi.");
  }
  const previewAspect =
    options?.previewAspect && options.previewAspect > 0
      ? options.previewAspect
      : LIVE_PREVIEW_ASPECT;
  const sourceAspect = sourceWidth / sourceHeight;
  let cropX = 0;
  let cropY = 0;
  let cropWidth = sourceWidth;
  let cropHeight = sourceHeight;
  if (sourceAspect > previewAspect) {
    cropWidth = sourceHeight * previewAspect;
    cropX = (sourceWidth - cropWidth) / 2;
  } else if (sourceAspect < previewAspect) {
    cropHeight = sourceWidth / previewAspect;
    cropY = (sourceHeight - cropHeight) / 2;
  }
  const scale = Math.min(
    1,
    LIVE_CAPTURE_MAX_DIMENSION / Math.max(cropWidth, cropHeight),
  );
  const width = Math.max(1, Math.round(cropWidth * scale));
  const height = Math.max(1, Math.round(cropHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas tidak tersedia di browser ini.");
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  const filterCss = stripFilterCss(options?.filter ?? "none");
  if (filterCss !== "none") {
    ctx.filter = filterCss;
  }
  if (isCanvas) {
    ctx.save();
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(
      source,
      cropX,
      cropY,
      cropWidth,
      cropHeight,
      0,
      0,
      width,
      height,
    );
    ctx.restore();
  } else {
    ctx.drawImage(
      source,
      cropX,
      cropY,
      cropWidth,
      cropHeight,
      0,
      0,
      width,
      height,
    );
  }
  ctx.filter = "none";
  if (options?.stickers?.length) {
    await drawLiveStickers(ctx, width, height, options.stickers);
  }
  return canvasToBlob(canvas, "image/jpeg", 0.9);
}

/**
 * Komposit photostrip live memakai pipeline frame PanoriCam.
 *
 * `photos` sejajar dengan `frame.slots`: satu foto gabungan host + tamu per
 * slot (hasil `composeLiveSlotPhoto`). Untuk preview sebagian, slot yang belum
 * terisi boleh `null`.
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
