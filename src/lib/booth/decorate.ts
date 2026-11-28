import { loadImage, loadImageFromUrl } from "@/lib/frames/image";

export type StripFilterValue = "none" | "warm" | "mono" | "faded" | "vivid";

export const STRIP_FILTERS: {
  value: StripFilterValue;
  label: string;
  css: string;
}[] = [
  { value: "none", label: "Asli", css: "none" },
  {
    value: "warm",
    label: "Hangat",
    css: "sepia(28%) saturate(135%) contrast(104%) brightness(103%)",
  },
  { value: "mono", label: "Mono", css: "grayscale(100%) contrast(112%)" },
  {
    value: "faded",
    label: "Faded",
    css: "saturate(78%) contrast(88%) brightness(110%)",
  },
  {
    value: "vivid",
    label: "Vivid",
    css: "saturate(145%) contrast(112%) brightness(102%)",
  },
];

export type StripFont = "display" | "serif" | "mono" | "script";

export const STRIP_FONTS: { value: StripFont; label: string }[] = [
  { value: "display", label: "Poppins" },
  { value: "serif", label: "Klasik" },
  { value: "mono", label: "Mono" },
  { value: "script", label: "Tulisan" },
];

export const TEXT_COLORS = [
  "#FFFFFF",
  "#FEF3E2",
  "#2A0A0A",
  "#BF3131",
  "#FFD166",
  "#FF8FA3",
  "#7FD1AE",
  "#6EA8FE",
] as const;

export type StripOverlay = {
  id: string;
  type: "text" | "sticker";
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
  stickerKind?: "emoji" | "image";
  glyph?: string;
  imageUrl?: string;
  label?: string;
};

export function stripFilterCss(value: StripFilterValue): string {
  return STRIP_FILTERS.find((item) => item.value === value)?.css ?? "none";
}

export function stripFontFamily(font: StripFont | undefined): string {
  switch (font) {
    case "serif":
      return 'Georgia, "Times New Roman", serif';
    case "mono":
      return 'ui-monospace, "SFMono-Regular", "Cascadia Mono", monospace';
    case "script":
      return '"Brush Script MT", "Segoe Script", "Comic Sans MS", cursive';
    default:
      return "var(--font-sans), system-ui, sans-serif";
  }
}

function canvasFontFamily(font: StripFont | undefined): string {
  if (!font || font === "display") {
    if (typeof window !== "undefined") {
      const family = window.getComputedStyle(document.body).fontFamily;
      if (family.trim()) return family;
    }
    return "Poppins, system-ui, sans-serif";
  }
  return stripFontFamily(font).replace(/var\([^)]*\),\s*/, "");
}

function canvasFont(
  font: StripFont | undefined,
  sizePx: number,
): string {
  if (font === "script") {
    return `400 ${sizePx}px ${canvasFontFamily(font)}`;
  }
  if (font === "mono") {
    return `600 ${sizePx}px ${canvasFontFamily(font)}`;
  }
  return `700 ${sizePx}px ${canvasFontFamily(font)}`;
}

const EMOJI_FONT =
  '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", "Twemoji Mozilla", sans-serif';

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
export async function composeDecoratedStrip(
  baseImageSrc: string,
  overlays: StripOverlay[],
  filter: StripFilterValue,
): Promise<string> {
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

  for (const overlay of overlays) {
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
    } else if (overlay.stickerKind === "image" && overlay.imageUrl) {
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
    } else if (overlay.glyph) {
      const sizePx = Math.max(8, overlay.size * width);
      ctx.font = `${sizePx}px ${EMOJI_FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(0, 0, 0, 0.28)";
      ctx.shadowBlur = Math.max(2, sizePx * 0.06);
      ctx.shadowOffsetY = Math.max(1, sizePx * 0.03);
      ctx.fillText(overlay.glyph, 0, 0);
    }

    ctx.restore();
  }

  return canvas.toDataURL("image/png");
}
