import { loadImage, loadImageFromUrl } from "@/lib/frames/image";
import type { FrameSlot } from "@/lib/frames/types";

import {
  stripFontFamily,
  stripFontWeight,
  type StripFont,
} from "./strip-fonts";

export type { StripFont } from "./strip-fonts";

export const STRIP_FILTERS = [
  {
    value: "none",
    label: "Asli",
    css: "none",
    swatch: "linear-gradient(135deg, #FEF3E2 0%, #E8B9A5 55%, #BF3131 100%)",
  },
  {
    value: "warm",
    label: "Hangat",
    css: "sepia(28%) saturate(135%) contrast(104%) brightness(103%)",
    swatch: "linear-gradient(135deg, #FFE8CC 0%, #F27059 60%, #9B3B2C 100%)",
  },
  {
    value: "film",
    label: "Film",
    css: "sepia(16%) saturate(112%) contrast(109%) brightness(102%) hue-rotate(-4deg)",
    swatch: "linear-gradient(135deg, #E8D5B7 0%, #C89B6A 55%, #7A5A3A 100%)",
  },
  {
    value: "pastel",
    label: "Pastel",
    css: "brightness(111%) contrast(84%) saturate(120%) sepia(6%) hue-rotate(-3deg)",
    swatch: "linear-gradient(135deg, #FBE3EF 0%, #D8E8FB 55%, #F7E7C6 100%)",
  },
  {
    value: "sunset",
    label: "Senja",
    css: "sepia(24%) saturate(148%) hue-rotate(-12deg) contrast(103%) brightness(104%)",
    swatch: "linear-gradient(135deg, #FFD08A 0%, #F27059 55%, #7A3E6E 100%)",
  },
  {
    value: "retro",
    label: "Retro",
    css: "sepia(46%) saturate(132%) contrast(93%) brightness(103%) hue-rotate(-10deg)",
    swatch: "linear-gradient(135deg, #E7C98F 0%, #C07A4B 60%, #5E3A2A 100%)",
  },
  {
    value: "cool",
    label: "Dingin",
    css: "brightness(104%) contrast(106%) saturate(92%) hue-rotate(9deg)",
    swatch: "linear-gradient(135deg, #DCEFF7 0%, #9CC6E8 60%, #5C85B8 100%)",
  },
  {
    value: "vivid",
    label: "Vivid",
    css: "saturate(145%) contrast(112%) brightness(102%)",
    swatch: "linear-gradient(135deg, #FFD166 0%, #F27059 55%, #5BC0EB 100%)",
  },
  {
    value: "faded",
    label: "Faded",
    css: "saturate(78%) contrast(88%) brightness(110%)",
    swatch: "linear-gradient(135deg, #F6EFE6 0%, #D9C9BC 60%, #B7A99A 100%)",
  },
  {
    value: "mono",
    label: "Mono",
    css: "grayscale(100%) contrast(112%)",
    swatch: "linear-gradient(135deg, #F5F5F5 0%, #9A9A9A 55%, #2A2A2A 100%)",
  },
] as const;

export type StripFilterValue = (typeof STRIP_FILTERS)[number]["value"];

export type StripOverlay = {
  id: string;
  type: "text" | "sticker" | "pose";
  /** Posisi pusat elemen, 0–1 terhadap lebar/tinggi strip. */
  x: number;
  y: number;
  /** Ukuran relatif terhadap lebar strip (font/lebar gambar). */
  size: number;
  /** Rotasi derajat, searah jarum jam. */
  rotation: number;
  /** Teks (type = text). */
  text?: string;
  color?: string;
  font?: StripFont;
  /** Referensi sticker (type = sticker). */
  stickerId?: number;
  imageUrl?: string;
  label?: string;
  /** Referensi pose (type = pose). */
  poseId?: number;
  /** Slot tempat pose dikunci (type = pose, 0-based). */
  slotIndex?: number;
  /** Rasio tinggi/lebar gambar pose, supaya batas slot bisa dihitung. */
  aspectRatio?: number;
};

/** Palet cepat untuk teks strip: netral, brand, lalu warna hangat–sejuk. */
export const TEXT_COLORS = [
  "#FFFFFF",
  "#FEF3E2",
  "#FFE8CC",
  "#FFD166",
  "#D4A017",
  "#2A0A0A",
  "#000000",
  "#8A5A44",
  "#BF3131",
  "#F27059",
  "#FF8FA3",
  "#F7B2D9",
  "#C77DFF",
  "#9B8CFF",
  "#5BC0EB",
  "#5EC4B6",
  "#7FD1AE",
  "#3E7C4F",
] as const;

export function isLightColor(hex: string): boolean {
  const value = hex.replace("#", "");
  if (value.length !== 6) return true;
  const red = Number.parseInt(value.slice(0, 2), 16);
  const green = Number.parseInt(value.slice(2, 4), 16);
  const blue = Number.parseInt(value.slice(4, 6), 16);
  if ([red, green, blue].some((channel) => Number.isNaN(channel))) return true;
  return 0.299 * red + 0.587 * green + 0.114 * blue > 160;
}

export function stripFilterCss(value: StripFilterValue): string {
  return STRIP_FILTERS.find((item) => item.value === value)?.css ?? "none";
}

export function stripFilterLabel(value: StripFilterValue): string {
  return STRIP_FILTERS.find((item) => item.value === value)?.label ?? "Asli";
}

function canvasFontFamily(font: StripFont | undefined): string {
  if (!font || font === "display") {
    if (typeof window !== "undefined") {
      const family = window.getComputedStyle(document.body).fontFamily;
      if (family.trim()) return family;
    }
    return "Poppins, system-ui, sans-serif";
  }
  return stripFontFamily(font);
}

function canvasFont(
  font: StripFont | undefined,
  sizePx: number,
): string {
  return `${stripFontWeight(font)} ${sizePx}px ${canvasFontFamily(font)}`;
}

/**
 * Pastikan font dekorasi yang dipakai sudah terunduh sebelum kanvas menggambar.
 * Tanpa ini ekspor bisa jatuh ke font fallback saat pengguna baru memilih font.
 */
async function ensureTextFonts(overlays: StripOverlay[]): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return;
  const used = new Set<StripFont>();
  for (const overlay of overlays) {
    if (overlay.type === "text") used.add(overlay.font ?? "display");
  }
  await Promise.all(
    Array.from(used).map((font) =>
      document.fonts
        .load(`${stripFontWeight(font)} 32px ${canvasFontFamily(font)}`)
        .catch(() => undefined),
    ),
  );
}

export function createOverlayId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `overlay-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Menggambar dekorasi (teks + sticker + filter) di atas strip yang sudah
 * dikomposit. Hasilnya PNG resolusi penuh, dipakai untuk preview, unduh,
 * email, dan cetak.
 */
export type StripPoseContext = {
  frameWidth: number;
  frameHeight: number;
  slots: FrameSlot[];
};

export async function composeDecoratedStrip(
  baseImageSrc: string,
  overlays: StripOverlay[],
  filter: StripFilterValue,
  poseContext?: StripPoseContext,
  frameOverlaySrc?: string | null,
): Promise<string> {
  await ensureTextFonts(overlays);
  const base = await loadImage(baseImageSrc);
  const width = base.naturalWidth || base.width;
  const height = base.naturalHeight || base.height;
  if (width <= 0 || height <= 0) {
    throw new Error("Ukuran strip tidak valid");
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas tidak tersedia");
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  const cssFilter = stripFilterCss(filter);
  if (cssFilter !== "none") {
    ctx.filter = cssFilter;
  }
  ctx.drawImage(base, 0, 0, width, height);
  ctx.filter = "none";

  /* Urutan gambar: pose dulu (di atas foto), lalu frame di atas pose supaya
   * pose selalu berada di belakang frame, terakhir teks dan sticker. */
  for (let pass = 0; pass < 3; pass += 1) {
    if (pass === 0) {
      const poseOverlays = overlays.filter((overlay) => overlay.type === "pose")
      if (poseOverlays.length === 0) continue
      for (const overlay of poseOverlays) {
        await drawPoseOverlay(ctx, overlay, width, height, poseContext)
      }
      continue
    }
    if (pass === 1) {
      /* Frame hanya perlu digambar ulang di atas pose. Muat lewat fetch -> blob
       * agar gambar lintas-origin (Supabase) tidak meng-taint canvas sehingga
       * toDataURL tetap bisa dipakai saat menyimpan hasil edit. */
      const hasPose = overlays.some((overlay) => overlay.type === "pose")
      if (frameOverlaySrc && hasPose) {
        try {
          const { image: frameImage, objectUrl } =
            await loadImageFromUrl(frameOverlaySrc)
          ctx.drawImage(frameImage, 0, 0, width, height)
          if (objectUrl) URL.revokeObjectURL(objectUrl)
        } catch {
          // Frame gagal dimuat: pose tetap tampil di atas foto.
        }
      }
      continue
    }
    for (const overlay of overlays) {
      if (overlay.type === "pose") continue
      await drawDecorOverlay(ctx, overlay, width, height)
    }
  }

  return canvas.toDataURL("image/png")
}

/** Pose digambar di atas foto dan dipotong mengikuti batas slot. */
async function drawPoseOverlay(
  ctx: CanvasRenderingContext2D,
  overlay: StripOverlay,
  width: number,
  height: number,
  poseContext?: StripPoseContext,
): Promise<void> {
  const slot =
    overlay.slotIndex !== undefined && poseContext
      ? poseContext.slots[overlay.slotIndex]
      : undefined;
  if (!slot || !overlay.imageUrl || !poseContext) return;
  try {
    const { image, objectUrl } = await loadImageFromUrl(overlay.imageUrl);
    const imageWidth = image.naturalWidth || image.width;
    const imageHeight = image.naturalHeight || image.height;
    if (imageWidth > 0 && imageHeight > 0) {
      ctx.save();
      const frameWidth = poseContext.frameWidth;
      const frameHeight = poseContext.frameHeight;
      const slotCx = ((slot.x + slot.w / 2) / frameWidth) * width;
      const slotCy = ((slot.y + slot.h / 2) / frameHeight) * height;
      const slotW = (slot.w / frameWidth) * width;
      const slotH = (slot.h / frameHeight) * height;
      const slotRotation = ((slot.rotation ?? 0) * Math.PI) / 180;
      ctx.translate(slotCx, slotCy);
      ctx.rotate(slotRotation);
      ctx.beginPath();
      ctx.rect(-slotW / 2, -slotH / 2, slotW, slotH);
      ctx.clip();
      ctx.rotate(-slotRotation);
      ctx.translate(-slotCx, -slotCy);

      ctx.translate(overlay.x * width, overlay.y * height);
      ctx.rotate((overlay.rotation * Math.PI) / 180);
      const drawWidth = overlay.size * width;
      const drawHeight = (drawWidth * imageHeight) / imageWidth;
      ctx.drawImage(
        image,
        -drawWidth / 2,
        -drawHeight / 2,
        drawWidth,
        drawHeight,
      );
      ctx.restore();
    }
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  } catch {
    // Pose gagal dimuat: lewati tanpa menggagalkan seluruh ekspor.
  }
}

/** Teks dan sticker digambar di atas frame. */
async function drawDecorOverlay(
  ctx: CanvasRenderingContext2D,
  overlay: StripOverlay,
  width: number,
  height: number,
): Promise<void> {
  ctx.save();
  ctx.translate(overlay.x * width, overlay.y * height);
  ctx.rotate((overlay.rotation * Math.PI) / 180);

  if (overlay.type === "text") {
    const text = overlay.text ?? "";
    const sizePx = Math.max(8, overlay.size * width);
    ctx.font = canvasFont(overlay.font, sizePx);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = overlay.color ?? "#FEF3E2";
    ctx.shadowColor = "rgba(0, 0, 0, 0.35)";
    ctx.shadowBlur = Math.max(2, sizePx * 0.08);
    ctx.shadowOffsetY = Math.max(1, sizePx * 0.03);

    const lines = text.split("\n");
    const lineHeight = sizePx * 1.16;
    const startY = -((lines.length - 1) * lineHeight) / 2;
    lines.forEach((line, index) => {
      ctx.fillText(line, 0, startY + index * lineHeight);
    });
  } else if (overlay.imageUrl) {
    try {
      const { image, objectUrl } = await loadImageFromUrl(overlay.imageUrl);
      const imageWidth = image.naturalWidth || image.width;
      const imageHeight = image.naturalHeight || image.height;
      if (imageWidth > 0 && imageHeight > 0) {
        const drawWidth = overlay.size * width;
        const drawHeight = (drawWidth * imageHeight) / imageWidth;
        ctx.drawImage(
          image,
          -drawWidth / 2,
          -drawHeight / 2,
          drawWidth,
          drawHeight,
        );
      }
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    } catch {
      // Sticker gagal dimuat: lewati tanpa menggagalkan seluruh ekspor.
    }
  }

  ctx.restore();
}
