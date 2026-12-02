"use client";

/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";

import { saveFlipbookAssetCutoutsAction } from "@/app/admin/(panel)/flipbook/actions";
import { Modal } from "@/components/admin/Modal";
import { cutoutPathData, encodeMask } from "@/lib/flipbook/cutout-mask";
import type { FlipbookCutout } from "@/lib/flipbook/types";
import {
  cloneAlphaImage,
  eraseColorRegion,
  sortSlots,
} from "@/lib/frames/edit-image";
import { getImageData, loadImageFromUrl } from "@/lib/frames/image";
import type { AlphaImageData, FrameSlot } from "@/lib/frames/types";

/** Piksel dengan alpha di bawah ini dianggap lubang yang sudah transparan. */
const ALPHA_THRESHOLD = 10;
/** Area di bawah ukuran ini dianggap noise, bukan area bolong. */
const MIN_AREA_PX = 120;
/** Area yang menutupi hampir seluruh kanvas biasanya latar luar, bukan lubang. */
const MAX_AREA_RATIO = 0.85;

/** Area hasil deteksi: kotak pembungkus + bentuk piksel aslinya. */
type DetectedArea = {
  bounds: FrameSlot;
  mask: Uint8Array;
  area: number;
};

/**
 * Bentuk komponen transparan yang tersambung dengan titik klik (bukan kotak
 * pembungkusnya). Dipakai bila PNG sudah punya lubang transparan (mis. setelah
 * Hapus BG).
 */
function transparentRegion(
  image: AlphaImageData,
  x: number,
  y: number,
): DetectedArea | null {
  const { data, width, height } = image;
  const total = width * height;
  const visited = new Uint8Array(total);
  const mask = new Uint8Array(total);
  const stack = new Int32Array(total);
  let pointer = 0;

  const start = y * width + x;
  stack[pointer] = start;
  pointer += 1;
  visited[start] = 1;

  let minX = x;
  let maxX = x;
  let minY = y;
  let maxY = y;
  let area = 0;

  while (pointer > 0) {
    pointer -= 1;
    const index = stack[pointer];
    if (data[index * 4 + 3] >= ALPHA_THRESHOLD) {
      continue;
    }

    mask[index] = 1;
    area += 1;
    const px = index % width;
    const py = (index - px) / width;
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;

    const push = (neighbor: number) => {
      if (!visited[neighbor]) {
        visited[neighbor] = 1;
        stack[pointer] = neighbor;
        pointer += 1;
      }
    };
    if (px > 0) push(index - 1);
    if (px < width - 1) push(index + 1);
    if (py > 0) push(index - width);
    if (py < height - 1) push(index + width);
  }

  if (area === 0) {
    return null;
  }
  return {
    bounds: { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 },
    mask,
    area,
  };
}

/**
 * Magic wand: satu klik di area bolong lalu bentuk areanya dideteksi otomatis.
 * Lubang transparan memakai flood fill alpha; area berwarna memakai mesin
 * magic wand yang sama seperti editor PNG (aman untuk anti-aliasing).
 */
function detectArea(
  image: AlphaImageData,
  x: number,
  y: number,
): DetectedArea | null {
  const offset = (y * image.width + x) * 4;
  if (image.data[offset + 3] < ALPHA_THRESHOLD) {
    return transparentRegion(image, x, y);
  }

  const result = eraseColorRegion(cloneAlphaImage(image), x, y, {
    autoTolerance: true,
    contiguous: true,
    cleanup: 0,
    expand: 0,
    feather: 0,
  });
  if (!result.bounds || !result.mask) {
    return null;
  }
  return { bounds: result.bounds, mask: result.mask, area: result.area };
}

/** Potong mask seukuran gambar penuh menjadi mask seukuran kotak area. */
function cropMask(
  mask: Uint8Array,
  imageWidth: number,
  bounds: FrameSlot,
): Uint8Array {
  const cropped = new Uint8Array(bounds.w * bounds.h);
  for (let row = 0; row < bounds.h; row += 1) {
    const from = (bounds.y + row) * imageWidth + bounds.x;
    cropped.set(mask.subarray(from, from + bounds.w), row * bounds.w);
  }
  return cropped;
}

function isSameArea(a: FlipbookCutout, b: FlipbookCutout): boolean {
  return (
    Math.abs(a.x - b.x) <= 2 &&
    Math.abs(a.y - b.y) <= 2 &&
    Math.abs(a.w - b.w) <= 2 &&
    Math.abs(a.h - b.h) <= 2 &&
    (a.mask ?? "") === (b.mask ?? "")
  );
}

export function FlipbookCutoutEditor({
  open,
  frameId,
  imageUrl,
  imageWidth,
  imageHeight,
  initialCutouts,
  onClose,
  onSaved,
}: {
  open: boolean;
  frameId: number;
  imageUrl: string | null;
  imageWidth: number;
  imageHeight: number;
  initialCutouts: FlipbookCutout[];
  onClose: () => void;
  onSaved: (cutouts: FlipbookCutout[]) => void;
}) {
  const [cutouts, setCutouts] = useState<FlipbookCutout[]>(initialCutouts);
  const [image, setImage] = useState<AlphaImageData | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [wasOpen, setWasOpen] = useState(open);
  const isLoading = Boolean(imageUrl) && !image && !error;

  /* Saat modal dibuka ulang, mulai dari area bolong yang tersimpan. */
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setCutouts(initialCutouts);
      setImage(null);
      setError(null);
      setHint(null);
    }
  }

  /* Piksel PNG dimuat sekali per bukaan. fetch → object URL dipakai supaya
   * canvas tidak ter-taint CORS saat membaca warna di titik klik. */
  useEffect(() => {
    if (!open || !imageUrl) {
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;

    loadImageFromUrl(imageUrl)
      .then(({ image: element, objectUrl: url }) => {
        objectUrl = url;
        if (cancelled) {
          return;
        }
        setImage(
          getImageData(element, element.naturalWidth, element.naturalHeight),
        );
      })
      .catch(() => {
        if (!cancelled) {
          setError("Gagal membaca PNG overlay. Tutup lalu buka lagi.");
        }
      });

    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [open, imageUrl]);

  const dims = image ?? { width: imageWidth, height: imageHeight };
  const hasDims = dims.width > 0 && dims.height > 0;

  const handleStageClick = (event: React.MouseEvent<HTMLImageElement>) => {
    if (!image || image.width <= 0 || image.height <= 0) {
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }
    const x = Math.min(
      image.width - 1,
      Math.max(
        0,
        Math.floor(((event.clientX - rect.left) / rect.width) * image.width),
      ),
    );
    const y = Math.min(
      image.height - 1,
      Math.max(
        0,
        Math.floor(((event.clientY - rect.top) / rect.height) * image.height),
      ),
    );

    const detected = detectArea(image, x, y);
    if (!detected) {
      setHint(null);
      setError("Area tidak ketemu. Klik di bagian yang mau dilubangi.");
      return;
    }
    const { bounds, area } = detected;
    if (area < MIN_AREA_PX) {
      setHint(null);
      setError("Area terlalu kecil. Klik tepat di tengah area bolong.");
      return;
    }
    if (area >= image.width * image.height * MAX_AREA_RATIO) {
      setHint(null);
      setError(
        "Area yang terdeteksi terlalu luas, mungkin latar luar. Klik di dalam area bolong.",
      );
      return;
    }

    const cutout: FlipbookCutout = {
      ...bounds,
      mask: encodeMask(
        cropMask(detected.mask, image.width, bounds),
        bounds.w,
        bounds.h,
      ),
    };
    if (cutouts.some((existing) => isSameArea(existing, cutout))) {
      setHint("Area ini sudah ditandai.");
      setError(null);
      return;
    }

    setCutouts((previous) => sortSlots([...previous, cutout]));
    setError(null);
    setHint("Area bolong ditandai. Klik tanda areanya untuk menghapus.");
  };

  const removeCutout = (index: number) => {
    setCutouts((previous) => previous.filter((_, i) => i !== index));
    setError(null);
    setHint(null);
  };

  const handleSave = async () => {
    if (saving) {
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const result = await saveFlipbookAssetCutoutsAction({
        frameId,
        kind: "cover",
        pageIndex: 0,
        cutouts,
      });
      if (result.status === "error") {
        throw new Error(result.message);
      }
      onSaved(cutouts);
      onClose();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Gagal menyimpan area bolong.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Magic wand area bolong"
      size="lg"
    >
      <div className="space-y-4">
        <div className="rounded-lg border border-[#BF3131]/20 bg-[#FEF3E2]/70 px-3 py-2.5">
          <p className="text-xs leading-relaxed text-[#5B3A32]">
            Klik sekali di area yang mau dilubangi. Magic wand mendeteksi
            bentuk areanya (bebas, tidak harus kotak) dan menandainya dengan
            garis merah putus-putus. Klik tanda area untuk menghapusnya. Area
            ini tampil kosong di layar dan transparan saat PNG sampul diunduh,
            supaya bisa dilubangi saat dicetak.
          </p>
        </div>

        {isLoading ? (
          <p className="text-xs text-neutral-500">Memuat piksel PNG…</p>
        ) : null}

        {imageUrl ? (
          <div className="relative mx-auto w-full max-w-md overflow-hidden rounded-xl border border-neutral-300 bg-[linear-gradient(45deg,#f1f1f1_25%,transparent_25%,transparent_75%,#f1f1f1_75%,#f1f1f1),linear-gradient(45deg,#f1f1f1_25%,transparent_25%,transparent_75%,#f1f1f1_75%,#f1f1f1)] bg-[length:16px_16px] bg-[position:0_0,8px_8px]">
            <img
              src={imageUrl}
              alt="Preview overlay sampul"
              className={`block w-full select-none ${
                image ? "cursor-crosshair" : "cursor-wait"
              }`}
              draggable={false}
              onClick={handleStageClick}
            />

            {hasDims ? (
              <>
                <svg
                  viewBox={`0 0 ${dims.width} ${dims.height}`}
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  aria-hidden="true"
                >
                  {cutouts.map((cutout, index) => (
                    <path
                      key={`cutout-shape-${index}`}
                      d={cutoutPathData(cutout)}
                      fill="rgba(191, 49, 49, 0.24)"
                      stroke="#BF3131"
                      strokeWidth={Math.max(1.5, dims.width / 400)}
                      strokeDasharray={`${Math.max(5, dims.width / 180)} ${Math.max(4, dims.width / 300)}`}
                      strokeLinejoin="round"
                      className="pointer-events-auto cursor-pointer transition hover:fill-[rgba(191,49,49,0.4)]"
                      onClick={() => removeCutout(index)}
                    />
                  ))}
                </svg>
                {cutouts.map((cutout, index) => (
                  <span
                    key={`cutout-badge-${index}`}
                    aria-hidden="true"
                    className="pointer-events-none absolute rounded-br bg-[#BF3131] px-1 text-[9px] font-bold leading-4 text-white"
                    style={{
                      left: `${(cutout.x / dims.width) * 100}%`,
                      top: `${(cutout.y / dims.height) * 100}%`,
                    }}
                  >
                    {index + 1}
                  </span>
                ))}
              </>
            ) : null}
          </div>
        ) : (
          <p className="text-xs text-neutral-500">
            Overlay belum ada. Unggah PNG sampul terlebih dahulu.
          </p>
        )}

        {cutouts.length > 0 ? (
          <ul className="space-y-1">
            {cutouts.map((cutout, index) => (
              <li
                key={`cutout-row-${index}`}
                className="flex items-center justify-between gap-2 rounded-md border border-neutral-200 bg-neutral-50 px-2 py-1 text-xs text-neutral-700"
              >
                <span className="tabular-nums">
                  Area {index + 1} · {cutout.w} × {cutout.h} px
                </span>
                <button
                  type="button"
                  onClick={() => removeCutout(index)}
                  className="font-medium text-[#BF3131] underline"
                >
                  Hapus
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        {hint ? (
          <p className="rounded-lg border border-[#BF3131]/25 bg-[#FEF3E2]/70 px-3 py-2 text-xs font-medium text-[#5B3A32]">
            {hint}
          </p>
        ) : null}

        {error ? (
          <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200 pt-3">
          <div className="flex items-center gap-3">
            <span className="text-xs text-neutral-500">
              {cutouts.length} area bolong
            </span>
            {cutouts.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setCutouts([]);
                  setError(null);
                  setHint(null);
                }}
                disabled={saving}
                className="text-xs font-medium text-[#BF3131] underline disabled:opacity-50"
              >
                Hapus semua
              </button>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-lg border border-neutral-300 px-3 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
              className="rounded-lg bg-[#BF3131] px-4 py-2 text-sm font-semibold text-white hover:bg-[#a52929] disabled:opacity-60"
            >
              {saving ? "Menyimpan..." : "Simpan area bolong"}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
