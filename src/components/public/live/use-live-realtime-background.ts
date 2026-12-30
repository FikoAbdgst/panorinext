"use client";

import { useEffect, useState, type RefObject } from "react";
import type { ImageSegmenter } from "@mediapipe/tasks-vision";

import type { BoothBackground } from "@/lib/backgrounds/types";
import {
  isBackgroundActive,
  uploadedBackgroundImageUrl,
} from "@/lib/booth/backgrounds";
import { getCoverSourceRect } from "@/lib/frames/geometry";

export type RealtimeBackgroundStatus = "idle" | "loading" | "ready" | "error";

const WASM_PATH = "/mediapipe/wasm";
const MODEL_PATH = "/models/selfie_segmenter.tflite";
/* Kanvas keluaran mengikuti rasio bingkai kamera (sel per orang di slot). */
const PREVIEW_MAX_SIZE = 640;
/* Frame kecil untuk segmentasi MediaPipe supaya ringan di CPU/HP. */
const SEG_MAX_SIZE = 384;
const SEGMENT_INTERVAL_MS = 70;
const MASK_LOW = 0.28;
const MASK_HIGH = 0.78;
const MAX_INFERENCE_ERRORS = 4;

function fitAspect(aspect: number, maxSize: number): {
  width: number;
  height: number;
} {
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 4 / 3;
  if (safeAspect >= 1) {
    return {
      width: maxSize,
      height: Math.max(1, Math.round(maxSize / safeAspect)),
    };
  }
  return {
    width: Math.max(1, Math.round(maxSize * safeAspect)),
    height: maxSize,
  };
}

let wasmFilesetPromise: ReturnType<
  typeof import("@mediapipe/tasks-vision").FilesetResolver.forVisionTasks
> | null = null;

function loadWasmFileset() {
  if (!wasmFilesetPromise) {
    wasmFilesetPromise = import("@mediapipe/tasks-vision")
      .then((vision) => vision.FilesetResolver.forVisionTasks(WASM_PATH))
      .catch((error) => {
        wasmFilesetPromise = null;
        throw error;
      });
  }
  return wasmFilesetPromise;
}

async function createSegmenter(
  delegate: "GPU" | "CPU",
): Promise<ImageSegmenter> {
  const vision = await import("@mediapipe/tasks-vision");
  const fileset = await loadWasmFileset();
  return vision.ImageSegmenter.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL_PATH, delegate },
    runningMode: "VIDEO",
    outputConfidenceMasks: true,
    outputCategoryMask: false,
  });
}

/**
 * Satu instance segmenter per hook: pratinjau lokal dan video pasangan
 * berjalan bersamaan, jadi tidak boleh berbagi instance yang sama (timestamp
 * inferensi MediaPipe harus naik per instance).
 */
function loadSegmenter(preferCpu = false): Promise<ImageSegmenter> {
  if (preferCpu) return createSegmenter("CPU");
  return createSegmenter("GPU").catch(() => createSegmenter("CPU"));
}

const backgroundImageCache = new Map<string, Promise<HTMLImageElement>>();

function loadBackgroundImage(url: string): Promise<HTMLImageElement> {
  const cached = backgroundImageCache.get(url);
  if (cached) return cached;
  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    fetch(url, { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error("Gagal memuat gambar");
        return res.blob();
      })
      .then((blob) => {
        const objectUrl = URL.createObjectURL(blob);
        const image = new Image();
        image.decoding = "async";
        image.onload = () => {
          URL.revokeObjectURL(objectUrl);
          resolve(image);
        };
        image.onerror = () => {
          URL.revokeObjectURL(objectUrl);
          reject(new Error("Gambar latar gagal dimuat."));
        };
        image.src = objectUrl;
      })
      .catch((err) => {
        backgroundImageCache.delete(url);
        reject(err);
      });
  });
  backgroundImageCache.set(url, promise);
  promise.catch(() => {
    if (backgroundImageCache.get(url) === promise) {
      backgroundImageCache.delete(url);
    }
  });
  return promise;
}


/**
 * Ganti latar kamera secara langsung (realtime) di pratinjau lokal.
 * Segmentasi orang berjalan di perangkat dengan model selfie segmenter
 * MediaPipe; latar pilihan digambar di belakang orang setiap beberapa frame.
 * Latar digambar langsung ke canvas (bukan dibaca per piksel) supaya canvas
 * tidak terblokir aturan keamanan gambar lintas domain.
 */
export function useLiveRealtimeBackground({
  videoRef,
  canvasRef,
  backgroundId,
  backgrounds,
  enabled,
  aspect = 4 / 3,
}: {
  videoRef: RefObject<HTMLVideoElement | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  backgroundId: string;
  backgrounds: BoothBackground[];
  enabled: boolean;
  /** Rasio bingkai kamera per orang di slot frame saat ini. */
  aspect?: number;
}): { active: boolean; status: RealtimeBackgroundStatus } {
  const [status, setStatus] = useState<RealtimeBackgroundStatus>("idle");
  const imageUrl = isBackgroundActive(backgroundId)
    ? uploadedBackgroundImageUrl(backgroundId, backgrounds)
    : null;
  const url = imageUrl ?? "";
  const active = enabled && Boolean(imageUrl);

  useEffect(() => {
    if (!active || !url) return;
    let cancelled = false;
    let rafId = 0;
    let lastSegmentAt = 0;
    let errors = 0;
    let cpuRetryTried = false;
    let segmenter: ImageSegmenter | null = null;
    let backgroundImage: HTMLImageElement | null = null;
    let bgCover = { sx: 0, sy: 0, sw: 0, sh: 0 };
    let mask: Float32Array | null = null;
    let maskW = 0;
    let maskH = 0;
    let maskMap: Int32Array | null = null;
    let maskMapKey = "";
    const previewSize = fitAspect(aspect, PREVIEW_MAX_SIZE);
    const previewWidth = previewSize.width;
    const previewHeight = previewSize.height;
    const segSize = fitAspect(aspect, SEG_MAX_SIZE);
    const segWidth = segSize.width;
    const segHeight = segSize.height;

    const frameCanvas = document.createElement("canvas");
    frameCanvas.width = segWidth;
    frameCanvas.height = segHeight;
    const frameCtx = frameCanvas.getContext("2d", {
      willReadFrequently: true,
    });
    const personCanvas = document.createElement("canvas");
    personCanvas.width = segWidth;
    personCanvas.height = segHeight;
    const personCtx = personCanvas.getContext("2d");

    const fail = () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      setStatus("error");
    };

    const tick = (now: number) => {
      if (cancelled) return;
      rafId = window.requestAnimationFrame(tick);
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas) return;
      if (video.readyState < 2 || video.videoWidth <= 0 || video.videoHeight <= 0) {
        return;
      }
      if (!frameCtx || !personCtx || !backgroundImage) return;
      if (canvas.width !== previewWidth || canvas.height !== previewHeight) {
        canvas.width = previewWidth;
        canvas.height = previewHeight;
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      /* Video diputar cermin seperti pratinjau self-view; latar tidak. */
      const videoCover = getCoverSourceRect(
        video.videoWidth,
        video.videoHeight,
        segWidth,
        segHeight,
      );
      frameCtx.setTransform(1, 0, 0, 1, 0, 0);
      frameCtx.clearRect(0, 0, segWidth, segHeight);
      frameCtx.save();
      frameCtx.translate(segWidth, 0);
      frameCtx.scale(-1, 1);
      frameCtx.drawImage(
        video,
        videoCover.sx,
        videoCover.sy,
        videoCover.sw,
        videoCover.sh,
        0,
        0,
        segWidth,
        segHeight,
      );
      frameCtx.restore();

      /* Segmentasi memakai frame pratinjau yang sudah dicermin & dipotong:
       * posisi mask otomatis sama dengan yang terlihat, dan resolusi tetap
       * kecil berapa pun resolusi kamera. */
      if (segmenter && now - lastSegmentAt >= SEGMENT_INTERVAL_MS) {
        lastSegmentAt = now;
        try {
          segmenter.segmentForVideo(frameCanvas, now, (result) => {
            try {
              const confidence = result.confidenceMasks?.[0];
              if (confidence) {
                const width = confidence.width;
                const height = confidence.height;
                const data = confidence.getAsFloat32Array();
                if (!mask || maskW !== width || maskH !== height) {
                  mask = new Float32Array(data.length);
                  maskW = width;
                  maskH = height;
                  mask.set(data);
                } else {
                  /* Haluskan antar-frame supaya tepi orang tidak berkedip. */
                  for (let i = 0; i < data.length; i += 1) {
                    mask[i] = mask[i] * 0.45 + data[i] * 0.55;
                  }
                }
              }
            } finally {
              result.close();
            }
          });
          errors = 0;
        } catch {
          errors += 1;
          if (!cpuRetryTried && errors >= 2) {
            /* Delegate GPU kadang membuat inferensi gagal; coba ulang di CPU. */
            cpuRetryTried = true;
            errors = 0;
            try {
              segmenter.close();
            } catch {
              /* abaikan */
            }
            segmenter = null;
            void loadSegmenter(true)
              .then((instance) => {
                if (!cancelled) segmenter = instance;
              })
              .catch(() => {
                if (!cancelled) fail();
              });
          } else if (errors >= MAX_INFERENCE_ERRORS) {
            fail();
            return;
          }
        }
      }

      const frameData = frameCtx.getImageData(0, 0, segWidth, segHeight);

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, previewWidth, previewHeight);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(
        backgroundImage,
        bgCover.sx,
        bgCover.sy,
        bgCover.sw,
        bgCover.sh,
        0,
        0,
        previewWidth,
        previewHeight,
      );

      if (!mask || maskW <= 0 || maskH <= 0) {
        /* Mask belum siap: tampilkan video asli di atas latar. */
        ctx.drawImage(frameCanvas, 0, 0, previewWidth, previewHeight);
        return;
      }

      const mapKey = `${maskW}x${maskH}`;
      if (!maskMap || maskMapKey !== mapKey) {
        maskMap = new Int32Array(segWidth * segHeight);
        for (let y = 0; y < segHeight; y += 1) {
          const my = Math.min(
            maskH - 1,
            Math.max(0, Math.floor(((y + 0.5) / segHeight) * maskH)),
          );
          for (let x = 0; x < segWidth; x += 1) {
            const mx = Math.min(
              maskW - 1,
              Math.max(0, Math.floor(((x + 0.5) / segWidth) * maskW)),
            );
            maskMap[y * segWidth + x] = my * maskW + mx;
          }
        }
        maskMapKey = mapKey;
      }

      /* Simpan hanya piksel orang (alpha = keyakinan mask), lalu tumpuk. */
      const pixels = frameData.data;
      const map = maskMap;
      const range = MASK_HIGH - MASK_LOW;
      for (let i = 0, p = 3; i < map.length; i += 1, p += 4) {
        let alpha = (mask[map[i]] - MASK_LOW) / range;
        if (alpha <= 0) alpha = 0;
        else if (alpha >= 1) alpha = 1;
        pixels[p] = alpha * 255;
      }
      personCtx.putImageData(frameData, 0, 0);
      ctx.drawImage(personCanvas, 0, 0, previewWidth, previewHeight);
    };

    const boot = async () => {
      await Promise.resolve();
      if (cancelled) return;
      setStatus("loading");
      try {
        const [image, instance] = await Promise.all([
          loadBackgroundImage(url),
          loadSegmenter(),
        ]);
        if (cancelled) return;
        backgroundImage = image;
        bgCover = getCoverSourceRect(
          image.naturalWidth || image.width,
          image.naturalHeight || image.height,
          previewWidth,
          previewHeight,
        );
        segmenter = instance;
        setStatus("ready");
        rafId = window.requestAnimationFrame(tick);
      } catch {
        if (!cancelled) setStatus("error");
      }
    };

    void boot();

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      try {
        segmenter?.close();
      } catch {
        /* abaikan */
      }
      segmenter = null;
    };
  }, [active, url, aspect, videoRef, canvasRef]);

  return { active, status };
}
