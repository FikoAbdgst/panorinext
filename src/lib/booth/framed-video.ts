import { getCoverSourceRect } from "@/lib/frames/geometry"
import { getSlotRotation } from "@/lib/frames/rotation"
import type { FrameSlot } from "@/lib/frames/types"
import type { LiveClip } from "@/lib/booth/live-clip"
import { loadImage } from "@/lib/frames/image"

export const FRAMED_VIDEO_FPS = 24
export const FRAMED_VIDEO_MAX_DIMENSION = 1080
/** Durasi tetap video hasil unduhan, apa pun panjang klip tiap slot. */
export const FRAMED_VIDEO_SECONDS = 3

export type FramedVideoInput = {
  width: number
  height: number
  slots: FrameSlot[]
  clips: Array<LiveClip | null>
  photos: Array<string | null>
  photoPans: Array<{ x: number; y: number } | null | undefined>
  overlayUrl: string | null
}

export async function composeFramedVideoBlob(
  input: FramedVideoInput,
): Promise<Blob | null> {
  if (typeof document === "undefined" || typeof MediaRecorder === "undefined") {
    return null
  }
  if (!HTMLCanvasElement.prototype.captureStream) return null

  const { width, height, slots, clips, photos, photoPans, overlayUrl } = input

  // Load overlay
  let overlayImage: HTMLImageElement | null = null
  if (overlayUrl) {
    try {
      overlayImage = await loadImage(overlayUrl, true)
    } catch {
      try {
        overlayImage = await loadImage(overlayUrl)
      } catch {
        overlayImage = null
      }
    }
  }

  // Prepare per-slot sources
  type SlotSource =
    | { kind: "video"; video: HTMLVideoElement; url: string }
    | { kind: "image"; image: HTMLImageElement }
    | null

  const slotSources: SlotSource[] = []
  const objectUrls: string[] = []
  let hasAnyClip = false

  for (let i = 0; i < slots.length; i += 1) {
    const clip = clips[i]
    if (clip?.blob) {
      hasAnyClip = true
      const url = URL.createObjectURL(clip.blob)
      objectUrls.push(url)
      const video = document.createElement("video")
      video.src = url
      video.muted = true
      video.playsInline = true
      video.preload = "auto"
      // wait for metadata
      await new Promise<void>((resolve) => {
        const done = () => resolve()
        if (video.readyState >= 1) {
          resolve()
          return
        }
        video.addEventListener("loadedmetadata", done, { once: true })
        video.addEventListener("error", done, { once: true })
        // fallback timeout
        window.setTimeout(done, 3000)
      })
      video.loop = true
      slotSources.push({ kind: "video", video, url })
    } else {
      const photo = photos[i]
      if (photo) {
        try {
          const img = await loadImage(photo)
          slotSources.push({ kind: "image", image: img })
        } catch {
          slotSources.push(null)
        }
      } else {
        slotSources.push(null)
      }
    }
  }

  if (!hasAnyClip) {
    // cleanup
    objectUrls.forEach((u) => URL.revokeObjectURL(u))
    return null
  }

  // Scale canvas
  const scale = Math.min(1, FRAMED_VIDEO_MAX_DIMENSION / Math.max(width, height))
  const canvasW = Math.max(2, Math.round(width * scale))
  const canvasH = Math.max(2, Math.round(height * scale))

  const canvas = document.createElement("canvas")
  canvas.width = canvasW
  canvas.height = canvasH
  const ctx = canvas.getContext("2d")
  if (!ctx) {
    objectUrls.forEach((u) => URL.revokeObjectURL(u))
    return null
  }

  // mime choice
  const choices = ["video/mp4", "video/mp4;codecs=avc1", "video/webm;codecs=vp9", "video/webm"]
  let mime = "video/webm"
  for (const c of choices) {
    try {
      if (MediaRecorder.isTypeSupported(c)) {
        mime = c
        break
      }
    } catch {
      /* ignore */
    }
  }
  // prefer mp4
  const mp4Choices = choices.filter((c) => c.startsWith("video/mp4"))
  for (const c of mp4Choices) {
    try {
      if (MediaRecorder.isTypeSupported(c)) {
        mime = c
        break
      }
    } catch {
      /* ignore */
    }
  }

  const stream = canvas.captureStream(FRAMED_VIDEO_FPS)
  const recorder = new MediaRecorder(stream, {
    mimeType: mime,
    videoBitsPerSecond: 2_500_000,
  })

  const chunks: Blob[] = []
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data)
  }

  // Start videos
  for (const src of slotSources) {
    if (src?.kind === "video") {
      try {
        src.video.currentTime = 0
        await src.video.play().catch(() => {})
      } catch {
        /* ignore */
      }
    }
  }

  const startedAt = performance.now()
  const totalMs = FRAMED_VIDEO_SECONDS * 1000 + 250

  return new Promise<Blob | null>((resolve) => {
    let stopped = false
    const finalize = () => {
      if (stopped) return
      stopped = true
      try {
        recorder.ondataavailable = null
        recorder.onstop = null
        recorder.onerror = null
      } catch {
        /* ignore */
      }
      stream.getTracks().forEach((t) => t.stop())
      slotSources.forEach((s) => {
        if (s?.kind === "video") {
          try {
            s.video.pause()
            s.video.removeAttribute("src")
            s.video.load()
          } catch {
            /* ignore */
          }
        }
      })
      objectUrls.forEach((u) => URL.revokeObjectURL(u))

      const blob =
        chunks.length > 0
          ? new Blob(chunks, { type: mime })
          : null
      resolve(blob && blob.size > 0 ? blob : null)
    }

    recorder.onstop = finalize
    recorder.onerror = finalize

    const draw = () => {
      if (stopped) return
      const elapsed = (performance.now() - startedAt) / 1000
      if (elapsed >= FRAMED_VIDEO_SECONDS) {
        // stop
        try {
          if (recorder.state !== "inactive") recorder.stop()
          else finalize()
        } catch {
          finalize()
        }
        return
      }

      ctx.clearRect(0, 0, canvasW, canvasH)
      ctx.fillStyle = "#FEF3E2"
      ctx.fillRect(0, 0, canvasW, canvasH)

      slots.forEach((slot, index) => {
        const src = slotSources[index]
        if (!src) return
        let source: CanvasImageSource
        let sw = 0
        let sh = 0
        if (src.kind === "video") {
          source = src.video
          /* Klip yang lebih pendek dari 3 detik diulang dari awal. */
          if (src.video.ended) {
            src.video.currentTime = 0
            void src.video.play().catch(() => {})
          }
          const vw = src.video.videoWidth
          const vh = src.video.videoHeight
          if (vw <= 0 || vh <= 0) return
          sw = vw
          sh = vh
        } else {
          source = src.image
          sw = src.image.naturalWidth || src.image.width
          sh = src.image.naturalHeight || src.image.height
        }
        if (sw <= 0 || sh <= 0) return

        const pan = photoPans[index]
        const { sx, sy, sw: cropW, sh: cropH } = getCoverSourceRect(
          sw,
          sh,
          slot.w * scale,
          slot.h * scale,
          pan?.x ?? 0,
          pan?.y ?? 0,
        )

        const rotation = getSlotRotation(slot)
        const dx = slot.x * scale
        const dy = slot.y * scale
        const dw = slot.w * scale
        const dh = slot.h * scale

        if (!rotation) {
          ctx.drawImage(source, sx, sy, cropW, cropH, dx, dy, dw, dh)
          return
        }
        ctx.save()
        ctx.translate(dx + dw / 2, dy + dh / 2)
        ctx.rotate((rotation * Math.PI) / 180)
        ctx.drawImage(source, sx, sy, cropW, cropH, -dw / 2, -dh / 2, dw, dh)
        ctx.restore()
      })

      if (overlayImage) {
        ctx.drawImage(overlayImage, 0, 0, canvasW, canvasH)
      }

      requestAnimationFrame(draw)
    }

    try {
      recorder.start()
    } catch {
      finalize()
      return
    }
    requestAnimationFrame(draw)

    // safety stop
    window.setTimeout(() => {
      if (!stopped) {
        try {
          if (recorder.state !== "inactive") recorder.stop()
          else finalize()
        } catch {
          finalize()
        }
      }
    }, totalMs)
  })
}
