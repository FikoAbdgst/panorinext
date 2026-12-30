"use client"

import { useCallback, useEffect, useRef, useState, type RefObject } from "react"
import type { FaceLandmarker } from "@mediapipe/tasks-vision"

import {
  createFacePointMapper,
  drawFaceArEffect,
  getFaceCropBounds,
  FACE_LANDMARK_COUNT,
  type FaceArEffectValue,
  type FaceLandmark,
} from "@/lib/booth/face-ar"

export type FaceArStatus = "idle" | "loading" | "ready" | "error"

const WASM_PATH = "/mediapipe/wasm"
const MODEL_PATH = "/models/face_landmarker.task"
/* Sekitar 15 deteksi/detik: cukup mulus untuk overlay wajah tanpa membebani
 * CPU/GPU, terutama saat video call LiveKit berjalan bersamaan. */
const DETECT_INTERVAL_MS = 65
const STALE_FRAME_RETRY_MS = 240
const MAX_INFERENCE_ERRORS = 6

let filesetPromise: ReturnType<
  typeof import("@mediapipe/tasks-vision").FilesetResolver.forVisionTasks
> | null = null

function loadFileset() {
  if (!filesetPromise) {
    filesetPromise = import("@mediapipe/tasks-vision")
      .then((vision) => vision.FilesetResolver.forVisionTasks(WASM_PATH))
      .catch((error) => {
        filesetPromise = null
        throw error
      })
  }
  return filesetPromise
}

async function createFaceLandmarker(
  delegate: "GPU" | "CPU",
): Promise<FaceLandmarker> {
  const vision = await import("@mediapipe/tasks-vision")
  const fileset = await loadFileset()
  return vision.FaceLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL_PATH, delegate },
    runningMode: "VIDEO",
    numFaces: 1,
    outputFaceBlendshapes: false,
    outputFacialTransformationMatrixes: false,
  })
}

/**
 * Deteksi wajah di perangkat dan gambar efek AR ke canvas overlay.
 *
 * Model baru dimuat saat pengguna memilih efek AR (bukan saat halaman
 * dibuka), lalu dilepas ketika efek dikembalikan ke "Tanpa AR" atau komponen
 * unmount. Landmark terakhir disimpan di ref agar bisa dipakai saat capture.
 */
export function useFaceAr({
  enabled,
  effect,
  videoRef,
  overlayRef,
  mirrored,
}: {
  enabled: boolean
  effect: FaceArEffectValue
  videoRef: RefObject<HTMLVideoElement | null>
  overlayRef: RefObject<HTMLCanvasElement | null>
  mirrored: boolean
}): {
  status: FaceArStatus
  landmarksRef: RefObject<FaceLandmark[] | null>
  videoAspectRef: RefObject<number>
  retry: () => void
} {
  const [status, setStatus] = useState<FaceArStatus>("idle")
  const [attempt, setAttempt] = useState(0)
  const landmarksRef = useRef<FaceLandmark[] | null>(null)
  const videoAspectRef = useRef<number>(4 / 3)
  const active = enabled && effect !== "none"
  const retry = useCallback(() => {
    setAttempt((current) => current + 1)
  }, [])

  const latestRef = useRef({ effect, mirrored })

  useEffect(() => {
    latestRef.current = { effect, mirrored }
  }, [effect, mirrored])

  useEffect(() => {
    if (!active) return

    let cancelled = false
    let failed = false
    let landmarker: FaceLandmarker | null = null
    let rafId = 0
    let lastDetectAt = 0
    let lastTimestamp = 0
    let lastVideoTime = -1
    let inferenceErrors = 0

    const clearOverlay = () => {
      const canvas = overlayRef.current
      if (!canvas) return
      const ctx = canvas.getContext("2d")
      if (!ctx) return
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
    }

    const drawOverlay = (landmarks: FaceLandmark[] | null) => {
      const canvas = overlayRef.current
      const video = videoRef.current
      if (!canvas || !video) return
      const width = canvas.clientWidth
      const height = canvas.clientHeight
      if (width <= 0 || height <= 0) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const targetWidth = Math.round(width * dpr)
      const targetHeight = Math.round(height * dpr)
      if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
        canvas.width = targetWidth
        canvas.height = targetHeight
      }
      const ctx = canvas.getContext("2d")
      if (!ctx) return
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)
      if (!landmarks || latestRef.current.effect === "none") return

      const videoAspect =
        video.videoWidth > 0 && video.videoHeight > 0
          ? video.videoWidth / video.videoHeight
          : videoAspectRef.current
      const bounds = getFaceCropBounds(videoAspect, width / height)
      const mapPoint = createFacePointMapper({
        width,
        height,
        mirror: latestRef.current.mirrored,
        ...bounds,
      })
      drawFaceArEffect(ctx, latestRef.current.effect, landmarks, mapPoint)
    }

    const failRuntime = () => {
      if (cancelled || failed) return
      failed = true
      window.cancelAnimationFrame(rafId)
      clearOverlay()
      landmarksRef.current = null
      setStatus("error")
    }

    const tick = (now: number) => {
      if (cancelled || failed || !landmarker) return
      rafId = window.requestAnimationFrame(tick)

      const video = videoRef.current
      if (!video || video.readyState < 2 || video.videoWidth === 0) {
        clearOverlay()
        landmarksRef.current = null
        return
      }
      if (now - lastDetectAt < DETECT_INTERVAL_MS) return
      const sameFrame = video.currentTime === lastVideoTime
      if (sameFrame && now - lastDetectAt < STALE_FRAME_RETRY_MS) return
      lastDetectAt = now
      lastVideoTime = video.currentTime
      videoAspectRef.current = video.videoWidth / video.videoHeight

      const timestampCandidate = Math.max(now, performance.now())
      lastTimestamp = Math.max(lastTimestamp + 0.01, timestampCandidate)

      let landmarks: FaceLandmark[] | null = null
      try {
        const result = landmarker.detectForVideo(video, lastTimestamp)
        const detected = result.faceLandmarks?.[0]
        if (detected && detected.length >= FACE_LANDMARK_COUNT) {
          landmarks = detected
        }
        inferenceErrors = 0
      } catch {
        inferenceErrors += 1
        if (inferenceErrors >= MAX_INFERENCE_ERRORS) failRuntime()
        return
      }

      landmarksRef.current = landmarks
      drawOverlay(landmarks)
    }

    async function boot() {
      await Promise.resolve()
      if (cancelled) return
      setStatus("loading")
      try {
        let instance: FaceLandmarker
        try {
          instance = await createFaceLandmarker("GPU")
        } catch {
          if (cancelled) return
          instance = await createFaceLandmarker("CPU")
        }
        if (cancelled) {
          instance.close()
          return
        }
        landmarker = instance
        setStatus("ready")
        rafId = window.requestAnimationFrame(tick)
      } catch {
        if (cancelled) return
        failRuntime()
      }
    }

    void boot()

    return () => {
      cancelled = true
      window.cancelAnimationFrame(rafId)
      landmarksRef.current = null
      if (landmarker) {
        try {
          landmarker.close()
        } catch {
          /* abaikan: instance sudah dibersihkan */
        }
        landmarker = null
      }
      clearOverlay()
    }
  }, [active, attempt, overlayRef, videoRef])

  return {
    status: active ? status : ("idle" as const),
    landmarksRef,
    videoAspectRef,
    retry,
  }
}
