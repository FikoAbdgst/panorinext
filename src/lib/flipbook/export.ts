import {
  FLIPBOOK_OVERLAY_PAGE_COUNT,
  FLIPBOOK_PLAYBACK_INTERVAL_MS,
} from "@/lib/constants";
import { FLIPBOOK_BINDING_MARGIN } from "@/lib/flipbook/constants";
import { getCoverSourceRect } from "@/lib/frames/geometry";
import { getSlotRotation } from "@/lib/frames/rotation";
import type { FrameSlot } from "@/lib/frames/types";
import { cutoutMaskRuns } from "@/lib/flipbook/cutout-mask";
import { overlayIndexFor, pageAssetAt } from "@/lib/flipbook/types";
import type {
  FlipbookAsset,
  FlipbookCutout,
  FlipbookFrame,
} from "@/lib/flipbook/types";
import { createZipBlob, type ZipEntry } from "@/lib/flipbook/zip";

/** Halaman flipbook memakai rasio 16:9, sama seperti frame kamera. */
export const FLIPBOOK_PAGE_WIDTH = 1200;
export const FLIPBOOK_PAGE_HEIGHT = 675;
export const FLIPBOOK_PAGE_ASPECT = FLIPBOOK_PAGE_WIDTH / FLIPBOOK_PAGE_HEIGHT;

/** Area isi halaman foto di kanan pita lem kiri. */
function pagePhotoBox(width = FLIPBOOK_PAGE_WIDTH, height = FLIPBOOK_PAGE_HEIGHT) {
  return {
    x: FLIPBOOK_BINDING_MARGIN,
    y: 0,
    w: width - FLIPBOOK_BINDING_MARGIN,
    h: height,
  };
}

const FONT_STACK = '"Poppins", "Segoe UI", system-ui, sans-serif';
const PAPER = "#FFFBF3";
const PAPER_DARK = "#FEF3E2";
const INK = "#2A0A0A";
const MUTED = "#7A5A50";
const RED = "#BF3131";

export type FlipbookMeta = {
  dateLabel: string;
};

export type FlipbookGifOptions = {
  photos: string[];
  meta: FlipbookMeta;
  frame?: FlipbookFrame | null;
  onProgress?: (percentage: number, text: string) => void;
};

/** Overlay PNG yang sudah dimuat ke elemen gambar. */
type LoadedAsset = {
  image: HTMLImageElement;
  width: number;
  height: number;
  slots: FrameSlot[];
  cutouts: FlipbookCutout[];
};

/** Kumpulan overlay satu tipe frame flipbook. */
type LoadedFrameAssets = {
  cover: LoadedAsset | null;
  pages: Array<LoadedAsset | null>;
};

type PageKind = { type: "cover" } | { type: "photo"; index: number };

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function getContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context tidak tersedia");
  }
  return ctx;
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Gagal memuat foto flipbook"));
    image.src = src;
  });
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  width: number,
  height: number,
): void {
  const sourceWidth = image.naturalWidth || image.width;
  const sourceHeight = image.naturalHeight || image.height;
  if (sourceWidth <= 0 || sourceHeight <= 0) {
    return;
  }
  const { sx, sy, sw, sh } = getCoverSourceRect(
    sourceWidth,
    sourceHeight,
    width,
    height,
  );
  ctx.drawImage(image, sx, sy, sw, sh, x, y, width, height);
}

async function loadAsset(
  asset: FlipbookAsset | null | undefined,
): Promise<LoadedAsset | null> {
  if (!asset || !asset.imageUrl) {
    return null;
  }
  const image = await loadImageElement(asset.imageUrl);
  return {
    image,
    width: asset.width > 0 ? asset.width : image.naturalWidth,
    height: asset.height > 0 ? asset.height : image.naturalHeight,
    slots: asset.slots,
    cutouts: asset.cutouts ?? [],
  };
}

/**
 * Mengosongkan area bolong pada kanvas. Dipakai setelah overlay cover
 * digambar supaya area yang ditandai admin menjadi transparan di PNG akhir.
 * Area bermask mengikuti bentuk aslinya lewat kanvas mask, sedangkan cutout
 * lama tanpa mask tetap dikosongkan sebagai kotak.
 */
function clearCutouts(
  ctx: CanvasRenderingContext2D,
  asset: LoadedAsset,
  width: number,
  height: number,
): void {
  if (asset.cutouts.length === 0 || asset.width <= 0 || asset.height <= 0) {
    return;
  }
  const scaleX = width / asset.width;
  const scaleY = height / asset.height;

  const masked = asset.cutouts.filter(
    (cutout) => cutout.mask && cutout.w > 0 && cutout.h > 0,
  );
  if (masked.length > 0) {
    const maskCanvas = createCanvas(asset.width, asset.height);
    const maskCtx = getContext(maskCanvas);
    maskCtx.fillStyle = "#000000";
    for (const cutout of masked) {
      for (const run of cutoutMaskRuns(cutout)) {
        maskCtx.fillRect(run.x, run.y, run.w, 1);
      }
    }

    ctx.save();
    ctx.globalCompositeOperation = "destination-out";
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(maskCanvas, 0, 0, width, height);
    ctx.restore();
  }

  for (const cutout of asset.cutouts) {
    if (cutout.mask || cutout.w <= 0 || cutout.h <= 0) {
      continue;
    }
    const cutoutWidth = cutout.w * scaleX;
    const cutoutHeight = cutout.h * scaleY;
    const centerX = (cutout.x + cutout.w / 2) * scaleX;
    const centerY = (cutout.y + cutout.h / 2) * scaleY;
    const rotation = getSlotRotation(cutout);

    ctx.save();
    ctx.translate(centerX, centerY);
    if (rotation) {
      ctx.rotate((rotation * Math.PI) / 180);
    }
    ctx.clearRect(
      -cutoutWidth / 2,
      -cutoutHeight / 2,
      cutoutWidth,
      cutoutHeight,
    );
    ctx.restore();
  }
}

async function loadFrameAssets(
  frame: FlipbookFrame | null | undefined,
): Promise<LoadedFrameAssets | null> {
  if (!frame) {
    return null;
  }
  const [cover, pages] = await Promise.all([
    loadAsset(frame.cover),
    Promise.all(frame.pages.map((asset) => loadAsset(asset))),
  ]);
  return { cover, pages };
}

/**
 * Menggambar foto ke dalam kotak halaman memakai overlay PNG katalog.
 *
 * Overlay diskalakan agar pas (contain) di dalam kotak, lalu foto yang sama
 * mengisi seluruh slot frame. Bagian transparan overlay menampilkan foto,
 * bagian opaque menutupinya seperti photostrip.
 */
function drawFramedPhoto(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  frame: LoadedAsset,
  box: { x: number; y: number; w: number; h: number },
): void {
  const frameWidth = frame.width;
  const frameHeight = frame.height;
  if (frameWidth <= 0 || frameHeight <= 0) {
    drawCoverImage(ctx, image, box.x, box.y, box.w, box.h);
    return;
  }

  const scale = Math.min(box.w / frameWidth, box.h / frameHeight);
  const drawWidth = frameWidth * scale;
  const drawHeight = frameHeight * scale;
  const offsetX = box.x + (box.w - drawWidth) / 2;
  const offsetY = box.y + (box.h - drawHeight) / 2;

  if (frame.slots.length === 0) {
    drawCoverImage(ctx, image, offsetX, offsetY, drawWidth, drawHeight);
    ctx.drawImage(frame.image, offsetX, offsetY, drawWidth, drawHeight);
    return;
  }

  const imageWidth = image.naturalWidth || image.width;
  const imageHeight = image.naturalHeight || image.height;
  if (imageWidth <= 0 || imageHeight <= 0) {
    return;
  }

  ctx.save();
  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);

  for (const slot of frame.slots) {
    if (slot.w <= 0 || slot.h <= 0) {
      continue;
    }
    const { sx, sy, sw, sh } = getCoverSourceRect(
      imageWidth,
      imageHeight,
      slot.w,
      slot.h,
    );
    const rotation = getSlotRotation(slot);
    if (!rotation) {
      ctx.drawImage(image, sx, sy, sw, sh, slot.x, slot.y, slot.w, slot.h);
      continue;
    }
    ctx.save();
    ctx.translate(slot.x + slot.w / 2, slot.y + slot.h / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.drawImage(
      image,
      sx,
      sy,
      sw,
      sh,
      -slot.w / 2,
      -slot.h / 2,
      slot.w,
      slot.h,
    );
    ctx.restore();
  }

  ctx.drawImage(frame.image, 0, 0, frameWidth, frameHeight);
  ctx.restore();
}

/**
 * Meratakan foto + overlay halaman menjadi satu gambar kanvas, mengikuti
 * alur `composeStrip` pada photostrip. Hasilnya berupa gambar tunggal yang
 * sudah berframe, jadi viewer/pratinjau tidak perlu menumpuk dan mengganti
 * elemen overlay saat halaman berganti cepat (sumber frame telat tampil).
 */
export async function composeFramedPhotos(
  photos: string[],
  frame: FlipbookFrame | null = null,
): Promise<string[]> {
  if (photos.length === 0) {
    return [];
  }

  const [images, pageAssets] = await Promise.all([
    Promise.all(photos.map((photo) => loadImageElement(photo))),
    frame
      ? Promise.all(frame.pages.map((asset) => loadAsset(asset)))
      : Promise.resolve<Array<LoadedAsset | null>>([]),
  ]);

  return images.map((image, index) => {
    const asset = pageAssetAt(pageAssets, index);
    const canvas = createCanvas(FLIPBOOK_PAGE_WIDTH, FLIPBOOK_PAGE_HEIGHT);
    const ctx = getContext(canvas);
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const box = pagePhotoBox();

    if (asset) {
      drawFramedPhoto(ctx, image, asset, box);
    } else {
      /* Tanpa overlay: foto tetap utuh (contain) di kanan pita lem kiri. */
      const imageWidth = image.naturalWidth || image.width;
      const imageHeight = image.naturalHeight || image.height;
      if (imageWidth > 0 && imageHeight > 0) {
        const scale = Math.min(box.w / imageWidth, box.h / imageHeight);
        const drawWidth = imageWidth * scale;
        const drawHeight = imageHeight * scale;
        drawCoverImage(
          ctx,
          image,
          box.x + (box.w - drawWidth) / 2,
          box.y + (box.h - drawHeight) / 2,
          drawWidth,
          drawHeight,
        );
      }
    }
    return canvas.toDataURL("image/jpeg", 0.92);
  });
}

function drawPaperTexture(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): void {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.fillStyle = "rgba(191, 49, 49, 0.07)";
  const gap = 34;
  for (let y = gap; y < height; y += gap) {
    for (let x = gap; x < width; x += gap) {
      ctx.beginPath();
      ctx.arc(x, y, 1.15, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  options: {
    align?: CanvasTextAlign;
    color?: string;
    size?: number;
    weight?: number;
    letterSpacing?: number;
  } = {},
): void {
  const {
    align = "left",
    color = INK,
    size = 20,
    weight = 700,
    letterSpacing = 0,
  } = options;
  ctx.save();
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${FONT_STACK}`;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";

  if (letterSpacing <= 0) {
    ctx.fillText(text, x, y);
    ctx.restore();
    return;
  }

  /* Canvas belum punya letterSpacing yang konsisten, jadi digambar manual
   * per karakter agar label kecil tetap terasa seperti cetakan. */
  const characters = Array.from(text);
  const widths = characters.map((character) => ctx.measureText(character).width);
  const totalWidth =
    widths.reduce((sum, width) => sum + width, 0) +
    letterSpacing * Math.max(0, characters.length - 1);
  let cursor =
    align === "center" ? x - totalWidth / 2 : align === "right" ? x - totalWidth : x;
  /* Posisi dihitung manual, jadi gambar dengan align kiri. */
  ctx.textAlign = "left";
  characters.forEach((character, index) => {
    ctx.fillText(character, cursor, y);
    cursor += widths[index] + letterSpacing;
  });
  ctx.restore();
}

function drawPhotoPage(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  meta: FlipbookMeta,
  index: number,
  total: number,
  frame: LoadedAsset | null = null,
): void {
  const width = FLIPBOOK_PAGE_WIDTH;
  const height = FLIPBOOK_PAGE_HEIGHT;

  /* Halaman berframe diekspor penuh tanpa header, tanggal, atau nomor
   * halaman supaya sama dengan tampilan viewer. */
  if (frame) {
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, width, height);
    drawFramedPhoto(ctx, image, frame, pagePhotoBox(width, height));
    return;
  }

  drawPaperTexture(ctx, width, height);
  ctx.fillStyle = "rgba(191, 49, 49, 0.22)";
  ctx.fillRect(120, 58, width - 240, 1.5);

  drawLabel(ctx, "PANORICAM", 120, 44, {
    color: RED,
    size: 19,
    weight: 800,
    letterSpacing: 4,
  });
  drawLabel(ctx, "FLIPBOOK", 120 + 190, 44, {
    color: MUTED,
    size: 19,
    weight: 600,
    letterSpacing: 4,
  });
  drawLabel(ctx, meta.dateLabel.toUpperCase(), width - 120, 44, {
    align: "right",
    color: MUTED,
    size: 17,
    weight: 600,
    letterSpacing: 2,
  });

  const boxX = 150;
  const boxY = 80;
  const boxWidth = width - boxX * 2;
  const boxHeight = 506;

  const photoX = boxX;
  const photoY = boxY;
  const photoWidth = boxWidth;
  const photoHeight = boxHeight;

  ctx.save();
  ctx.shadowColor = "rgba(42, 10, 10, 0.2)";
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(photoX - 14, photoY - 14, photoWidth + 28, photoHeight + 28);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(photoX, photoY, photoWidth, photoHeight);
  ctx.clip();
  ctx.fillStyle = PAPER_DARK;
  ctx.fillRect(photoX, photoY, photoWidth, photoHeight);
  drawCoverImage(ctx, image, photoX, photoY, photoWidth, photoHeight);
  ctx.restore();

  ctx.strokeStyle = "rgba(191, 49, 49, 0.3)";
  ctx.lineWidth = 2;
  ctx.strokeRect(
    photoX - 13,
    photoY - 13,
    photoWidth + 26,
    photoHeight + 26,
  );

  drawLabel(ctx, meta.dateLabel, boxX, 634, {
    color: INK,
    size: 26,
    weight: 800,
  });
  drawLabel(ctx, "PANORICAM FLIPBOOK", boxX, 660, {
    color: MUTED,
    size: 17,
    weight: 600,
    letterSpacing: 3,
  });

  drawLabel(ctx, `${pad(index + 1)} / ${pad(total)}`, width - boxX, 646, {
    align: "right",
    color: RED,
    size: 25,
    weight: 800,
    letterSpacing: 2,
  });

  ctx.fillStyle = "rgba(191, 49, 49, 0.18)";
  ctx.fillRect(width - 300, 614, 180, 1.5);
}

function drawPlainCover(
  ctx: CanvasRenderingContext2D,
  meta: FlipbookMeta,
  total: number,
): void {
  const width = FLIPBOOK_PAGE_WIDTH;
  const height = FLIPBOOK_PAGE_HEIGHT;

  drawPaperTexture(ctx, width, height);

  ctx.strokeStyle = "rgba(191, 49, 49, 0.85)";
  ctx.lineWidth = 3;
  ctx.strokeRect(40, 40, width - 80, height - 80);

  drawLabel(ctx, "PANORICAM", 76, 96, {
    color: RED,
    size: 24,
    weight: 800,
    letterSpacing: 7,
  });
  drawLabel(ctx, "FLIPBOOK", 76, 128, {
    color: MUTED,
    size: 15,
    weight: 600,
    letterSpacing: 9,
  });

  ctx.save();
  ctx.fillStyle = "rgba(191, 49, 49, 0.16)";
  for (let y = 190; y < height - 190; y += 26) {
    for (let x = width - 168; x < width - 86; x += 26) {
      ctx.beginPath();
      ctx.arc(x, y, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  drawLabel(ctx, "FLIPBOOK", width / 2, height / 2 - 14, {
    align: "center",
    color: INK,
    size: 128,
    weight: 800,
    letterSpacing: 6,
  });
  drawLabel(ctx, `${total} HALAMAN, SATU CERITA`, width / 2, height / 2 + 52, {
    align: "center",
    color: RED,
    size: 23,
    weight: 700,
    letterSpacing: 5,
  });

  ctx.fillStyle = "rgba(191, 49, 49, 0.5)";
  ctx.fillRect(width / 2 - 70, height / 2 + 84, 140, 2);

  drawLabel(ctx, meta.dateLabel, 76, height - 84, {
    color: MUTED,
    size: 22,
    weight: 500,
  });
  drawLabel(ctx, "PANORICAM", width - 76, height - 84, {
    align: "right",
    color: RED,
    size: 19,
    weight: 700,
    letterSpacing: 4,
  });
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement | null,
  meta: FlipbookMeta,
  total: number,
  asset: LoadedAsset | null,
): void {
  /* Cover adalah overlay dengan area bolong transparan. Foto layer di bawah
   * ditampilkan oleh viewer/editor sebagai layer terpisah (bukan dibakar ke cover). */
  if (asset) {
    drawPaperTexture(ctx, FLIPBOOK_PAGE_WIDTH, FLIPBOOK_PAGE_HEIGHT);
    ctx.drawImage(asset.image, 0, 0, FLIPBOOK_PAGE_WIDTH, FLIPBOOK_PAGE_HEIGHT);
    clearCutouts(ctx, asset, FLIPBOOK_PAGE_WIDTH, FLIPBOOK_PAGE_HEIGHT);
    return;
  }

  void image;
  drawPlainCover(ctx, meta, total);
}

function renderPageCanvas(
  images: Array<HTMLImageElement | null>,
  meta: FlipbookMeta,
  kind: PageKind,
  total = images.length,
  displayIndex?: number,
  assets: LoadedFrameAssets | null = null,
  flatCover: HTMLImageElement | null = null,
): HTMLCanvasElement {
  const canvas = createCanvas(FLIPBOOK_PAGE_WIDTH, FLIPBOOK_PAGE_HEIGHT);
  const ctx = getContext(canvas);

  if (kind.type === "cover") {
    if (flatCover) {
      /* Cover hasil edit sudah berisi overlay + dekorasi + lubang transparan. */
      ctx.drawImage(
        flatCover,
        0,
        0,
        FLIPBOOK_PAGE_WIDTH,
        FLIPBOOK_PAGE_HEIGHT,
      );
    } else {
      drawCover(
        ctx,
        images[0] ?? null,
        meta,
        total,
        assets?.cover ?? null,
      );
    }
  } else {
    const image = images[kind.index];
    if (!image) {
      drawPaperTexture(ctx, canvas.width, canvas.height);
    } else {
      drawPhotoPage(
        ctx,
        image,
        meta,
        displayIndex ?? kind.index,
        total,
        pageAssetAt(assets?.pages ?? [], displayIndex ?? kind.index),
      );
    }
  }

  return canvas;
}

export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
        return;
      }
      reject(new Error("Gagal membuat PNG"));
    }, "image/png");
  });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function emptyPageAssets(): Array<LoadedAsset | null> {
  return Array.from({ length: FLIPBOOK_OVERLAY_PAGE_COUNT }, () => null);
}

/**
 * Foto pertama dipasang di belakang cover, bukan di atasnya. Area bolong cover
 * transparan sehingga foto tetap terlihat, sementara teks/sticker yang menutup
 * area bolong tetap berada di lapisan paling atas.
 */
async function drawPhotoBehindCover(
  canvas: HTMLCanvasElement,
  photo: string | null | undefined,
): Promise<void> {
  if (!photo) {
    return;
  }
  const image = await loadImageElement(photo).catch(() => null);
  if (!image) {
    return;
  }
  const ctx = getContext(canvas);
  ctx.save();
  ctx.globalCompositeOperation = "destination-over";
  drawCoverImage(ctx, image, 0, 0, canvas.width, canvas.height);
  ctx.restore();
}

export async function createCoverPng(
  photos: string[],
  meta: FlipbookMeta,
  frame: FlipbookFrame | null = null,
  editedCover: string | null = null,
): Promise<Blob> {
  let canvas: HTMLCanvasElement | null = null;

  if (editedCover) {
    const [flatCover, coverAsset] = await Promise.all([
      loadImageElement(editedCover).catch(() => null),
      loadAsset(frame?.cover),
    ]);
    if (flatCover) {
      canvas = renderPageCanvas(
        [null],
        meta,
        { type: "cover" },
        photos.length,
        undefined,
        {
          cover: coverAsset,
          pages: emptyPageAssets(),
        },
        flatCover,
      );
    }
  }

  if (!canvas) {
    const coverAsset = await loadAsset(frame?.cover);
    canvas = renderPageCanvas(
      [null],
      meta,
      { type: "cover" },
      photos.length,
      undefined,
      {
        cover: coverAsset,
        pages: emptyPageAssets(),
      },
    );
  }

  await drawPhotoBehindCover(canvas, photos[0]);
  return canvasToPngBlob(canvas);
}

/**
 * Menyiapkan gambar cover (overlay + area bolong) sebagai kanvas datar untuk
 * modal edit dekorasi. Foto layer bawah tetap dipakai agar area bolong cover
 * terlihat natural; hasil edit hanya dipakai cover.
 */
export async function createCoverEditBase(
  photos: string[],
  meta: FlipbookMeta,
  frame: FlipbookFrame | null = null,
): Promise<string> {
  const coverAsset = await loadAsset(frame?.cover);

  const canvas = renderPageCanvas(
    [null],
    meta,
    { type: "cover" },
    photos.length,
    undefined,
    {
      cover: coverAsset,
      pages: emptyPageAssets(),
    },
  );

  return canvas.toDataURL("image/png");
}

export async function createPhotoPagePng(
  photos: string[],
  meta: FlipbookMeta,
  index: number,
  frame: FlipbookFrame | null = null,
): Promise<Blob> {
  const [image, pageAsset] = await Promise.all([
    loadImageElement(photos[index]),
    loadAsset(pageAssetAt(frame?.pages ?? [], index)),
  ]);
  const pages = emptyPageAssets();
  pages[overlayIndexFor(index, pages.length)] = pageAsset;
  return canvasToPngBlob(
    renderPageCanvas(
      [image],
      meta,
      { type: "photo", index: 0 },
      photos.length,
      index,
      { cover: null, pages },
    ),
  );
}

/**
 * Merender cover + seluruh halaman foto flipbook lalu mengemasnya menjadi satu ZIP.
 * Dipakai tombol "Unduh semua foto" di akhir sesi.
 */
export async function createPhotoPagesZip(
  photos: string[],
  meta: FlipbookMeta,
  frame: FlipbookFrame | null = null,
  onProgress?: (progress: number, label: string) => void,
  editedCover: string | null = null,
): Promise<Blob> {
  const folder = `panoricam-flipbook-${flipbookStamp()}`;
  const entries: ZipEntry[] = [];
  const totalSteps = Math.max(photos.length + 1, 1);

  onProgress?.(2, "Merender cover...");
  const coverBlob = await createCoverPng(photos, meta, frame, editedCover);
  entries.push({
    name: `${folder}/cover.png`,
    data: coverBlob,
  });

  for (let index = 0; index < photos.length; index += 1) {
    onProgress?.(
      Math.round(((index + 1) / totalSteps) * 92),
      `Merender foto ${index + 1} dari ${photos.length}...`,
    );
    const blob = await createPhotoPagePng(photos, meta, index, frame);
    entries.push({
      name: `${folder}/foto-${pad(index + 1)}.png`,
      data: blob,
    });
  }

  onProgress?.(96, "Mengemas ZIP...");
  return createZipBlob(entries);
}

export async function createContactSheetPng(
  photos: string[],
  meta: FlipbookMeta,
  frame: FlipbookFrame | null = null,
): Promise<Blob> {
  if (photos.length === 0) {
    throw new Error("Belum ada foto untuk dibuat kontak sheet");
  }

  const [images, pageAssets] = await Promise.all([
    Promise.all(photos.map((photo) => loadImageElement(photo))),
    Promise.all((frame?.pages ?? []).map((asset) => loadAsset(asset))),
  ]);
  const columns = photos.length <= 4 ? 2 : photos.length <= 6 ? 3 : 4;
  const rows = Math.ceil(photos.length / columns);
  const cellWidth = 480;
  const photoHeight = 360;
  const captionHeight = 62;
  const cellHeight = photoHeight + captionHeight;
  const gap = 30;
  const padding = 80;
  const headerHeight = 152;

  const width = padding * 2 + columns * cellWidth + (columns - 1) * gap;
  const height =
    padding * 2 +
    headerHeight +
    rows * cellHeight +
    Math.max(0, rows - 1) * gap;

  const canvas = createCanvas(width, height);
  const ctx = getContext(canvas);

  drawPaperTexture(ctx, width, height);

  ctx.fillStyle = RED;
  ctx.fillRect(padding, padding, 64, 4);

  drawLabel(ctx, "PANORICAM FLIPBOOK", padding, padding + 58, {
    color: RED,
    size: 20,
    weight: 800,
    letterSpacing: 5,
  });
  drawLabel(ctx, `${photos.length} HALAMAN`, padding, padding + 126, {
    color: INK,
    size: 56,
    weight: 800,
  });
  drawLabel(ctx, meta.dateLabel, width - padding, padding + 72, {
    align: "right",
    color: MUTED,
    size: 21,
    weight: 500,
  });

  const startY = padding + headerHeight;

  images.forEach((image, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    const x = padding + column * (cellWidth + gap);
    const y = startY + row * (cellHeight + gap);

    ctx.save();
    ctx.shadowColor = "rgba(42, 10, 10, 0.16)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(x, y, cellWidth, cellHeight + 8);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 10, y + 10, cellWidth - 20, photoHeight - 20);
    ctx.clip();
    ctx.fillStyle = PAPER_DARK;
    ctx.fillRect(x + 10, y + 10, cellWidth - 20, photoHeight - 20);
    const pageAsset = pageAssetAt(pageAssets, index);
    if (pageAsset) {
      drawFramedPhoto(ctx, image, pageAsset, {
        x: x + 10,
        y: y + 10,
        w: cellWidth - 20,
        h: photoHeight - 20,
      });
    } else {
      drawCoverImage(ctx, image, x + 10, y + 10, cellWidth - 20, photoHeight - 20);
    }
    ctx.restore();

    drawLabel(ctx, `Halaman ${pad(index + 1)}`, x + 22, y + photoHeight + 30, {
      color: INK,
      size: 22,
      weight: 700,
    });
    drawLabel(
      ctx,
      `${pad(index + 1)} / ${pad(photos.length)}`,
      x + cellWidth - 22,
      y + photoHeight + 30,
      {
        align: "right",
        color: RED,
        size: 20,
        weight: 800,
        letterSpacing: 1,
      },
    );
  });

  drawLabel(ctx, "Dibuat di PanoriCam — photobooth online", width / 2, height - 38, {
    align: "center",
    color: MUTED,
    size: 18,
    weight: 500,
    letterSpacing: 1,
  });

  return canvasToPngBlob(canvas);
}

/* GIF memakai rasio halaman (16:9). Sebelumnya 640x480 (4:3) sehingga
 * foto 16:9 tampak gepeng setelah diunduh. */
const GIF_WIDTH = 640;
const GIF_HEIGHT = 360;
/** Jumlah gambar GIF per balikan halaman. */
const GIF_FLIP_STEPS = 3;

/**
 * GIF flipbook: semua foto berframe diputar berurutan, tiap foto datang lewat
 * transisi pudar halus tanpa garis/sekat pemisah, tanpa cover/penutup. Foto
 * pertama juga datang lewat transisi dari foto terakhir supaya loop mulus.
 */
export async function createFlipbookGif({
  photos,
  meta,
  frame,
  onProgress,
}: FlipbookGifOptions): Promise<Blob> {
  if (photos.length === 0) {
    throw new Error("Belum ada foto untuk dibuat GIF");
  }

  onProgress?.(2, "Memuat foto...");

  const [images, assets] = await Promise.all([
    Promise.all(photos.map((photo) => loadImageElement(photo))),
    loadFrameAssets(frame),
  ]);

  onProgress?.(8, "Menyusun halaman...");

  const pageCanvases = images.map((_, index) => {
    const full = renderPageCanvas(
      images,
      meta,
      { type: "photo", index },
      images.length,
      index,
      assets,
    );
    const scaled = createCanvas(GIF_WIDTH, GIF_HEIGHT);
    const scaledCtx = getContext(scaled);
    scaledCtx.imageSmoothingEnabled = true;
    scaledCtx.imageSmoothingQuality = "high";
    scaledCtx.drawImage(full, 0, 0, GIF_WIDTH, GIF_HEIGHT);
    return scaled;
  });

  const { default: GIF } = await import("gif.js");

  return new Promise<Blob>((resolve, reject) => {
    const gif = new GIF({
      workers: 4,
      quality: 10,
      width: GIF_WIDTH,
      height: GIF_HEIGHT,
      repeat: 0,
      dither: false,
      workerScript: "/js/gif.worker.js",
    });

    gif.on("finished", (blob: Blob) => resolve(blob));
    gif.on("error", (error: Error) => reject(error));
    gif.on("progress", (progress: number) => {
      onProgress?.(20 + Math.round(progress * 78), "Menyusun GIF flipbook...");
    });

    const frameCanvas = createCanvas(GIF_WIDTH, GIF_HEIGHT);
    const ctx = getContext(frameCanvas);
    const stepDelay = Math.max(
      20,
      Math.round(FLIPBOOK_PLAYBACK_INTERVAL_MS / GIF_FLIP_STEPS),
    );

    for (let pageIndex = 0; pageIndex < pageCanvases.length; pageIndex += 1) {
      const previous =
        pageCanvases[
          (pageIndex - 1 + pageCanvases.length) % pageCanvases.length
        ];
      const next = pageCanvases[pageIndex];

      for (let step = 1; step <= GIF_FLIP_STEPS; step += 1) {
        const progress = step / GIF_FLIP_STEPS;

        ctx.save();
        ctx.globalAlpha = 1;
        ctx.fillStyle = INK;
        ctx.fillRect(0, 0, GIF_WIDTH, GIF_HEIGHT);
        ctx.drawImage(next, 0, 0, GIF_WIDTH, GIF_HEIGHT);

        if (progress < 1) {
          /* Pudar halus antarfoto, tanpa potongan layar kiri/kanan yang
           * membuat garis/sekat di tengah GIF. */
          ctx.globalAlpha = 1 - progress;
          ctx.drawImage(previous, 0, 0, GIF_WIDTH, GIF_HEIGHT);
        }
        ctx.restore();

        gif.addFrame(frameCanvas, { delay: stepDelay, copy: true });
      }
    }

    onProgress?.(20, "Merender GIF flipbook...");
    gif.render();
  });
}

export function buildMeta(date: Date = new Date()): FlipbookMeta {
  return {
    dateLabel: date.toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    }),
  };
}

function flipbookStamp(date: Date = new Date()): string {
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
}

export function flipbookFilename(suffix: string, date: Date = new Date()): string {
  return `panoricam-flipbook-${flipbookStamp(date)}-${suffix}.png`;
}

export function flipbookGifFilename(date: Date = new Date()): string {
  return `panoricam-flipbook-${flipbookStamp(date)}.gif`;
}

export function flipbookPhotosZipFilename(date: Date = new Date()): string {
  return `panoricam-flipbook-${flipbookStamp(date)}-semua-foto.zip`;
}