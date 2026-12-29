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
/** Rasio bingkai pratinjau kamera lokal (sama dengan kelas aspect-[4/3]). */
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

/**
 * Gambar satu orang ke dalam kotak dengan bingkai kamera 4:3 yang utuh.
 * Foto mentah dipotong dulu ke rasio pratinjau kamera (sama seperti
 * object-cover di panel video), lalu diskalakan agar seluruh bingkai 4:3
 * muat di kotak (contain) — tidak ada potongan tambahan di sisi luar.
 */
function drawContainedCameraFrame(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  dx: number,
  dy: number,
  boxWidth: number,
  boxHeight: number,
): void {
  const size = sourceSize(source);
  if (!size || size.width <= 0 || size.height <= 0) return;
  const frameWidth = Math.min(
    boxWidth,
    boxHeight * LIVE_PREVIEW_ASPECT,
  );
  const frameHeight = frameWidth / LIVE_PREVIEW_ASPECT;
  const x = dx + (boxWidth - frameWidth) / 2;
  const y = dy + (boxHeight - frameHeight) / 2;
  const { sx, sy, sw, sh } = getCoverSourceRect(
    size.width,
    size.height,
    frameWidth,
    frameHeight,
  );
  ctx.drawImage(source, sx, sy, sw, sh, x, y, frameWidth, frameHeight);
}

/**
 * Gabungkan foto host + tamu menjadi SATU foto untuk satu slot frame.
 * Kanvas mengikuti rasio slot supaya saat ditempel ke frame tidak ada crop
 * cover tambahan. Di dalam slot, tiap orang tetap memakai bingkai kamera 4:3
 * (contain, dengan latar krem di sisa ruang) agar objek tidak terpotong.
 * Slot lebar dipecah kiri/kanan, slot tinggi dipecah atas/bawah, dengan garis
 * tipis pemisah krem di tengah supaya hasilnya terbaca sebagai kolase berdua.
 */
export async function composeLiveSlotPhoto(
  host: CanvasImageSource,
  guest: CanvasImageSource,
  slot: FrameSlot,
  options?: { maxDimension?: number },
): Promise<{ blob: Blob; width: number; height: number }> {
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

  const divider = Math.max(2, Math.round(Math.min(width, height) * 0.008));
  // Slot lebar (>= 4:3) -> host di kiri, tamu di kanan. Slot potret -> atas/bawah.
  const horizontal = slotAspect >= 4 / 3;
  if (horizontal) {
    const halfWidth = Math.max(1, (width - divider) / 2);
    drawContainedCameraFrame(ctx, host, 0, 0, halfWidth, height);
    drawContainedCameraFrame(
      ctx,
      guest,
      halfWidth + divider,
      0,
      halfWidth,
      height,
    );
    ctx.fillStyle = "#FFFBF3";
    ctx.fillRect(halfWidth, 0, divider, height);
  } else {
    const halfHeight = Math.max(1, (height - divider) / 2);
    drawContainedCameraFrame(ctx, host, 0, 0, width, halfHeight);
    drawContainedCameraFrame(
      ctx,
      guest,
      0,
      halfHeight + divider,
      width,
      halfHeight,
    );
    ctx.fillStyle = "#FFFBF3";
    ctx.fillRect(0, halfHeight, width, divider);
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
  previewAspect: number,
): Promise<void> {
  if (stickers.length === 0) return;
  // Video dipratinjau dengan object-cover + mirror (self-view). Cari area
  // sumber yang terlihat di bingkai pratinjau supaya posisi sticker persis
  // sama dengan yang dilihat pengguna sebelum dijepret.
  const sourceAspect = width / height;
  let visibleWidth = width;
  let visibleHeight = height;
  let offsetX = 0;
  let offsetY = 0;
  if (sourceAspect > previewAspect) {
    visibleWidth = height * previewAspect;
    offsetX = (width - visibleWidth) / 2;
  } else if (sourceAspect < previewAspect) {
    visibleHeight = width / previewAspect;
    offsetY = (height - visibleHeight) / 2;
  }

  for (const sticker of stickers) {
    try {
      const { image, objectUrl } = await loadImageFromUrl(sticker.imageUrl);
      try {
        const imageWidth = image.naturalWidth || image.width;
        const imageHeight = image.naturalHeight || image.height;
        if (!imageWidth || !imageHeight) continue;
        const centerX = offsetX + visibleWidth * (1 - clamp(sticker.x, 0, 1));
        const centerY = offsetY + visibleHeight * clamp(sticker.y, 0, 1);
        const drawWidth = Math.max(1, sticker.size * visibleWidth);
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
 * membawa latar realtime) menjadi JPEG. Resolusi dibatasi 1600px sisi
 * terpanjang supaya transfer data channel + memori HP tetap ringan.
 * Kanvas pratinjau tampil cermin, jadi dibalik lagi di sini agar hasil foto
 * tidak ter-mirror. Filter dan sticker kamera dibakar ke foto dengan posisi
 * yang tetap mengikuti pratinjau.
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
  const filterCss = stripFilterCss(options?.filter ?? "none");
  if (filterCss !== "none") {
    ctx.filter = filterCss;
  }
  if (isCanvas) {
    ctx.save();
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(source, 0, 0, width, height);
    ctx.restore();
  } else {
    ctx.drawImage(source, 0, 0, width, height);
  }
  ctx.filter = "none";
  if (options?.stickers?.length) {
    await drawLiveStickers(
      ctx,
      width,
      height,
      options.stickers,
      options.previewAspect ?? LIVE_PREVIEW_ASPECT,
    );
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
