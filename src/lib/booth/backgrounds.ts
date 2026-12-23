"use client";

import type { BoothBackground } from "@/lib/backgrounds/types";
import { loadImage, loadImageFromBlob, loadImageFromUrl } from "@/lib/frames/image";
import {
  preloadBackgroundModel,
  removePhotoBackgroundWithAi,
} from "@/lib/images/remove-background-ai";

export const ORIGINAL_BACKGROUND_ID = "original";
export const FRAME_THEME_BACKGROUND_ID = "frame";
const UPLOADED_BACKGROUND_PREFIX = "uploaded:";

export type PlainBackgroundPreset = {
  id: string;
  label: string;
  color: string;
};

/** Latar polos yang bisa dipilih customer di booth. */
export const PLAIN_BACKGROUNDS: PlainBackgroundPreset[] = [
  { id: "cream", label: "Krem", color: "#FEF3E2" },
  { id: "white", label: "Putih", color: "#FFFFFF" },
  { id: "blush", label: "Blush", color: "#F6D8D2" },
  { id: "rose", label: "Mawar", color: "#E8A8A8" },
  { id: "brand", label: "Merah", color: "#BF3131" },
  { id: "peach", label: "Persik", color: "#F7C9A9" },
  { id: "butter", label: "Kuning", color: "#F7E2A3" },
  { id: "sage", label: "Sage", color: "#CBD9C4" },
  { id: "sky", label: "Langit", color: "#CBE4F5" },
  { id: "navy", label: "Navy", color: "#24304D" },
] as const;

export function plainBackgroundId(presetId: string): string {
  return `plain:${presetId}`;
}

export function isBackgroundActive(backgroundId: string): boolean {
  return backgroundId !== ORIGINAL_BACKGROUND_ID;
}

export function isFrameThemeBackground(backgroundId: string): boolean {
  return backgroundId === FRAME_THEME_BACKGROUND_ID;
}

export function plainBackgroundFromId(
  backgroundId: string,
): PlainBackgroundPreset | null {
  if (!backgroundId.startsWith("plain:")) return null;
  const presetId = backgroundId.slice("plain:".length);
  return PLAIN_BACKGROUNDS.find((item) => item.id === presetId) ?? null;
}

export function uploadedBackgroundId(id: number | string): string {
  return `${UPLOADED_BACKGROUND_PREFIX}${id}`;
}

export function uploadedBackgroundNumericId(
  backgroundId: string,
): number | null {
  if (!backgroundId.startsWith(UPLOADED_BACKGROUND_PREFIX)) return null;
  const id = Number(backgroundId.slice(UPLOADED_BACKGROUND_PREFIX.length));
  return Number.isInteger(id) && id > 0 ? id : null;
}

export function uploadedBackgroundFromId(
  backgroundId: string,
  backgrounds: BoothBackground[] = [],
): BoothBackground | null {
  const id = uploadedBackgroundNumericId(backgroundId);
  if (id === null) return null;
  return backgrounds.find((item) => item.id === id) ?? null;
}

export function uploadedBackgroundImageUrl(
  backgroundId: string,
  backgrounds: BoothBackground[] = [],
): string | null {
  return uploadedBackgroundFromId(backgroundId, backgrounds)?.imageUrl ?? null;
}

export function backgroundLabel(
  backgroundId: string,
  backgrounds: BoothBackground[] = [],
): string {
  if (!isBackgroundActive(backgroundId)) return "Asli";
  if (isFrameThemeBackground(backgroundId)) return "Tema frame";
  const uploaded = uploadedBackgroundFromId(backgroundId, backgrounds);
  if (uploaded) return uploaded.name;
  if (uploadedBackgroundNumericId(backgroundId) !== null) {
    return "Latar unggahan";
  }
  return plainBackgroundFromId(backgroundId)?.label ?? "Latar polos";
}

type RgbColor = { r: number; g: number; b: number };

export type FrameThemePalette = {
  base: string;
  soft: string;
  accent: string;
  secondary: string;
  deep: string;
};

const FALLBACK_PALETTES: FrameThemePalette[] = [
  {
    base: "#FDF1E4",
    soft: "#F6D7C4",
    accent: "#BF3131",
    secondary: "#F27059",
    deep: "#6E1717",
  },
  {
    base: "#F8ECF3",
    soft: "#EDD1E3",
    accent: "#A8447A",
    secondary: "#E58BB5",
    deep: "#551A3B",
  },
  {
    base: "#EAF3EE",
    soft: "#CDE2D5",
    accent: "#3E7C5A",
    secondary: "#7BB896",
    deep: "#1D3F2D",
  },
  {
    base: "#EAF2F8",
    soft: "#CDDFEE",
    accent: "#3B6C9A",
    secondary: "#75A9D2",
    deep: "#1E3952",
  },
  {
    base: "#FBF0D8",
    soft: "#F1DAA4",
    accent: "#B9811F",
    secondary: "#DFB15B",
    deep: "#5D3D0B",
  },
];

function clampChannel(value: number): number {
  return Math.min(255, Math.max(0, Math.round(value)));
}

function parseColor(value: string): RgbColor {
  const hex = value.trim().replace("#", "");
  if (hex.length === 6) {
    const r = Number.parseInt(hex.slice(0, 2), 16);
    const g = Number.parseInt(hex.slice(2, 4), 16);
    const b = Number.parseInt(hex.slice(4, 6), 16);
    if (![r, g, b].some((channel) => Number.isNaN(channel))) {
      return { r, g, b };
    }
  }
  return { r: 191, g: 49, b: 49 };
}

function toHex({ r, g, b }: RgbColor): string {
  const channel = (value: number) =>
    clampChannel(value).toString(16).padStart(2, "0");
  return `#${channel(r)}${channel(g)}${channel(b)}`.toUpperCase();
}

function mixColors(from: string, to: string, amount: number): string {
  const a = parseColor(from);
  const b = parseColor(to);
  const t = Math.min(1, Math.max(0, amount));
  return toHex({
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  });
}

function rgba(color: string, alpha: number): string {
  const { r, g, b } = parseColor(color);
  return `rgba(${r}, ${g}, ${b}, ${Math.min(1, Math.max(0, alpha))})`;
}

function luminance({ r, g, b }: RgbColor): number {
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function colorDistance(a: RgbColor, b: RgbColor): number {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function saturation({ r, g, b }: RgbColor): number {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max <= 0 ? 0 : (max - min) / max;
}

function hashName(name: string): number {
  let hash = 0;
  for (let index = 0; index < name.length; index += 1) {
    hash = (hash * 31 + name.charCodeAt(index)) >>> 0;
  }
  return hash;
}

export function fallbackFramePalette(name: string): FrameThemePalette {
  return FALLBACK_PALETTES[hashName(name) % FALLBACK_PALETTES.length];
}

type PaletteBucket = {
  r: number;
  g: number;
  b: number;
  count: number;
  saturation: number;
};

function extractPaletteFromImage(image: HTMLImageElement): FrameThemePalette {
  const sourceWidth = image.naturalWidth || image.width;
  const sourceHeight = image.naturalHeight || image.height;
  if (sourceWidth <= 0 || sourceHeight <= 0) {
    throw new Error("Gambar frame tidak valid.");
  }
  const scale = Math.min(1, 96 / Math.max(sourceWidth, sourceHeight));
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    throw new Error("Canvas tidak tersedia.");
  }
  ctx.drawImage(image, 0, 0, width, height);
  const pixels = ctx.getImageData(0, 0, width, height).data;

  const buckets = new Map<number, PaletteBucket>();
  for (let offset = 0; offset < pixels.length; offset += 4) {
    const alpha = pixels[offset + 3];
    if (alpha < 140) continue;
    const r = pixels[offset];
    const g = pixels[offset + 1];
    const b = pixels[offset + 2];
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const current = buckets.get(key);
    if (current) {
      current.r += r;
      current.g += g;
      current.b += b;
      current.count += 1;
    } else {
      buckets.set(key, {
        r,
        g,
        b,
        count: 1,
        saturation: saturation({ r, g, b }),
      });
    }
  }

  if (buckets.size === 0) {
    throw new Error("Frame tidak memiliki piksel berwarna.");
  }

  const colors = Array.from(buckets.values()).map((bucket) => {
    const color = {
      r: bucket.r / bucket.count,
      g: bucket.g / bucket.count,
      b: bucket.b / bucket.count,
    };
    const sat = saturation(color);
    return {
      color,
      count: bucket.count,
      saturation: sat,
      score: bucket.count * (0.35 + sat * sat * 1.9),
    };
  });

  const dominant = [...colors].sort((a, b) => b.count - a.count)[0];
  const saturated = colors.filter(
    (item) =>
      item.saturation >= 0.18 &&
      item.count >= 2 &&
      luminance(item.color) > 0.12 &&
      luminance(item.color) < 0.9,
  );
  const accentPool = saturated.length > 0 ? saturated : colors;
  const accent =
    [...accentPool].sort((a, b) => b.score - a.score)[0] ?? dominant;

  const secondary =
    [...colors]
      .filter(
        (item) =>
          colorDistance(item.color, accent.color) > 72 &&
          item.saturation >= 0.14,
      )
      .sort((a, b) => b.score - a.score)[0] ??
    [...colors]
      .filter((item) => colorDistance(item.color, accent.color) > 72)
      .sort((a, b) => b.count - a.count)[0] ??
    accent;

  const dominantHex = toHex(dominant.color);
  const accentHex = toHex(accent.color);
  let base = mixColors(dominantHex, "#FFFBF3", 0.84);
  if (luminance(parseColor(base)) < 0.82) {
    base = mixColors(base, "#FFFFFF", 0.45);
  }
  const soft = mixColors(accentHex, "#FFF7EF", 0.68);
  const deep = mixColors(accentHex, "#210909", 0.58);

  return {
    base,
    soft,
    accent: accentHex,
    secondary: toHex(secondary.color),
    deep,
  };
}

const paletteCache = new Map<string, Promise<FrameThemePalette>>();

/** Palet tema frame diambil dari warna overlay PNG frame (di-cache per URL). */
export function getFrameThemePalette(
  frame: BackgroundFrameContext,
): Promise<FrameThemePalette> {
  const key = `${frame.imageUrl ?? ""}|${frame.name}`;
  const cached = paletteCache.get(key);
  if (cached) return cached;

  const promise = (async () => {
    if (!frame.imageUrl) {
      return fallbackFramePalette(frame.name);
    }
    try {
      const { image, objectUrl } = await loadImageFromUrl(frame.imageUrl);
      try {
        return extractPaletteFromImage(image);
      } finally {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      }
    } catch {
      return fallbackFramePalette(frame.name);
    }
  })();

  paletteCache.set(key, promise);
  if (paletteCache.size > 24) {
    const oldest = paletteCache.keys().next().value;
    if (oldest && oldest !== key) paletteCache.delete(oldest);
  }
  return promise;
}

export function frameThemeSwatchGradient(palette: FrameThemePalette): string {
  return `linear-gradient(135deg, ${palette.base} 0%, ${palette.soft} 48%, ${palette.accent} 100%)`;
}

export type BackgroundFrameContext = {
  imageUrl: string | null;
  name: string;
};

function drawPlainBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, width, height);

  /* Sedikit pencahayaan studio supaya latar polos tidak terlihat datar. */
  const glow = ctx.createRadialGradient(
    width * 0.5,
    height * 0.28,
    0,
    width * 0.5,
    height * 0.28,
    Math.max(width, height) * 0.75,
  );
  glow.addColorStop(0, "rgba(255, 255, 255, 0.22)");
  glow.addColorStop(0.55, "rgba(255, 255, 255, 0.04)");
  glow.addColorStop(1, "rgba(0, 0, 0, 0.10)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
}

function drawFrameThemeBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  palette: FrameThemePalette,
): void {
  const base = ctx.createLinearGradient(0, 0, width, height);
  base.addColorStop(0, palette.base);
  base.addColorStop(0.52, palette.soft);
  base.addColorStop(1, palette.base);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);

  const glow = ctx.createRadialGradient(
    width * 0.5,
    height * 0.4,
    0,
    width * 0.5,
    height * 0.4,
    Math.max(width, height) * 0.68,
  );
  glow.addColorStop(0, rgba(palette.accent, 0.28));
  glow.addColorStop(0.55, rgba(palette.secondary, 0.1));
  glow.addColorStop(1, rgba(palette.accent, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  /* Bokeh lembut dengan warna aksen frame, posisi tetap agar hasil konsisten. */
  const minSide = Math.min(width, height);
  const bokeh = [
    { x: 0.12, y: 0.18, r: 0.2, color: palette.accent, a: 0.16 },
    { x: 0.88, y: 0.22, r: 0.25, color: palette.secondary, a: 0.18 },
    { x: 0.2, y: 0.82, r: 0.28, color: palette.secondary, a: 0.12 },
    { x: 0.78, y: 0.78, r: 0.2, color: palette.accent, a: 0.14 },
    { x: 0.5, y: 0.08, r: 0.16, color: palette.secondary, a: 0.12 },
  ];
  for (const circle of bokeh) {
    const cx = width * circle.x;
    const cy = height * circle.y;
    const radius = minSide * circle.r;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    g.addColorStop(0, rgba(circle.color, circle.a));
    g.addColorStop(0.6, rgba(circle.color, circle.a * 0.35));
    g.addColorStop(1, rgba(circle.color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
  }

  const depth = ctx.createLinearGradient(0, height * 0.55, 0, height);
  depth.addColorStop(0, rgba(palette.deep, 0));
  depth.addColorStop(1, rgba(palette.deep, 0.22));
  ctx.fillStyle = depth;
  ctx.fillRect(0, 0, width, height);
}

const MAX_BACKGROUND_IMAGE_CACHE = 12;
/* Gambar latar (mis. unggahan admin) di-cache setelah didekode supaya
 * mengganti latar beberapa foto tidak mengunduh & mendekode berulang kali. */
const backgroundImageCache = new Map<string, Promise<HTMLImageElement>>();

function loadBackgroundImage(imageUrl: string): Promise<HTMLImageElement> {
  const cached = backgroundImageCache.get(imageUrl);
  if (cached) return cached;

  const promise = (async () => {
    const { image, objectUrl } = await loadImageFromUrl(imageUrl);
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    return image;
  })();
  backgroundImageCache.set(imageUrl, promise);
  if (backgroundImageCache.size > MAX_BACKGROUND_IMAGE_CACHE) {
    const oldest = backgroundImageCache.keys().next().value;
    if (oldest && oldest !== imageUrl) backgroundImageCache.delete(oldest);
  }
  promise.catch(() => {
    if (backgroundImageCache.get(imageUrl) === promise) {
      backgroundImageCache.delete(imageUrl);
    }
  });
  return promise;
}

async function drawImageBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  imageUrl: string,
): Promise<void> {
  const image = await loadBackgroundImage(imageUrl);
  const sourceWidth = image.naturalWidth || image.width;
  const sourceHeight = image.naturalHeight || image.height;
  if (sourceWidth <= 0 || sourceHeight <= 0) {
    throw new Error("Gambar latar tidak valid.");
  }
  /* Tutup penuh area foto (object-fit: cover) dengan titik tengah. */
  const scale = Math.max(width / sourceWidth, height / sourceHeight);
  const drawWidth = sourceWidth * scale;
  const drawHeight = sourceHeight * scale;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    image,
    (width - drawWidth) / 2,
    (height - drawHeight) / 2,
    drawWidth,
    drawHeight,
  );
}

async function drawBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  backgroundId: string,
  frame: BackgroundFrameContext,
  backgroundImageUrl?: string | null,
): Promise<void> {
  if (isFrameThemeBackground(backgroundId)) {
    const palette = await getFrameThemePalette(frame);
    drawFrameThemeBackground(ctx, width, height, palette);
    return;
  }
  if (uploadedBackgroundNumericId(backgroundId) !== null) {
    if (!backgroundImageUrl) {
      throw new Error("Gambar latar tidak ditemukan.");
    }
    await drawImageBackground(ctx, width, height, backgroundImageUrl);
    return;
  }
  const preset = plainBackgroundFromId(backgroundId);
  if (preset) {
    drawPlainBackground(ctx, width, height, preset.color);
    return;
  }
  ctx.fillStyle = "#FEF3E2";
  ctx.fillRect(0, 0, width, height);
}

/* Jangan turunkan resolusi foto kamera (maks 2560px) saat menghapus latar;
 * hanya batasi foto ekstrem agar memori perangkat tetap aman. */
const MAX_MATTE_DIMENSION = 2560;
const MAX_MATTE_CACHE = 10;
/* Cache potongan transparan dalam bentuk Blob PNG (bukan data URL) supaya
 * ganti latar berikutnya tidak menjalankan AI lagi dan hemat memori. */
const matteCache = new Map<string, Promise<Blob>>();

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
        reject(new Error("Gagal membuat gambar."));
      },
      type,
      quality,
    );
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Gagal membaca hasil gambar."));
    reader.readAsDataURL(blob);
  });
}

/** Ambil Blob dari data URL secara langsung tanpa encode ulang lewat canvas. */
function dataUrlToBlob(dataUrl: string): Blob {
  const comma = dataUrl.indexOf(",");
  if (!dataUrl.startsWith("data:") || comma === -1) {
    throw new Error("Format foto tidak valid.");
  }
  const header = dataUrl.slice(5, comma);
  const payload = dataUrl.slice(comma + 1);
  const mime = header.split(";")[0] || "image/png";
  if (!header.includes(";base64")) {
    return new Blob([decodeURIComponent(payload)], { type: mime });
  }
  const binary = atob(payload);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function cacheCutout(
  sourceDataUrl: string,
  promise: Promise<Blob>,
): Promise<Blob> {
  matteCache.set(sourceDataUrl, promise);
  if (matteCache.size > MAX_MATTE_CACHE) {
    const oldest = matteCache.keys().next().value;
    if (oldest && oldest !== sourceDataUrl) {
      matteCache.delete(oldest);
    }
  }
  promise.catch(() => {
    if (matteCache.get(sourceDataUrl) === promise) {
      matteCache.delete(sourceDataUrl);
    }
  });
  return promise;
}

async function prepareMatteSource(sourceDataUrl: string): Promise<Blob> {
  const image = await loadImage(sourceDataUrl);
  const sourceWidth = image.naturalWidth || image.width;
  const sourceHeight = image.naturalHeight || image.height;
  if (sourceWidth <= 0 || sourceHeight <= 0) {
    throw new Error("Ukuran foto tidak valid.");
  }
  const scale = Math.min(
    1,
    MAX_MATTE_DIMENSION / Math.max(sourceWidth, sourceHeight),
  );
  if (scale >= 1) {
    /* AI bisa membaca JPEG/PNG/WebP langsung; tidak perlu encode ulang. */
    return dataUrlToBlob(sourceDataUrl);
  }
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas tidak tersedia.");
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, width, height);
  return canvasToBlob(canvas, "image/png");
}

function canvasFromImageData(imageData: ImageData): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = imageData.width;
  canvas.height = imageData.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas tidak tersedia.");
  }
  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

export type BackgroundProgress = (percent: number, message: string) => void;

/**
 * Hapus latar foto dengan model AI di browser dan kembalikan PNG transparan
 * (data URL). Hasil disimpan per foto agar ganti latar berikutnya instan
 * tanpa menjalankan model AI lagi.
 */
export async function createPhotoCutout(
  sourceDataUrl: string,
  onProgress?: BackgroundProgress,
): Promise<string> {
  let promise = matteCache.get(sourceDataUrl);
  if (!promise) {
    promise = (async () => {
      const sourceBlob = await prepareMatteSource(sourceDataUrl);
      const cutout = await removePhotoBackgroundWithAi(sourceBlob, onProgress);
      const canvas = canvasFromImageData(cutout);
      return canvasToBlob(canvas, "image/png");
    })();
    cacheCutout(sourceDataUrl, promise);
  }
  return blobToDataUrl(await promise);
}

async function composeCutoutSource(
  cutout: CanvasImageSource,
  width: number,
  height: number,
  backgroundId: string,
  frame: BackgroundFrameContext,
  backgroundImageUrl?: string | null,
  onProgress?: BackgroundProgress,
): Promise<string> {
  if (width <= 0 || height <= 0) {
    throw new Error("Ukuran cutout tidak valid.");
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas tidak tersedia.");
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  await drawBackground(
    ctx,
    width,
    height,
    backgroundId,
    frame,
    backgroundImageUrl,
  );
  ctx.drawImage(cutout, 0, 0, width, height);
  onProgress?.(98, "Menyimpan hasil latar…");
  /* JPEG kualitas tinggi menjaga ketajaman tanpa membengkakkan state foto. */
  const resultBlob = await canvasToBlob(canvas, "image/jpeg", 0.96);
  const dataUrl = await blobToDataUrl(resultBlob);
  onProgress?.(100, "Latar selesai.");
  return dataUrl;
}

/**
 * Gabungkan cutout transparan dengan latar pilihan (polos / tema frame).
 * Hasil akhir berupa JPEG data URL agar ringan disimpan di state booth.
 */
export async function composePhotoWithBackground(
  cutoutDataUrl: string,
  backgroundId: string,
  frame: BackgroundFrameContext,
  backgroundImageUrl?: string | null,
): Promise<string> {
  const cutout = await loadImage(cutoutDataUrl);
  const width = cutout.naturalWidth || cutout.width;
  const height = cutout.naturalHeight || cutout.height;
  return composeCutoutSource(
    cutout,
    width,
    height,
    backgroundId,
    frame,
    backgroundImageUrl,
  );
}

/** Hapus latar foto lalu komposit ke latar pilihan dalam satu panggilan. */
export async function replacePhotoBackground(
  sourceDataUrl: string,
  backgroundId: string,
  frame: BackgroundFrameContext,
  onProgress?: BackgroundProgress,
  backgroundImageUrl?: string | null,
): Promise<string> {
  if (!isBackgroundActive(backgroundId)) return sourceDataUrl;

  const cached = matteCache.get(sourceDataUrl);
  if (cached) {
    const blob = await cached;
    const { image, objectUrl } = await loadImageFromBlob(blob);
    try {
      const width = image.naturalWidth || image.width;
      const height = image.naturalHeight || image.height;
      return await composeCutoutSource(
        image,
        width,
        height,
        backgroundId,
        frame,
        backgroundImageUrl,
        onProgress,
      );
    } finally {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    }
  }

  /* Cache miss: jalankan AI langsung dari foto sumber tanpa encode ulang awal,
   * lalu komposit dari canvas hasil refine tanpa decode PNG perantara. */
  const sourceBlob = await prepareMatteSource(sourceDataUrl);
  const cutoutImageData = await removePhotoBackgroundWithAi(
    sourceBlob,
    onProgress,
  );
  const cutoutCanvas = canvasFromImageData(cutoutImageData);
  const blobPromise = cacheCutout(
    sourceDataUrl,
    canvasToBlob(cutoutCanvas, "image/png"),
  );
  /* Pastikan error encode cache tertangani tanpa menggagalkan komposit. */
  void blobPromise.catch(() => undefined);
  return composeCutoutSource(
    cutoutCanvas,
    cutoutCanvas.width,
    cutoutCanvas.height,
    backgroundId,
    frame,
    backgroundImageUrl,
    onProgress,
  );
}

/** Mulai muat model AI lebih awal (dipanggil saat tab Latar dibuka). */
export function preloadPhotoBackgroundModel(): Promise<void> {
  return preloadBackgroundModel().catch(() => undefined);
}

export function clearPhotoCutoutCache(sourceDataUrl?: string): void {
  if (sourceDataUrl) {
    matteCache.delete(sourceDataUrl);
    return;
  }
  matteCache.clear();
}
