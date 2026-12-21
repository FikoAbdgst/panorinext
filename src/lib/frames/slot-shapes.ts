import { convexHull } from "./detect-slots";
import type { AlphaImageData } from "./types";

export type SlotShapeOptions = {
  /** Jarak warna maksimum dari warna awal saat memecah baris menjadi run. Default 14. */
  colorTolerance?: number;
  /** Luas minimum bentuk sebagai rasio kanvas. Default 0.008. */
  minAreaRatio?: number;
  /** Rasio isi minimum (luas bentuk / luas kotak pembungkus). Default 0.5. */
  minFillRatio?: number;
  /** Rasio isi minimum per baris (nilai tengah). Default 0.68. */
  minRowFill?: number;
  /** Kebulatan minimum (luas bentuk / luas convex hull). Default 0.78. */
  minSolidity?: number;
  /** Rasio sisi panjang / sisi pendek maksimum. Default 6. */
  maxAspectRatio?: number;
};

export type SlotShapeMask = {
  /** 1 = piksel bentuk slot yang harus dibuat transparan. */
  mask: Uint8Array;
  /** Jumlah bentuk slot yang ditemukan. */
  count: number;
};

const LUMA_R = 0.299;
const LUMA_G = 0.587;
const LUMA_B = 0.114;
const ALPHA_THRESHOLD = 10;
/** Jarak warna run ke rata-rata berjalan. */
const RUN_MEAN_TOLERANCE = 8;
/** Jarak warna antar-cluster agar dianggap warna yang sama. */
const CLUSTER_COLOR_TOLERANCE = 16;
/** Jarak warna lebih ketat saat menggabungkan dua cluster menjadi satu bentuk. */
const MERGE_COLOR_TOLERANCE = 10;
/** Jarak warna maksimum agar cluster dianggap sewarna dengan latar luar. */
const BACKGROUND_COLOR_TOLERANCE = 12;

function rgbDistance(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number,
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(LUMA_R * dr * dr + LUMA_G * dg * dg + LUMA_B * db * db);
}

type Run = {
  x0: number;
  x1: number;
  length: number;
  r: number;
  g: number;
  b: number;
};

type Cluster = {
  minX: number;
  maxX: number;
  yStart: number;
  yEnd: number;
  pixels: number;
  refR: number;
  refG: number;
  refB: number;
  refLength: number;
  /** Jumlah piksel terisi per baris, mulai dari yStart. Baris kosong = 0. */
  rowPixels: number[];
  rowMin: number[];
  rowMax: number[];
  /** Rentang run asli per baris, dipakai agar mask hanya menandai piksel run. */
  rowRuns: Array<Array<{ x0: number; x1: number }>>;
};

function ensureRow(cluster: Cluster, index: number) {
  while (cluster.rowPixels.length <= index) {
    cluster.rowPixels.push(0);
    cluster.rowMin.push(-1);
    cluster.rowMax.push(-1);
    cluster.rowRuns.push([]);
  }
}

function addRun(cluster: Cluster, y: number, run: Run) {
  const index = y - cluster.yStart;
  ensureRow(cluster, index);
  if (cluster.rowPixels[index] === 0) {
    cluster.rowPixels[index] = run.length;
    cluster.rowMin[index] = run.x0;
    cluster.rowMax[index] = run.x1;
  } else {
    cluster.rowPixels[index] += run.length;
    if (run.x0 < cluster.rowMin[index]) {
      cluster.rowMin[index] = run.x0;
    }
    if (run.x1 > cluster.rowMax[index]) {
      cluster.rowMax[index] = run.x1;
    }
  }
  cluster.rowRuns[index].push({ x0: run.x0, x1: run.x1 });
  cluster.yEnd = y;
  cluster.pixels += run.length;
  if (run.x0 < cluster.minX) cluster.minX = run.x0;
  if (run.x1 > cluster.maxX) cluster.maxX = run.x1;
  if (run.length > cluster.refLength) {
    cluster.refLength = run.length;
    cluster.refR = run.r;
    cluster.refG = run.g;
    cluster.refB = run.b;
  }
}

function hullArea(points: Array<{ x: number; y: number }>): number {
  const hull = convexHull(points);
  if (hull.length < 3) {
    return 0;
  }
  let sum = 0;
  for (let index = 0; index < hull.length; index += 1) {
    const a = hull[index];
    const b = hull[(index + 1) % hull.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

function median(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

function mergeInto(target: Cluster, source: Cluster) {
  const start = Math.min(target.yStart, source.yStart);
  const end = Math.max(target.yEnd, source.yEnd);
  const length = end - start + 1;
  const rowPixels = new Array<number>(length).fill(0);
  const rowMin = new Array<number>(length).fill(-1);
  const rowMax = new Array<number>(length).fill(-1);
  const rowRuns: Array<Array<{ x0: number; x1: number }>> = Array.from(
    { length },
    () => [],
  );

  const copy = (cluster: Cluster) => {
    for (let index = 0; index < cluster.rowPixels.length; index += 1) {
      const covered = cluster.rowPixels[index];
      if (covered <= 0) {
        continue;
      }
      const position = cluster.yStart + index - start;
      rowPixels[position] += covered;
      if (rowMin[position] < 0 || cluster.rowMin[index] < rowMin[position]) {
        rowMin[position] = cluster.rowMin[index];
      }
      if (cluster.rowMax[index] > rowMax[position]) {
        rowMax[position] = cluster.rowMax[index];
      }
      for (const run of cluster.rowRuns[index]) {
        rowRuns[position].push(run);
      }
    }
  };
  copy(target);
  copy(source);

  target.yStart = start;
  target.yEnd = end;
  target.rowPixels = rowPixels;
  target.rowMin = rowMin;
  target.rowMax = rowMax;
  target.rowRuns = rowRuns;
  target.minX = Math.min(target.minX, source.minX);
  target.maxX = Math.max(target.maxX, source.maxX);
  target.pixels += source.pixels;
  if (source.refLength > target.refLength) {
    target.refLength = source.refLength;
    target.refR = source.refR;
    target.refG = source.refG;
    target.refB = source.refB;
  }
}

/**
 * Gabungkan cluster yang sebenarnya satu bentuk tetapi terpecah oleh
 * dekorasi: warna sama, rentang barisnya bertumpuk, dan rentang kolomnya
 * tumpang tindih. Slot yang berdampingan tidak tergabung karena kolomnya
 * tidak tumpang tindih.
 */
function mergeSimilarClusters(clusters: Cluster[]): Cluster[] {
  const candidates = clusters.filter((cluster) => cluster.pixels >= 64);
  if (candidates.length <= 1 || candidates.length > 800) {
    return clusters;
  }
  const parent = candidates.map((_, index) => index);
  const find = (index: number): number => {
    let root = index;
    while (parent[root] !== root) {
      root = parent[root];
    }
    let cursor = index;
    while (parent[cursor] !== cursor) {
      const next = parent[cursor];
      parent[cursor] = root;
      cursor = next;
    }
    return root;
  };
  const union = (a: number, b: number) => {
    const rootA = find(a);
    const rootB = find(b);
    if (rootA !== rootB) {
      parent[rootB] = rootA;
    }
  };

  for (let i = 0; i < candidates.length; i += 1) {
    const a = candidates[i];
    for (let j = i + 1; j < candidates.length; j += 1) {
      const b = candidates[j];
      if (
        rgbDistance(a.refR, a.refG, a.refB, b.refR, b.refG, b.refB) >
        MERGE_COLOR_TOLERANCE
      ) {
        continue;
      }
      /* Hanya gabungkan bila barisnya benar-benar bertumpuk. Dua bidang yang
       * hanya berdempetan (mis. slot dan pita footer di bawahnya) bukan satu
       * bentuk. */
      if (a.yStart > b.yEnd || b.yStart > a.yEnd) {
        continue;
      }
      const overlap =
        Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX) + 1;
      if (overlap < 0.5 * Math.min(a.maxX - a.minX + 1, b.maxX - b.minX + 1)) {
        continue;
      }
      union(i, j);
    }
  }

  const grouped = new Map<number, Cluster>();
  const result: Cluster[] = [];
  for (let index = 0; index < candidates.length; index += 1) {
    const root = find(index);
    const existing = grouped.get(root);
    if (existing) {
      mergeInto(existing, candidates[index]);
    } else {
      grouped.set(root, candidates[index]);
      result.push(candidates[index]);
    }
  }
  for (const cluster of clusters) {
    if (cluster.pixels < 64) {
      result.push(cluster);
    }
  }
  return result;
}

type ClusterMetrics = {
  cluster: Cluster;
  width: number;
  height: number;
  fill: number;
  rowFill: number;
  solidity: number;
  /** True bila bentuk menempel sebagian besar tepi kanvas (latar/bingkai). */
  onOuterEdge: boolean;
};

function measure(cluster: Cluster, canvasWidth: number, canvasHeight: number): ClusterMetrics {
  const width = cluster.maxX - cluster.minX + 1;
  const height = cluster.yEnd - cluster.yStart + 1;
  const boundary: Array<{ x: number; y: number }> = [];
  const rowFractions: number[] = [];
  let topContact = 0;
  let bottomContact = 0;
  let leftContactRows = 0;
  let rightContactRows = 0;
  for (let index = 0; index < cluster.rowPixels.length; index += 1) {
    const covered = cluster.rowPixels[index];
    rowFractions.push(covered / width);
    if (covered <= 0) {
      continue;
    }
    const y = cluster.yStart + index;
    boundary.push({ x: cluster.rowMin[index], y });
    boundary.push({ x: cluster.rowMax[index], y });
    if (y <= 1) topContact += covered;
    if (y >= canvasHeight - 2) bottomContact += covered;
    if (cluster.rowMin[index] <= 1) leftContactRows += 1;
    if (cluster.rowMax[index] >= canvasWidth - 2) rightContactRows += 1;
  }
  const hull = hullArea(boundary);
  const onOuterEdge =
    topContact / width >= 0.5 ||
    bottomContact / width >= 0.5 ||
    leftContactRows / height >= 0.5 ||
    rightContactRows / height >= 0.5;
  return {
    cluster,
    width,
    height,
    fill: cluster.pixels / (width * height),
    rowFill: median(rowFractions),
    solidity: hull > 0 ? cluster.pixels / hull : 0,
    onOuterEdge,
  };
}

/**
 * Cari bentuk yang kemungkinan besar menjadi slot foto: area besar yang
 * mayoritas satu warna dan berbentuk utuh (kotak, bulat, atau bentuk lain
 * yang rapat).
 *
 * Tiap baris dipecah menjadi "run" warna rata, lalu run yang bertumpuk
 * antar-baris digabung menjadi cluster. Dengan cara ini slot tetap terdeteksi
 * walau dekorasi menimpa sebagian, atau walau warnanya sama dengan dekorasi
 * lain yang hanya menempel tipis. Latar luar (mis. latar mint), bingkai, dan
 * pita selebar kanvas ditolak karena menempel sebagian besar tepi kanvas.
 */
export function findSlotShapes(
  image: AlphaImageData,
  options: SlotShapeOptions = {},
): SlotShapeMask {
  const { data, width, height } = image;
  const mask = new Uint8Array(Math.max(0, width * height));
  const total = width * height;
  if (width <= 0 || height <= 0) {
    return { mask, count: 0 };
  }

  const runDrift = options.colorTolerance ?? 14;
  const minAreaRatio = options.minAreaRatio ?? 0.008;
  const minFillRatio = options.minFillRatio ?? 0.5;
  const minRowFill = options.minRowFill ?? 0.68;
  const minSolidity = options.minSolidity ?? 0.78;
  const maxAspectRatio = options.maxAspectRatio ?? 6;

  const minRun = Math.max(12, Math.floor(width * 0.035));
  const minWidth = Math.max(12, Math.floor(width * 0.03));
  const minHeight = Math.max(12, Math.floor(height * 0.03));
  const minArea = Math.max(64, Math.floor(total * minAreaRatio));
  const maxGapRows = Math.max(2, Math.floor(height * 0.008));

  const clusters: Cluster[] = [];
  const active: Cluster[] = [];

  for (let y = 0; y < height; y += 1) {
    const runs: Run[] = [];
    let x = 0;
    while (x < width) {
      const offset = (y * width + x) * 4;
      if (data[offset + 3] < ALPHA_THRESHOLD) {
        x += 1;
        continue;
      }
      const startR = data[offset];
      const startG = data[offset + 1];
      const startB = data[offset + 2];
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let length = 0;
      let cursor = x;
      while (cursor < width) {
        const current = (y * width + cursor) * 4;
        if (data[current + 3] < ALPHA_THRESHOLD) {
          break;
        }
        const r = data[current];
        const g = data[current + 1];
        const b = data[current + 2];
        if (rgbDistance(r, g, b, startR, startG, startB) > runDrift) {
          break;
        }
        if (length > 0) {
          const meanR = sumR / length;
          const meanG = sumG / length;
          const meanB = sumB / length;
          if (rgbDistance(r, g, b, meanR, meanG, meanB) > RUN_MEAN_TOLERANCE) {
            break;
          }
        }
        sumR += r;
        sumG += g;
        sumB += b;
        length += 1;
        cursor += 1;
      }
      if (length >= minRun) {
        runs.push({
          x0: x,
          x1: x + length - 1,
          length,
          r: Math.round(sumR / length),
          g: Math.round(sumG / length),
          b: Math.round(sumB / length),
        });
      }
      x = cursor > x ? cursor : x + 1;
    }

    /* Cluster yang sudah lewat batas celah tidak bisa menerima run lagi. */
    while (active.length > 0 && active[0].yEnd < y - maxGapRows - 1) {
      active.shift();
    }

    for (const run of runs) {
      let best: Cluster | null = null;
      let bestOverlap = 0;
      for (const cluster of active) {
        if (cluster.yEnd < y - maxGapRows - 1 || cluster.yEnd > y) {
          continue;
        }
        if (
          rgbDistance(
            run.r,
            run.g,
            run.b,
            cluster.refR,
            cluster.refG,
            cluster.refB,
          ) > CLUSTER_COLOR_TOLERANCE
        ) {
          continue;
        }
        const overlap =
          Math.min(run.x1, cluster.maxX) - Math.max(run.x0, cluster.minX) + 1;
        const clusterWidth = cluster.maxX - cluster.minX + 1;
        if (overlap <= 0 || overlap < Math.min(run.length, clusterWidth) * 0.5) {
          continue;
        }
        if (overlap > bestOverlap) {
          bestOverlap = overlap;
          best = cluster;
        }
      }
      if (best) {
        addRun(best, y, run);
      } else {
        const cluster: Cluster = {
          minX: run.x0,
          maxX: run.x1,
          yStart: y,
          yEnd: y,
          pixels: 0,
          refR: run.r,
          refG: run.g,
          refB: run.b,
          refLength: 0,
          rowPixels: [],
          rowMin: [],
          rowMax: [],
          rowRuns: [],
        };
        addRun(cluster, y, run);
        clusters.push(cluster);
        active.push(cluster);
      }
    }
  }

  const merged = mergeSimilarClusters(clusters);
  const metrics = merged.map((cluster) => measure(cluster, width, height));

  /* Warna latar luar = bentuk besar yang menempel tepi kanvas. Bentuk lain
   * yang warnanya sama (mis. titik/splatter di latar) bukan slot. */
  const backgroundColors: Array<{ r: number; g: number; b: number }> = [];
  for (const item of metrics) {
    if (item.onOuterEdge && item.cluster.pixels >= total * 0.2) {
      backgroundColors.push({
        r: item.cluster.refR,
        g: item.cluster.refG,
        b: item.cluster.refB,
      });
    }
  }

  let count = 0;
  for (const item of metrics) {
    const { cluster } = item;
    if (item.onOuterEdge) {
      continue;
    }
    if (
      backgroundColors.some(
        (color) =>
          rgbDistance(cluster.refR, cluster.refG, cluster.refB, color.r, color.g, color.b) <=
          BACKGROUND_COLOR_TOLERANCE,
      )
    ) {
      continue;
    }
    if (item.width < minWidth || item.height < minHeight) {
      continue;
    }
    if (cluster.pixels < minArea) {
      continue;
    }
    if (item.fill < minFillRatio) {
      continue;
    }
    if (item.rowFill < minRowFill) {
      continue;
    }
    if (item.solidity < minSolidity) {
      continue;
    }
    if (Math.max(item.width, item.height) / Math.min(item.width, item.height) > maxAspectRatio) {
      continue;
    }

    /* Tandai persis piksel run milik cluster ini. Dekorasi yang menimpa slot
     * (walaupun warnanya mirip warna slot) tidak ikut ditandai karena bukan
     * bagian dari run slot. */
    for (let index = 0; index < cluster.rowRuns.length; index += 1) {
      const y = cluster.yStart + index;
      for (const run of cluster.rowRuns[index]) {
        for (let px = run.x0; px <= run.x1; px += 1) {
          mask[y * width + px] = 1;
        }
      }
    }
    count += 1;
  }

  return { mask, count };
}

