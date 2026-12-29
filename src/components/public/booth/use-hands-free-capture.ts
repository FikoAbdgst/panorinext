"use client"

import { useEffect, useRef, useState, type RefObject } from "react"
import type { HandLandmarker } from "@mediapipe/tasks-vision"

import {
  HAND_CONNECTIONS,
  HANDS_FREE_HOLD_MS,
  isOpenPalm,
  type HandLandmark,
} from "@/lib/booth/hand-gesture"

export type HandsFreePhase =
  | "off"
  | "loading"
  | "ready"
  | "holding"
  | "release"
  | "paused"
  | "error"

type Runtime = "idle" | "loading" | "ready" | "error"

type UseHandsFreeCaptureOptions = {
  enabled: boolean
  videoRef: RefObject<HTMLVideoElement | null>
  overlayRef: RefObject<HTMLCanvasElement | null>
  /** Saat true (mis. sedang menghitung mundur/memotret), inferensi diistirahatkan. */
  paused: boolean
  mirrored: boolean
  onTrigger: () => void
  onError: (message: string) => void
}

const WASM_PATH = "/mediapipe/wasm"
const MODEL_PATH = "/models/hand_landmarker.task"
/* Sekitar 12-14 deteksi per detik: cukup responsif untuk gestur tahan 550 ms
 * tanpa membebani CPU/GPU perangkat. */
const DETECT_INTERVAL_MS = 55
/* Tangan harus benar-benar turun sebentar sebelum gestur berikutnya diterima. */
const RELEASE_CONFIRM_MS = 220
/* Jeda singkat saat palm sempat hilang satu-dua frame (umum di kamera HP)
 * supaya hitungan tahan tidak direset total. */
const PALM_LOSS_GRACE_MS = 260
/* Bila currentTime macet (umum di sebagian browser HP), tetap jalankan
 * deteksi berkala agar gestur tidak pernah lolos. */
const STALE_FRAME_RETRY_MS = 220
const MAX_INFERENCE_ERRORS = 6

/**
 * Menjalankan deteksi gestur telapak tangan langsung di perangkat saat fitur
 * Hands Free aktif. Model & WASM dimuat malas (lazy) hanya setelah pengguna
 * menyalakan fitur, lalu dihentikan dan dibersihkan ketika dimatikan.
 */
export function useHandsFreeCapture({
  enabled,
  videoRef,
  overlayRef,
  paused,
  mirrored,
  onTrigger,
  onError,
}: UseHandsFreeCaptureOptions): {
  phase: HandsFreePhase
  progress: number
} {
  const [runtime, setRuntime] = useState<Runtime>("idle")
  const [progress, setProgress] = useState(0)
  const [awaitingRelease, setAwaitingRelease] = useState(false)

  const latestRef = useRef({ paused, mirrored, onTrigger, onError })
  useEffect(() => {
    latestRef.current = { paused, mirrored, onTrigger, onError }
  })

  useEffect(() => {
    if (!enabled) return

    let cancelled = false
    let landmarker: HandLandmarker | null = null
    let rafId = 0
    let lastVideoTime = -1
    let lastDetectAt = 0
    let holdStart: number | null = null
    let lastPalmAt = 0
    let awaiting = false
    let inferenceErrors = 0
    let runtimeFailed = false
    let shownProgress = 0

    const setShownProgress = (value: number) => {
      const rounded = Math.round(Math.min(1, Math.max(0, value)) * 20) / 20
      if (rounded === shownProgress) return
      shownProgress = rounded
      setProgress(rounded)
    }

    const clearOverlay = () => {
      const canvas = overlayRef.current
      if (!canvas) return
      const ctx = canvas.getContext("2d")
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height)
    }

    const drawOverlay = (landmarks: HandLandmark[], holding: boolean) => {
      const canvas = overlayRef.current
      const video = videoRef.current
      if (
        !canvas ||
        !video ||
        video.videoWidth === 0 ||
        video.videoHeight === 0
      ) {
        return
      }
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

      /* Video memakai object-cover, jadi landmark dinormalkan ke area gambar
       * yang benar-benar tampil (bukan sekadar lebar/tinggi elemen video). */
      const videoAspect = video.videoWidth / video.videoHeight
      const boxAspect = width / height
      let drawWidth: number
      let drawHeight: number
      let offsetX: number
      let offsetY: number
      if (videoAspect > boxAspect) {
        drawHeight = height
        drawWidth = height * videoAspect
        offsetX = (width - drawWidth) / 2
        offsetY = 0
      } else {
        drawWidth = width
        drawHeight = width / videoAspect
        offsetX = 0
        offsetY = (height - drawHeight) / 2
      }
      const isMirrored = latestRef.current.mirrored
      const points = landmarks.map((point) => {
        const x = point.x * drawWidth + offsetX
        return {
          x: isMirrored ? width - x : x,
          y: point.y * drawHeight + offsetY,
        }
      })

      ctx.save()
      ctx.lineCap = "round"
      ctx.lineJoin = "round"
      ctx.shadowColor = "rgba(42, 10, 10, 0.55)"
      ctx.shadowBlur = 6
      ctx.lineWidth = holding ? 3 : 2
      ctx.strokeStyle = holding ? "#F16767" : "#FEF3E2"
      ctx.beginPath()
      for (const [from, to] of HAND_CONNECTIONS) {
        const a = points[from]
        const b = points[to]
        if (!a || !b) continue
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(b.x, b.y)
      }
      ctx.stroke()
      ctx.restore()

      for (const point of points) {
        ctx.beginPath()
        ctx.arc(point.x, point.y, holding ? 3.2 : 2.4, 0, Math.PI * 2)
        ctx.fillStyle = holding ? "#BF3131" : "#FEF3E2"
        ctx.fill()
        ctx.lineWidth = 1
        ctx.strokeStyle = holding
          ? "#FEF3E2"
          : "rgba(42, 10, 10, 0.55)"
        ctx.stroke()
      }
    }

    const failRuntime = () => {
      if (cancelled || runtimeFailed) return
      runtimeFailed = true
      window.cancelAnimationFrame(rafId)
      clearOverlay()
      setRuntime("error")
      latestRef.current.onError(
        "Detektor gestur gagal dimuat. Coba lagi ya.",
      )
    }

    const tick = (now: number) => {
      if (cancelled || !landmarker) return
      rafId = window.requestAnimationFrame(tick)

      const video = videoRef.current
      if (!video || video.readyState < 2 || video.videoWidth === 0) {
        clearOverlay()
        holdStart = null
        setShownProgress(0)
        return
      }
      if (latestRef.current.paused) {
        clearOverlay()
        holdStart = null
        setShownProgress(0)
        return
      }
      if (now - lastDetectAt < DETECT_INTERVAL_MS) return
      const sameFrame = video.currentTime === lastVideoTime
      if (sameFrame && now - lastDetectAt < STALE_FRAME_RETRY_MS) return
      lastDetectAt = now
      lastVideoTime = video.currentTime

      let landmarks: HandLandmark[] | null = null
      let palm = false
      try {
        const result = landmarker.detectForVideo(video, now)
        const detected = result.landmarks[0]
        if (detected) {
          landmarks = detected
          palm = isOpenPalm(detected)
        }
        inferenceErrors = 0
      } catch {
        inferenceErrors += 1
        if (inferenceErrors >= MAX_INFERENCE_ERRORS) failRuntime()
        return
      }

      let holding = false
      if (palm) {
        lastPalmAt = now
        if (awaiting) {
          /* Tangan belum turun sejak jepretan sebelumnya: tahan dulu. */
          holdStart = null
          lastPalmAt = now
          setShownProgress(0)
        } else {
          if (holdStart === null) holdStart = now
          const held = now - holdStart
          holding = held > 0
          setShownProgress(held / HANDS_FREE_HOLD_MS)
          if (held >= HANDS_FREE_HOLD_MS) {
            holdStart = null
            awaiting = true
            setShownProgress(0)
            setAwaitingRelease(true)
            latestRef.current.onTrigger()
          }
        }
      } else {
        if (holdStart !== null && now - lastPalmAt < PALM_LOSS_GRACE_MS) {
          /* Tahan sebentar: anggap masih memegang gestur. */
          const held = now - holdStart
          holding = held > 0
          setShownProgress(held / HANDS_FREE_HOLD_MS)
        } else {
          holdStart = null
          setShownProgress(0)
        }
        if (awaiting && now - lastPalmAt >= RELEASE_CONFIRM_MS) {
          awaiting = false
          setAwaitingRelease(false)
        }
      }

      if (landmarks) drawOverlay(landmarks, holding)
      else clearOverlay()
    }

    async function boot() {
      /* Beri kesempatan React menyelesaikan commit sebelum mengubah state. */
      await Promise.resolve()
      if (cancelled) return
      setRuntime("loading")
      try {
        const vision = await import("@mediapipe/tasks-vision")
        if (cancelled) return
        const fileset = await vision.FilesetResolver.forVisionTasks(WASM_PATH)
        if (cancelled) return

        const create = (delegate: "GPU" | "CPU") =>
          vision.HandLandmarker.createFromOptions(fileset, {
            baseOptions: {
              modelAssetPath: MODEL_PATH,
              delegate,
            },
            runningMode: "VIDEO",
            numHands: 1,
            /* Ambang lebih rendah agar tangan tetap terbaca di kamera HP
             * dengan cahaya redup atau jarak agak jauh. */
            minHandDetectionConfidence: 0.35,
            minHandPresenceConfidence: 0.35,
            minTrackingConfidence: 0.4,
          })

        let instance: HandLandmarker
        try {
          instance = await create("GPU")
        } catch {
          if (cancelled) return
          instance = await create("CPU")
        }
        if (cancelled) {
          instance.close()
          return
        }

        landmarker = instance
        setAwaitingRelease(false)
        setProgress(0)
        setRuntime("ready")
        rafId = window.requestAnimationFrame(tick)
      } catch {
        if (cancelled) return
        runtimeFailed = true
        setRuntime("error")
        latestRef.current.onError(
          "Detektor gestur gagal dimuat. Coba lagi ya.",
        )
      }
    }

    void boot()

    return () => {
      cancelled = true
      window.cancelAnimationFrame(rafId)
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
  }, [enabled, overlayRef, videoRef])

  let phase: HandsFreePhase
  if (!enabled) phase = "off"
  else if (runtime === "error") phase = "error"
  else if (runtime !== "ready") phase = "loading"
  else if (paused) phase = "paused"
  else if (awaitingRelease) phase = "release"
  else if (progress > 0) phase = "holding"
  else phase = "ready"

  return { phase, progress }
}
