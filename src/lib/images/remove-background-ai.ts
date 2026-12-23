"use client";

import type { AlphaImageData } from "@/lib/frames/types";
import { detectSlots, hasTransparentPixels } from "@/lib/frames/detect-slots";
import { findSlotShapes } from "@/lib/frames/slot-shapes";
import {
  getImageData,
  imageDataToPngBlob,
  loadImageFromBlob,
} from "@/lib/frames/image";

export type BackgroundRemovalProgress = (percent: number, message: string) => void;

type ImglyModule = typeof import("@imgly/background-removal");

let modulePromise: Promise<ImglyModule> | null = null;

function loadImgly(): Promise<ImglyModule> {
  if (!modulePromise) {
    modulePromise = import("@imgly/background-removal").catch((error) => {
      modulePromise = null;
      throw error;
    });
  }
  return modulePromise;
}

const AI_MODEL = "isnet_fp16" as const;

/**
 * Konfigurasi dasar model. Bentuk objek dijaga sama dengan panggilan
 * `removeBackground` agar memoize internal library (kunci JSON.stringify)
 * cocok saat model sudah di-preload lebih dulu.
 */
const AI_BASE_CONFIG = {
  model: AI_MODEL,
  output: { format: "image/png" as const, quality: 1 },
};

const AI_FETCH_ARGS = { cache: "force-cache" as const };

let activeRawProgress:
  | ((key: string, current: number, total: number) => void)
  | null = null;

/* Satu fungsi progress bersama; library menyimpan config dari pemanggilan
 * pertama (saat preload) sehingga callback harus dirutekan lewat variabel ini
 * agar progress tiap pemanggilan berikutnya tetap jalan. */
function dispatchAiProgress(key: string, current: number, total: number): void {
  activeRawProgress?.(key, current, total);
}

const AI_RUN_CONFIG = {
  ...AI_BASE_CONFIG,
  fetchArgs: AI_FETCH_ARGS,
  progress: dispatchAiProgress,
};

/**
 * Mulai unduh model + WASM lebih awal saat tab Latar dibuka supaya klik latar
 * pertama tidak menunggu unduhan dari nol. Error diabaikan; panggilan
 * berikutnya akan mencoba lagi.
 */
let preloadPromise: Promise<void> | null = null;
export function preloadBackgroundModel(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (!preloadPromise) {
    preloadPromise = loadImgly()
      .then(({ preload }) => preload(AI_RUN_CONFIG))
      .catch((error) => {
        preloadPromise = null;
        throw error;
      });
  }
  return preloadPromise;
}

function runAiWithProgress<T>(
  onProgress: BackgroundRemovalProgress | undefined,
  run: (progress: typeof dispatchAiProgress) => Promise<T>,
): Promise<T> {
  const handler = onProgress
    ? (key: string, current: number, total: number) => {
        const mapped = mapAiProgress(key, current, total);
        if (mapped) onProgress(mapped.percent, mapped.text);
      }
    : null;
  const previous = activeRawProgress;
  activeRawProgress = handler;
  return run(dispatchAiProgress).finally(() => {
    activeRawProgress = previous;
  });
}

function mapAiProgress(
  key: string,
  current: number,
  total: number,
): { percent: number; text: string } | null {
  if (!Number.isFinite(total) || total <= 0) return null;
  const ratio = Math.min(1, Math.max(0, current / total));
  if (key.startsWith("fetch")) {
    return {
      percent: 6 + Math.round(ratio * 34),
      text: "Mengunduh model AI…",
    };
  }
  return {
    percent: 40 + Math.round(ratio * 42),
    text: "Menghapus latar dengan AI…",
  };
}

/**
 * Menghapus latar gambar memakai model AI di browser (ISNET via
 * @imgly/background-removal). Model dan WASM diunduh sekali dari CDN, lalu
 * di-cache oleh browser. Tidak butuh API key atau server.
 */
export async function removeImageBackgroundWithAi(
  source: Blob,
  onProgress?: BackgroundRemovalProgress,
): Promise<Blob> {
  if (typeof window === "undefined") {
    throw new Error("Hapus latar AI hanya bisa dijalankan di browser.");
  }

  onProgress?.(0, "Menyiapkan model AI…");
  const { removeBackground } = await loadImgly();

  const result = await runAiWithProgress(onProgress, () =>
    removeBackground(source, AI_RUN_CONFIG),
  );

  onProgress?.(100, "Latar selesai dihapus.");
  return result;
}

type PixelImageData = {
  data: Uint8ClampedArray | Uint8Array;
  width: number;
  height: number;
};

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

/** Box filter O(N) dengan piksel tepi di-clamp (replikasi). */
function boxFilter(
  src: Float32Array,
  dst: Float32Array,
  temp: Float32Array,
  width: number,
  height: number,
  radius: number,
): void {
  const windowSize = radius * 2 + 1;
  const invWindow = 1 / windowSize;

  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    let sum = 0;
    for (let k = -radius; k <= radius; k += 1) {
      const x = k < 0 ? 0 : k >= width ? width - 1 : k;
      sum += src[row + x];
    }
    for (let x = 0; x < width; x += 1) {
      temp[row + x] = sum * invWindow;
      const removeX = x - radius;
      const addX = x + radius + 1;
      const removeClamped = removeX < 0 ? 0 : removeX;
      const addClamped = addX >= width ? width - 1 : addX;
      sum += src[row + addClamped] - src[row + removeClamped];
    }
  }

  for (let x = 0; x < width; x += 1) {
    let sum = 0;
    for (let k = -radius; k <= radius; k += 1) {
      const y = k < 0 ? 0 : k >= height ? height - 1 : k;
      sum += temp[y * width + x];
    }
    for (let y = 0; y < height; y += 1) {
      dst[y * width + x] = sum * invWindow;
      const removeY = y - radius;
      const addY = y + radius + 1;
      const removeClamped = removeY < 0 ? 0 : removeY;
      const addClamped = addY >= height ? height - 1 : addY;
      sum += temp[addClamped * width + x] - temp[removeClamped * width + x];
    }
  }
}

/**
 * Guided filter pada kanal alpha memakai citra asli sebagai pemandu.
 * Tujuannya menyelaraskan tepi potongan AI dengan tepi objek yang
 * sebenarnya (rambut, bahu, aksesori) agar tidak ada halo atau tepi kabur.
 */
function refineAlphaWithGuidedFilter(
  imageData: PixelImageData,
  alpha: Float32Array,
  radius: number,
  epsilon: number,
): void {
  const { width, height } = imageData;
  const pixelCount = width * height;
  const luma = new Float32Array(pixelCount);

  for (let i = 0, offset = 0; i < pixelCount; i += 1, offset += 4) {
    const r = imageData.data[offset] / 255;
    const g = imageData.data[offset + 1] / 255;
    const b = imageData.data[offset + 2] / 255;
    luma[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  const meanLuma = new Float32Array(pixelCount);
  const meanAlpha = new Float32Array(pixelCount);
  const corrLuma = new Float32Array(pixelCount);
  const corrAlpha = new Float32Array(pixelCount);
  const temp = new Float32Array(pixelCount);

  boxFilter(luma, meanLuma, temp, width, height, radius);
  boxFilter(alpha, meanAlpha, temp, width, height, radius);

  for (let i = 0; i < pixelCount; i += 1) {
    corrLuma[i] = luma[i] * luma[i];
    corrAlpha[i] = luma[i] * alpha[i];
  }
  boxFilter(corrLuma, corrLuma, temp, width, height, radius);
  boxFilter(corrAlpha, corrAlpha, temp, width, height, radius);

  /* a dan b dari model linear lokal q = a * I + b. */
  for (let i = 0; i < pixelCount; i += 1) {
    const meanI = meanLuma[i];
    const meanP = meanAlpha[i];
    const variance = Math.max(0, corrLuma[i] - meanI * meanI);
    const covariance = corrAlpha[i] - meanI * meanP;
    const a = covariance / (variance + epsilon);
    corrLuma[i] = a;
    corrAlpha[i] = meanP - a * meanI;
  }

  /* Rata-rata a dan b di tiap jendela lalu terapkan ke citra pemandu. */
  boxFilter(corrLuma, meanLuma, temp, width, height, radius);
  boxFilter(corrAlpha, meanAlpha, temp, width, height, radius);
  for (let i = 0; i < pixelCount; i += 1) {
    const filtered = meanLuma[i] * luma[i] + meanAlpha[i];
    alpha[i] = filtered;
  }
}

/**
 * Fokuskan hasil AI ke subjek utama: komponen foreground terbesar dipertahankan,
 * komponen lain yang jauh lebih kecil (orang/objek latar atau bercak sisa)
 * dibuang. Komponen berukuran sepadan tetap disimpan agar foto grup tidak
 * terpotong.
 */
function keepMainForegroundComponents(
  alpha: Float32Array,
  width: number,
  height: number,
  queue: Int32Array,
): void {
  const pixelCount = width * height;
  const threshold = 0.04;
  const labels = new Int32Array(pixelCount);
  const sizes: number[] = [0];
  let componentCount = 0;
  let largest = 0;

  for (let start = 0; start < pixelCount; start += 1) {
    if (labels[start] !== 0 || alpha[start] < threshold) continue;
    componentCount += 1;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    labels[start] = componentCount;

    while (head < tail) {
      const index = queue[head++];
      const x = index % width;
      const y = (index / width) | 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;
          const neighbor = ny * width + nx;
          if (labels[neighbor] !== 0 || alpha[neighbor] < threshold) {
            continue;
          }
          labels[neighbor] = componentCount;
          queue[tail++] = neighbor;
        }
      }
    }

    sizes[componentCount] = tail;
    if (tail > largest) largest = tail;
  }

  if (componentCount <= 1) return;

  const minArea = Math.max(64, Math.round(pixelCount * 0.00025));
  const keepCutoff = Math.max(minArea, Math.round(largest * 0.15));
  for (let i = 0; i < pixelCount; i += 1) {
    const label = labels[i];
    if (label !== 0 && sizes[label] < keepCutoff) {
      alpha[i] = 0;
    }
  }
}

/**
 * Estimasi warna foreground untuk piksel tepi / semi transparan dengan
 * menyebarkan warna dari area inti objek terdekat (multi-source BFS).
 * Ini menghilangkan warna latar lama yang menempel di pinggiran rambut/baju
 * sehingga tidak muncul halo saat dipasang di latar baru.
 */
function decontaminateForegroundColors(
  imageData: PixelImageData,
  alpha: Float32Array,
  queue: Int32Array,
): void {
  const { data, width, height } = imageData;
  const pixelCount = width * height;
  if (pixelCount === 0) return;

  let coreThreshold = 0.92;
  let coreCount = 0;
  for (let i = 0; i < pixelCount; i += 1) {
    if (alpha[i] >= coreThreshold) coreCount += 1;
  }
  if (coreCount === 0) {
    coreThreshold = 0.6;
    for (let i = 0; i < pixelCount; i += 1) {
      if (alpha[i] >= coreThreshold) coreCount += 1;
    }
  }
  if (coreCount === 0) return;

  const filled = new Uint8Array(pixelCount);
  let head = 0;
  let tail = 0;
  /* Hanya piksel inti di batas objek yang jadi sumber warna, supaya BFS tidak
   * menyapu seluruh badan objek (jauh lebih cepat untuk foto resolusi tinggi). */
  for (let i = 0; i < pixelCount; i += 1) {
    if (alpha[i] >= coreThreshold) {
      filled[i] = 1;
    }
  }
  for (let i = 0; i < pixelCount; i += 1) {
    if (alpha[i] < coreThreshold) continue;
    const x = i % width;
    const y = (i / width) | 0;
    let touchesEdge = false;
    if (x > 0) {
      const a = alpha[i - 1];
      if (a >= 0.02 && a < coreThreshold) touchesEdge = true;
    }
    if (!touchesEdge && x + 1 < width) {
      const a = alpha[i + 1];
      if (a >= 0.02 && a < coreThreshold) touchesEdge = true;
    }
    if (!touchesEdge && y > 0) {
      const a = alpha[i - width];
      if (a >= 0.02 && a < coreThreshold) touchesEdge = true;
    }
    if (!touchesEdge && y + 1 < height) {
      const a = alpha[i + width];
      if (a >= 0.02 && a < coreThreshold) touchesEdge = true;
    }
    if (touchesEdge) {
      queue[tail++] = i;
    }
  }

  while (head < tail) {
    const index = queue[head++];
    const x = index % width;
    const y = (index / width) | 0;
    const offset = index * 4;
    const r = data[offset];
    const g = data[offset + 1];
    const b = data[offset + 2];

    for (let dy = -1; dy <= 1; dy += 1) {
      const ny = y + dy;
      if (ny < 0 || ny >= height) continue;
      for (let dx = -1; dx <= 1; dx += 1) {
        if (dx === 0 && dy === 0) continue;
        const nx = x + dx;
        if (nx < 0 || nx >= width) continue;
        const neighbor = ny * width + nx;
        if (filled[neighbor] || alpha[neighbor] < 0.02) continue;
        filled[neighbor] = 1;
        const neighborOffset = neighbor * 4;
        data[neighborOffset] = r;
        data[neighborOffset + 1] = g;
        data[neighborOffset + 2] = b;
        queue[tail++] = neighbor;
      }
    }
  }
}

/**
 * Perbaiki hasil mentah AI: selaraskan tepi dengan guided filter, buang
 * bercak kecil, dan bersihkan warna pinggiran dari sisa latar lama.
 * Mengubah `imageData.data` secara in-place agar hemat memori.
 */
export function refineCutoutImageData<T extends PixelImageData>(
  imageData: T,
): T {
  const { width, height } = imageData;
  const pixelCount = width * height;
  if (pixelCount === 0) return imageData;

  const alpha = new Float32Array(pixelCount);
  for (let i = 0, offset = 3; i < pixelCount; i += 1, offset += 4) {
    alpha[i] = imageData.data[offset] / 255;
  }

  /* Radius mengikuti resolusi agar efek perapian sama di berbagai ukuran. */
  const radius = Math.max(2, Math.min(3, Math.round(Math.max(width, height) / 1024)));
  refineAlphaWithGuidedFilter(imageData, alpha, radius, 0.0005);

  for (let i = 0; i < pixelCount; i += 1) {
    /* Sedikit regangkan kontras alpha untuk membuang kabut tipis dan
     * memadatkan area inti, tanpa menghilangkan helai rambut transparan. */
    alpha[i] = clamp01((clamp01(alpha[i]) - 0.035) / 0.93);
  }

  const queue = new Int32Array(pixelCount);
  keepMainForegroundComponents(alpha, width, height, queue);
  decontaminateForegroundColors(imageData, alpha, queue);

  for (let i = 0, offset = 3; i < pixelCount; i += 1, offset += 4) {
    imageData.data[offset] = Math.round(clamp01(alpha[i]) * 255);
  }
  return imageData;
}

/**
 * Versi khusus foto booth: hapus latar dengan AI lalu rapikan potongannya
 * (tepian lebih bersih, tanpa halo warna latar lama). Mengembalikan ImageData
 * transparan resolusi penuh agar pemanggil bisa langsung mengomposit tanpa
 * encode/decode PNG tambahan.
 */
export async function removePhotoBackgroundWithAi(
  source: Blob,
  onProgress?: BackgroundRemovalProgress,
): Promise<ImageData> {
  if (typeof window === "undefined") {
    throw new Error("Hapus latar AI hanya bisa dijalankan di browser.");
  }

  onProgress?.(0, "Menyiapkan model AI…");
  const { removeBackground } = await loadImgly();
  const resultBlob = await runAiWithProgress(onProgress, () =>
    removeBackground(source, AI_RUN_CONFIG),
  );

  onProgress?.(84, "Merapikan tepi potongan…");
  const { image, objectUrl } = await loadImageFromBlob(resultBlob);
  try {
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    if (width <= 0 || height <= 0) {
      throw new Error("Ukuran hasil potongan latar tidak valid.");
    }
    const cutout = getImageData(image, width, height) as ImageData;
    refineCutoutImageData(cutout);
    onProgress?.(96, "Potongan latar siap.");
    return cutout;
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

export type OverlayPreparation = {
  blob: Blob;
  /** Jumlah bentuk slot yang dibuat transparan pada proses ini. */
  shapeCount: number;
  /** True bila PNG sudah punya slot transparan sehingga proses dilewati. */
  alreadyHadSlots: boolean;
};

/**
 * Versi untuk overlay frame/flipbook: hanya bentuk slot (kotak, bulat, atau
 * bentuk lain yang mayoritas satu warna) yang dibuat transparan. Latar dan
 * dekorasi lain tetap dipertahankan.
 *
 * Proses dilewati hanya bila PNG sudah punya slot transparan yang nyata.
 * Piksel transparan kecil (mis. sudut/tepi) tidak cukup dianggap slot.
 */
export async function prepareOverlayImage(
  source: Blob,
  onProgress?: BackgroundRemovalProgress,
): Promise<OverlayPreparation> {
  onProgress?.(5, "Membaca gambar…");
  const { image, objectUrl } = await loadImageFromBlob(source);
  try {
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    if (width <= 0 || height <= 0) {
      return { blob: source, shapeCount: 0, alreadyHadSlots: false };
    }
    const imageData = getImageData(image, width, height);
    if (detectSlots(imageData, { minAreaRatio: 0.002 }).length > 0) {
      onProgress?.(100, "Slot transparan sudah ada.");
      return { blob: source, shapeCount: 0, alreadyHadSlots: true };
    }
    onProgress?.(40, "Mendeteksi bentuk slot…");
    const { mask, count } = findSlotShapes(imageData);
    if (count === 0) {
      onProgress?.(100, "Tidak ada bentuk slot yang ditemukan.");
      return { blob: source, shapeCount: 0, alreadyHadSlots: false };
    }
    onProgress?.(75, "Membuat bentuk slot transparan…");
    for (let index = 0; index < mask.length; index += 1) {
      if (mask[index]) {
        imageData.data[index * 4 + 3] = 0;
      }
    }
    const blob = await imageDataToPngBlob(imageData as AlphaImageData);
    onProgress?.(100, "Bentuk slot selesai dibuat transparan.");
    return { blob, shapeCount: count, alreadyHadSlots: false };
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

/** Cek apakah gambar sudah punya piksel transparan (PNG siap pakai). */
export async function imageBlobHasTransparency(source: Blob): Promise<boolean> {
  try {
    const { image, objectUrl } = await loadImageFromBlob(source);
    try {
      const width = image.naturalWidth || image.width;
      const height = image.naturalHeight || image.height;
      if (width <= 0 || height <= 0) {
        return false;
      }
      return hasTransparentPixels(getImageData(image, width, height));
    } finally {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    }
  } catch {
    return false;
  }
}

/**
 * Versi ImageData untuk editor gambar: ubah ke PNG, hapus latar dengan AI,
 * lalu kembalikan ke ImageData dengan ukuran yang sama.
 */
export async function removeImageDataBackgroundWithAi(
  imageData: ImageData,
  onProgress?: BackgroundRemovalProgress,
): Promise<ImageData> {
  const sourceBlob = await imageDataToPngBlob(imageData as AlphaImageData);
  const resultBlob = await removeImageBackgroundWithAi(sourceBlob, onProgress);
  const { image, objectUrl } = await loadImageFromBlob(resultBlob);
  try {
    const width = image.naturalWidth || imageData.width;
    const height = image.naturalHeight || imageData.height;
    const result = getImageData(image, width, height);
    return new ImageData(new Uint8ClampedArray(result.data), width, height);
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}
