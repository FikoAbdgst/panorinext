import type { FlipbookCutout } from "@/lib/flipbook/types";

/** Batas panjang string mask yang diterima dari editor / database. */
export const CUTOUT_MASK_MAX_LENGTH = 400_000;
const MASK_PATTERN = /^[0-9a-z]+(?:\.[0-9a-z]+)*$/;

export function isCutoutMaskString(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= CUTOUT_MASK_MAX_LENGTH &&
    MASK_PATTERN.test(value)
  );
}

/**
 * Menyimpan bentuk area bolong (bukan kotaknya) sebagai bitmask 1 bit per
 * piksel di dalam kotak `w × h`. Bentuk ditulis sebagai deret run base36 yang
 * berselang-seling mulai dari piksel kosong, dipisah titik. Contoh `"8.4.12"`
 * berarti 8 piksel kosong, 4 piksel area bolong, lalu 12 piksel kosong.
 */
export function encodeMask(
  mask: Uint8Array,
  width: number,
  height: number,
): string {
  const total = Math.max(0, width * height);
  const runs: string[] = [];
  let previous = 0;
  let count = 0;

  for (let index = 0; index < total; index += 1) {
    const bit = mask[index] ? 1 : 0;
    if (bit === previous) {
      count += 1;
      continue;
    }
    runs.push(count.toString(36));
    previous = bit;
    count = 1;
  }
  runs.push(count.toString(36));

  return runs.join(".");
}

/** Kebalikan `encodeMask`. `null` berarti mask rusak / tidak cocok ukuran. */
export function decodeMask(
  mask: string | undefined,
  width: number,
  height: number,
): Uint8Array | null {
  const total = Math.max(0, width * height);
  if (total <= 0 || !isCutoutMaskString(mask)) {
    return null;
  }

  const runs = mask.split(".").map((run) => Number.parseInt(run, 36));
  let sum = 0;
  for (const run of runs) {
    if (!Number.isFinite(run) || run < 0) {
      return null;
    }
    sum += run;
  }
  if (sum !== total) {
    return null;
  }

  const bits = new Uint8Array(total);
  let cursor = 0;
  runs.forEach((run, index) => {
    if (index % 2 === 1 && run > 0) {
      bits.fill(1, cursor, cursor + run);
    }
    cursor += run;
  });

  return bits;
}

/**
 * Baris-baris piksel area bolong dalam koordinat PNG asli. Cutout lama tanpa
 * mask dianggap kotak penuh supaya data yang sudah tersimpan tetap jalan.
 */
export function cutoutMaskRuns(
  cutout: FlipbookCutout,
): Array<{ x: number; y: number; w: number }> {
  const { x, y, w, h } = cutout;
  if (!(w > 0) || !(h > 0)) {
    return [];
  }

  const bits = decodeMask(cutout.mask, w, h);
  if (!bits) {
    return Array.from({ length: h }, (_, row) => ({ x, y: y + row, w }));
  }

  const runs: Array<{ x: number; y: number; w: number }> = [];
  for (let row = 0; row < h; row += 1) {
    const offset = row * w;
    let start = -1;
    for (let column = 0; column <= w; column += 1) {
      const filled = column < w && bits[offset + column] === 1;
      if (filled && start < 0) {
        start = column;
      } else if (!filled && start >= 0) {
        runs.push({ x: x + start, y: y + row, w: column - start });
        start = -1;
      }
    }
  }

  return runs;
}

function outlinePath(
  bits: Uint8Array,
  width: number,
  height: number,
  offsetX: number,
  offsetY: number,
): string {
  /* Garis tepi tiap piksel area dirangkai jadi poligon tertutup, sehingga
   * penandanya mengikuti bentuk asli (bukan kotak pembungkusnya). */
  const stride = width + 1;
  const outgoing = new Map<number, number[]>();
  const addEdge = (
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
  ): void => {
    const from = fromY * stride + fromX;
    const list = outgoing.get(from);
    const to = toY * stride + toX;
    if (list) {
      list.push(to);
    } else {
      outgoing.set(from, [to]);
    }
  };

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!bits[y * width + x]) {
        continue;
      }
      const up = y > 0 && bits[(y - 1) * width + x] === 1;
      const down = y < height - 1 && bits[(y + 1) * width + x] === 1;
      const left = x > 0 && bits[y * width + x - 1] === 1;
      const right = x < width - 1 && bits[y * width + x + 1] === 1;

      if (!up) addEdge(x, y, x + 1, y);
      if (!right) addEdge(x + 1, y, x + 1, y + 1);
      if (!down) addEdge(x + 1, y + 1, x, y + 1);
      if (!left) addEdge(x, y + 1, x, y);
    }
  }

  const parts: string[] = [];
  for (const [start, startTargets] of outgoing) {
    while (startTargets.length > 0) {
      let current = start;
      const points: string[] = [];

      for (;;) {
        const list = outgoing.get(current);
        if (!list || list.length === 0) {
          break;
        }
        const next = list.pop() as number;
        const px = current % stride;
        const py = (current - px) / stride;
        points.push(`${px + offsetX} ${py + offsetY}`);
        current = next;
        if (current === start) {
          break;
        }
      }

      if (points.length >= 3) {
        parts.push(`M ${points[0]} ${points.slice(1).map((p) => `L ${p}`).join(" ")} Z`);
      }
    }
  }

  return parts.join(" ");
}

/**
 * Path SVG bentuk area bolong dalam koordinat PNG asli. Dipakai penanda di
 * panel admin dan tampilan kosong di halaman flipbook.
 */
export function cutoutPathData(cutout: FlipbookCutout): string {
  const { x, y, w, h } = cutout;
  if (!(w > 0) || !(h > 0)) {
    return "";
  }

  const bits = decodeMask(cutout.mask, w, h);
  if (!bits) {
    return `M ${x} ${y} h ${w} v ${h} h ${-w} Z`;
  }

  return outlinePath(bits, w, h, x, y);
}
