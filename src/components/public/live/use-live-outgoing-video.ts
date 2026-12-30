"use client";

import { useEffect, useRef, type RefObject } from "react";

import {
  applyStripFilterEffects,
  stripFilterCss,
  type StripFilterValue,
} from "@/lib/booth/decorate";
import {
  createFacePointMapper,
  drawFaceArEffect,
  getFaceCropBounds,
  type FaceArEffectValue,
  type FaceLandmark,
} from "@/lib/booth/face-ar";
import { getCoverSourceRect } from "@/lib/frames/geometry";

const MAX_SIZE = 720;
/* Samakan dengan frameRate kamera (CAMERA_OPTIONS) supaya tidak dobel proses. */
const FPS = 24;
const DRAW_INTERVAL_MS = 1000 / FPS;

function fitAspect(aspect: number, maxSize: number) {
  const safe = Number.isFinite(aspect) && aspect > 0 ? aspect : 4 / 3;
  if (safe >= 1) {
    return {
      width: maxSize,
      height: Math.max(1, Math.round(maxSize / safe)),
    };
  }
  return {
    width: Math.max(1, Math.round(maxSize * safe)),
    height: maxSize,
  };
}

/**
 * Olah kamera lokal (filter + efek wajah AR) di satu kanvas lalu hasilnya
 * dipublikasikan ke LiveKit. Pasangan melihat video yang sudah difilter,
 * bukan track kamera mentah. Latar realtime tidak ikut di sini karena kedua
 * sisi sudah memasang latar yang sama ke video pasangan masing-masing.
 * Kanvas keluar tidak dicermin karena video remote sudah dicermin lewat CSS
 * di sisi penerima.
 */
export function useLiveOutgoingVideo({
  enabled,
  previewAspect,
  filter,
  faceEffect,
  videoRef,
  landmarksRef,
  videoAspectRef,
  onTrack,
}: {
  enabled: boolean;
  /** Rasio bingkai kamera per orang di slot frame saat ini. */
  previewAspect: number;
  filter: StripFilterValue;
  faceEffect: FaceArEffectValue;
  videoRef: RefObject<HTMLVideoElement | null>;
  landmarksRef: RefObject<FaceLandmark[] | null>;
  videoAspectRef: RefObject<number>;
  /** Serahkan track kanvas ke koneksi; `null` saat kamera nonaktif. */
  onTrack: (track: MediaStreamTrack | null) => void;
}) {
  const latestRef = useRef({ filter, faceEffect, previewAspect });
  const onTrackRef = useRef(onTrack);
  useEffect(() => {
    latestRef.current = { filter, faceEffect, previewAspect };
    onTrackRef.current = onTrack;
  });

  useEffect(() => {
    if (!enabled) return;
    const video = videoRef.current;
    if (!video) return;

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const initialSize = fitAspect(latestRef.current.previewAspect, MAX_SIZE);
    canvas.width = initialSize.width;
    canvas.height = initialSize.height;

    let captureStream: MediaStream | null = null;
    let captureTrack: MediaStreamTrack | null = null;
    try {
      if (typeof canvas.captureStream === "function") {
        captureStream = canvas.captureStream(FPS);
        captureTrack = captureStream.getVideoTracks()[0] ?? null;
      }
    } catch {
      captureTrack = null;
    }

    // Browser lama tanpa canvas.captureStream: kirim kamera mentah saja.
    if (!captureTrack) {
      const rawStream = video.srcObject;
      const rawTrack =
        rawStream instanceof MediaStream
          ? (rawStream.getVideoTracks()[0] ?? null)
          : null;
      if (!rawTrack) return;
      onTrackRef.current(rawTrack);
      return () => {
        onTrackRef.current(null);
      };
    }

    let cancelled = false;
    let rafId = 0;
    let lastDrawAt = 0;

    const draw = () => {
      const sourceVideo = videoRef.current;
      if (
        !sourceVideo ||
        sourceVideo.readyState < 2 ||
        sourceVideo.videoWidth <= 0 ||
        sourceVideo.videoHeight <= 0
      ) {
        return;
      }
      const latest = latestRef.current;
      const target = fitAspect(latest.previewAspect, MAX_SIZE);
      if (canvas.width !== target.width || canvas.height !== target.height) {
        canvas.width = target.width;
        canvas.height = target.height;
      }
      const width = canvas.width;
      const height = canvas.height;
      const filterCss = stripFilterCss(latest.filter);

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, width, height);
      if (filterCss !== "none") {
        ctx.filter = filterCss;
      }
      const cover = getCoverSourceRect(
        sourceVideo.videoWidth,
        sourceVideo.videoHeight,
        width,
        height,
      );
      ctx.drawImage(
        sourceVideo,
        cover.sx,
        cover.sy,
        cover.sw,
        cover.sh,
        0,
        0,
        width,
        height,
      );
      ctx.restore();
      ctx.filter = "none";

      applyStripFilterEffects(ctx, latest.filter, width, height);

      const effect = latest.faceEffect;
      const landmarks = landmarksRef.current;
      if (effect !== "none" && landmarks && landmarks.length > 0) {
        const rawAspect =
          sourceVideo.videoWidth > 0 && sourceVideo.videoHeight > 0
            ? sourceVideo.videoWidth / sourceVideo.videoHeight
            : videoAspectRef.current;
        const bounds = getFaceCropBounds(rawAspect, width / height);
        const mapPoint = createFacePointMapper({
          width,
          height,
          mirror: false,
          ...bounds,
        });
        drawFaceArEffect(ctx, effect, landmarks, mapPoint);
      }
    };

    const tick = (now: number) => {
      if (cancelled) return;
      rafId = window.requestAnimationFrame(tick);
      if (now - lastDrawAt < DRAW_INTERVAL_MS) return;
      lastDrawAt = now;
      draw();
    };

    onTrackRef.current(captureTrack);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      onTrackRef.current(null);
      try {
        captureTrack.stop();
      } catch {
        // track kanvas mungkin sudah berhenti; abaikan.
      }
      captureStream?.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // abaikan.
        }
      });
    };
  }, [enabled, videoRef, landmarksRef, videoAspectRef]);
}
