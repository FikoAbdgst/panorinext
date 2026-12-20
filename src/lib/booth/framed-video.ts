import { getCoverSourceRect } from "@/lib/frames/geometry"
import { getSlotRotation } from "@/lib/frames/rotation"
import type { FrameSlot } from "@/lib/frames/types"
import type { LiveClip } from "@/lib/booth/live-clip"
import { loadImage } from "@/lib/frames/image"

export const FRAMED_VIDEO_FPS = 24
export const FRAMED_VIDEO_MAX_DIMENSION = 1080
/** Durasi tetap video hasil unduhan, apa pun panjang klip tiap slot. */
export const FRAMED_VIDEO_SECONDS = 3
/* Rekaman diberi ekor sedikit lebih panjang dari 3 detik agar durasi file
 * tidak jatuh di bawah 3 detik dan pemutar tetap menampilkan 00:03. */
const FRAMED_VIDEO_RECORD_SECONDS = FRAMED_VIDEO_SECONDS + 0.08
/** Jeda setelah frame terakhir digambar agar stream sempat menangkapnya. */
const FRAMED_VIDEO_FLUSH_MS = 60
/** Batas memori frame klip yang disimpan di memori. */
const FRAME_MEMORY_BUDGET = 64 * 1024 * 1024
/** Kecepatan putar saat mengambil frame klip (dibaca bertahap per slot). */
const EXTRACT_PLAYBACK_RATE = 2

export type FramedVideoInput = {
  width: number
  height: number
  slots: FrameSlot[]
  clips: Array<LiveClip | null>
  photos: Array<string | null>
  photoPans: Array<{ x: number; y: number } | null | undefined>
  overlayUrl: string | null
  onProgress?: (done: number, total: number) => void
}

type SlotGeometry = {
  slot: FrameSlot
  dx: number
  dy: number
  dw: number
  dh: number
  rotation: number
}

type PreparedSlot = {
  index: number
  geometry: SlotGeometry
  /** Frame klip yang sudah dipotong sesuai slot (berurutan waktu). */
  frames: ImageBitmap[] | null
  /** Foto statis: dipakai bila slot tidak punya klip / klip gagal dibaca. */
  image: HTMLImageElement | null
}

type CropRect = { sx: number; sy: number; sw: number; sh: number }

/** Tunggu event video (loadeddata/seeked) dengan batas waktu. */
function waitForVideoEvent(
  video: HTMLVideoElement,
  event: string,
  timeoutMs: number,
): Promise<void> {
  return new Promise<void>((resolve) => {
    let settled = false
    let timer = 0
    const finish = () => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      video.removeEventListener(event, finish)
      video.removeEventListener("error", finish)
      resolve()
    }
    video.addEventListener(event, finish)
    video.addEventListener("error", finish)
    timer = window.setTimeout(finish, timeoutMs)
  })
}

async function prepareVideo(url: string): Promise<HTMLVideoElement | null> {
  const video = document.createElement("video")
  video.muted = true
  video.playsInline = true
  video.preload = "auto"
  video.src = url

  if (video.readyState < 2) {
    await waitForVideoEvent(video, "loadeddata", 4000)
  }
  if (video.readyState < 2 || video.videoWidth <= 0 || video.videoHeight <= 0) {
    return null
  }
  return video
}

/**
 * Isi frame yang kosong dengan frame valid terdekat agar panjang daftar frame
 * selalu sama dengan jumlah frame output. Mengembalikan daftar kosong bila
 * tidak ada satu pun frame yang berhasil diambil.
 */
function fillFrameGaps(
  frames: Array<ImageBitmap | null>,
): ImageBitmap[] {
  const firstIndex = frames.findIndex((frame) => frame !== null)
  if (firstIndex === -1) return []
  const result: ImageBitmap[] = []
  let current = frames[firstIndex] as ImageBitmap
  for (let i = 0; i < frames.length; i += 1) {
    const frame = frames[i]
    if (frame) current = frame
    result.push(current)
  }
  return result
}

/**
 * Ambil frame klip sesuai panjang output (3 detik) dengan memutar klip satu
 * kali per slot. Metode ini tidak memakai seek per frame sehingga tidak
 * menghasilkan frame blank dan tidak berat untuk file hasil MediaRecorder
 * yang durasinya kadang tidak terbaca.
 */
async function extractVideoFrames(
  video: HTMLVideoElement,
  crop: CropRect,
  cacheW: number,
  cacheH: number,
  totalFrames: number,
  fps: number,
): Promise<ImageBitmap[]> {
  const canvas = document.createElement("canvas")
  canvas.width = cacheW
  canvas.height = cacheH
  const ctx = canvas.getContext("2d")
  if (!ctx) return []

  const frames: Array<ImageBitmap | null> = new Array(totalFrames).fill(null)

  // Selalu mulai dari awal klip.
  try {
    video.pause()
    if (video.currentTime > 0.01) {
      video.currentTime = 0
      await waitForVideoEvent(video, "seeked", 500)
    }
  } catch {
    /* abaikan */
  }
  if (video.readyState < 2 || video.videoWidth <= 0) return []

  const grab = async (index: number) => {
    try {
      ctx.drawImage(
        video,
        crop.sx,
        crop.sy,
        crop.sw,
        crop.sh,
        0,
        0,
        cacheW,
        cacheH,
      )
      frames[index] = await createImageBitmap(canvas)
    } catch {
      /* lewati frame yang gagal */
    }
  }

  let rate = 1
  try {
    video.loop = true
    video.muted = true
    video.playsInline = true
    video.playbackRate = EXTRACT_PLAYBACK_RATE
    rate = video.playbackRate || EXTRACT_PLAYBACK_RATE
  } catch {
    rate = 1
  }

  try {
    await video.play()
  } catch {
    /* Bila pemutaran ditolak, pakai minimal frame pertama. */
    await grab(0)
    return fillFrameGaps(frames)
  }

  const startedAt = performance.now()
  const timeoutMs = Math.max(
    6000,
    Math.round(((FRAMED_VIDEO_SECONDS / Math.max(0.25, rate)) * 1000) * 2.5) +
      2000,
  )
  let nextIndex = 0
  let wraps = 0
  let lastTime = 0
  let lastAbs = 0
  let lastProgressAt = performance.now()

  await new Promise<void>((resolve) => {
    let settled = false
    let raf = 0
    const finish = () => {
      if (settled) return
      settled = true
      window.cancelAnimationFrame(raf)
      resolve()
    }

    const tick = async () => {
      if (settled) return
      raf = window.requestAnimationFrame(() => {
        void tick()
      })
      try {
        const t = video.currentTime || 0
        if (t + 0.05 < lastTime) wraps += 1
        lastTime = t

        const loopDuration =
          Number.isFinite(video.duration) && video.duration > 0.05
            ? video.duration
            : FRAMED_VIDEO_SECONDS
        const abs = wraps * loopDuration + t
        if (abs > lastAbs + 0.001) lastProgressAt = performance.now()
        if (abs > lastAbs) lastAbs = abs

        while (
          nextIndex < totalFrames &&
          abs + 0.6 / fps >= nextIndex / fps
        ) {
          const index = nextIndex
          nextIndex += 1
          await grab(index)
        }

        if (nextIndex >= totalFrames) {
          finish()
          return
        }

        if (video.ended) {
          try {
            video.currentTime = 0
            await video.play()
          } catch {
            finish()
            return
          }
        } else if (video.paused) {
          try {
            await video.play()
          } catch {
            finish()
            return
          }
        }

        const now = performance.now()
        if (now - startedAt > timeoutMs) finish()
        /* Klip macet di satu posisi: hentikan agar tidak menunggu lama. */
        else if (now - lastProgressAt > 2500) finish()
      } catch {
        finish()
      }
    }
    raf = window.requestAnimationFrame(() => {
      void tick()
    })
  })

  try {
    video.pause()
  } catch {
    /* abaikan */
  }

  const captured = frames.filter((frame) => frame !== null).length
  /* Terlalu sedikit frame berarti klip tidak terbaca normal; pakai foto. */
  if (captured < Math.max(2, Math.ceil(totalFrames / 4))) {
    frames.forEach((frame) => {
      try {
        frame?.close()
      } catch {
        /* abaikan */
      }
    })
    return []
  }
  return fillFrameGaps(frames)
}

export async function composeFramedVideoBlob(
  input: FramedVideoInput,
): Promise<Blob | null> {
  if (typeof document === "undefined" || typeof MediaRecorder === "undefined") {
    return null
  }
  if (!HTMLCanvasElement.prototype.captureStream) return null

  const {
    width,
    height,
    slots,
    clips,
    photos,
    photoPans,
    overlayUrl,
    onProgress,
  } = input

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

  // Scale canvas
  const scale = Math.min(
    1,
    FRAMED_VIDEO_MAX_DIMENSION / Math.max(width, height),
  )
  const canvasW = Math.max(2, Math.round(width * scale))
  const canvasH = Math.max(2, Math.round(height * scale))

  const geometries: SlotGeometry[] = slots.map((slot) => ({
    slot,
    dx: slot.x * scale,
    dy: slot.y * scale,
    dw: Math.max(1, slot.w * scale),
    dh: Math.max(1, slot.h * scale),
    rotation: getSlotRotation(slot),
  }))

  const fps = FRAMED_VIDEO_FPS
  const totalFrames = Math.max(1, Math.round(FRAMED_VIDEO_SECONDS * fps))

  /* Batasi resolusi cache frame klip agar total memori tidak melebihi batas,
   * berapa pun jumlah slot dalam frame. FPS output tetap 24. */
  let videoArea = 0
  for (let i = 0; i < slots.length; i += 1) {
    if (clips[i]?.blob) {
      videoArea += geometries[i].dw * geometries[i].dh
    }
  }
  const neededBytes = videoArea * totalFrames * 4
  const cacheScale =
    neededBytes > FRAME_MEMORY_BUDGET
      ? Math.sqrt(FRAME_MEMORY_BUDGET / neededBytes)
      : 1

  // Siapkan sumber tiap slot satu per satu (hanya satu video yang dibaca).
  const prepared: PreparedSlot[] = []
  let hasAnySource = false

  for (let i = 0; i < slots.length; i += 1) {
    const geometry = geometries[i]
    const slot = slots[i]
    const clip = clips[i]
    let frames: ImageBitmap[] | null = null
    let usedClip = false

    if (clip?.blob) {
      let url: string | null = null
      let video: HTMLVideoElement | null = null
      try {
        url = URL.createObjectURL(clip.blob)
        video = await prepareVideo(url)
        if (video) {
          const pan = photoPans[i]
          const crop = getCoverSourceRect(
            video.videoWidth,
            video.videoHeight,
            slot.w * scale,
            slot.h * scale,
            pan?.x ?? 0,
            pan?.y ?? 0,
          )
          const cacheW = Math.max(2, Math.round(geometry.dw * cacheScale))
          const cacheH = Math.max(2, Math.round(geometry.dh * cacheScale))
          const extracted = await extractVideoFrames(
            video,
            crop,
            cacheW,
            cacheH,
            totalFrames,
            fps,
          )
          if (extracted.length > 0) {
            frames = extracted
            usedClip = true
            hasAnySource = true
          }
        }
      } catch {
        frames = null
      } finally {
        if (video) {
          try {
            video.pause()
            video.removeAttribute("src")
            video.load()
          } catch {
            /* abaikan */
          }
        }
        if (url) URL.revokeObjectURL(url)
      }
    }

    let image: HTMLImageElement | null = null
    if (!usedClip) {
      const photo = photos[i]
      if (photo) {
        try {
          image = await loadImage(photo)
          hasAnySource = true
        } catch {
          image = null
        }
      }
    }

    prepared.push({ index: i, geometry, frames, image })
    onProgress?.(i + 1, slots.length)
  }

  const closeBitmaps = () => {
    const closed = new Set<ImageBitmap>()
    for (const item of prepared) {
      if (!item.frames) continue
      for (const bitmap of item.frames) {
        if (closed.has(bitmap)) continue
        closed.add(bitmap)
        try {
          bitmap.close()
        } catch {
          /* abaikan */
        }
      }
      item.frames = null
    }
  }

  if (!hasAnySource) {
    closeBitmaps()
    return null
  }

  const canvas = document.createElement("canvas")
  canvas.width = canvasW
  canvas.height = canvasH
  const ctx = canvas.getContext("2d")
  if (!ctx) {
    closeBitmaps()
    return null
  }

  /* Overlay dipanggang sekali ke kanvas agar gambar tiap frame ringan. */
  let overlayCanvas: HTMLCanvasElement | null = null
  if (overlayImage) {
    const temp = document.createElement("canvas")
    temp.width = canvasW
    temp.height = canvasH
    const octx = temp.getContext("2d")
    if (octx) {
      octx.drawImage(overlayImage, 0, 0, canvasW, canvasH)
      overlayCanvas = temp
    }
  }

  // mime choice (utamakan MP4)
  const choices = [
    "video/mp4;codecs=avc1",
    "video/mp4",
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ]
  let mime = "video/webm"
  for (const c of choices) {
    try {
      if (MediaRecorder.isTypeSupported(c)) {
        mime = c
        break
      }
    } catch {
      /* abaikan */
    }
  }

  const stream = canvas.captureStream(fps)
  let recorder: MediaRecorder
  try {
    recorder = new MediaRecorder(stream, {
      mimeType: mime,
      videoBitsPerSecond: 2_500_000,
    })
  } catch {
    try {
      recorder = new MediaRecorder(stream)
    } catch {
      stream.getTracks().forEach((t) => t.stop())
      closeBitmaps()
      return null
    }
  }
  const blobType = recorder.mimeType || mime

  const chunks: Blob[] = []
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data)
  }

  const renderFrame = (frameIndex: number) => {
    ctx.clearRect(0, 0, canvasW, canvasH)
    ctx.fillStyle = "#FEF3E2"
    ctx.fillRect(0, 0, canvasW, canvasH)

    for (const item of prepared) {
      const { geometry, frames, image } = item
      const { slot, dx, dy, dw, dh, rotation } = geometry
      if (frames && frames.length > 0) {
        const bitmap = frames[frameIndex % frames.length]
        if (rotation) {
          ctx.save()
          ctx.translate(dx + dw / 2, dy + dh / 2)
          ctx.rotate((rotation * Math.PI) / 180)
          ctx.drawImage(bitmap, -dw / 2, -dh / 2, dw, dh)
          ctx.restore()
        } else {
          ctx.drawImage(bitmap, dx, dy, dw, dh)
        }
        continue
      }
      if (!image) continue
      const sw = image.naturalWidth || image.width
      const sh = image.naturalHeight || image.height
      if (sw <= 0 || sh <= 0) continue
      const pan = photoPans[item.index]
      const { sx, sy, sw: cropW, sh: cropH } = getCoverSourceRect(
        sw,
        sh,
        slot.w * scale,
        slot.h * scale,
        pan?.x ?? 0,
        pan?.y ?? 0,
      )
      if (!rotation) {
        ctx.drawImage(image, sx, sy, cropW, cropH, dx, dy, dw, dh)
        continue
      }
      ctx.save()
      ctx.translate(dx + dw / 2, dy + dh / 2)
      ctx.rotate((rotation * Math.PI) / 180)
      ctx.drawImage(image, sx, sy, cropW, cropH, -dw / 2, -dh / 2, dw, dh)
      ctx.restore()
    }

    if (overlayCanvas) {
      ctx.drawImage(overlayCanvas, 0, 0)
    }
  }

  return new Promise<Blob | null>((resolve) => {
    let stopped = false
    let stopping = false
    let startedAt = 0
    let frameTimer: number | null = null
    let stopTimer: number | null = null
    let safetyTimer: number | null = null
    let flushTimer: number | null = null

    const clearTimers = () => {
      if (frameTimer !== null) {
        window.clearTimeout(frameTimer)
        frameTimer = null
      }
      if (stopTimer !== null) {
        window.clearTimeout(stopTimer)
        stopTimer = null
      }
      if (safetyTimer !== null) {
        window.clearTimeout(safetyTimer)
        safetyTimer = null
      }
      if (flushTimer !== null) {
        window.clearTimeout(flushTimer)
        flushTimer = null
      }
    }

    const finalize = () => {
      if (stopped) return
      stopped = true
      clearTimers()
      try {
        recorder.ondataavailable = null
        recorder.onstop = null
        recorder.onerror = null
      } catch {
        /* abaikan */
      }
      stream.getTracks().forEach((t) => t.stop())
      closeBitmaps()

      const blob = chunks.length > 0 ? new Blob(chunks, { type: blobType }) : null
      resolve(blob && blob.size > 0 ? blob : null)
    }

    const stopRecording = () => {
      if (stopped || stopping) return
      stopping = true
      clearTimers()
      try {
        const elapsed = (performance.now() - startedAt) / 1000
        renderFrame(Math.floor(elapsed * fps))
      } catch {
        /* abaikan */
      }
      /* Beri waktu captureStream menangkap frame terakhir, lalu hentikan. */
      flushTimer = window.setTimeout(() => {
        flushTimer = null
        try {
          if (recorder.state !== "inactive") recorder.stop()
          else finalize()
        } catch {
          finalize()
        }
      }, FRAMED_VIDEO_FLUSH_MS)
    }

    recorder.onstop = finalize
    recorder.onerror = finalize

    const step = () => {
      if (stopped || stopping) return
      try {
        const elapsed = (performance.now() - startedAt) / 1000
        renderFrame(Math.floor(elapsed * fps))
        const nextIndex = Math.floor(elapsed * fps) + 1
        const delay = Math.max(
          0,
          startedAt + (nextIndex * 1000) / fps - performance.now(),
        )
        frameTimer = window.setTimeout(step, delay)
      } catch {
        /* satu frame gagal digambar: lanjut ke frame berikutnya */
        frameTimer = window.setTimeout(step, Math.max(4, 1000 / fps))
      }
    }

    /* Frame awal digambar sebelum recorder mulai (pemanasan), lalu diulang
     * tepat setelah start. Semua frame berasal dari cache, jadi render tiap
     * frame ringan dan tidak tersendat berapa pun jumlah slot. */
    try {
      renderFrame(0)
    } catch {
      /* abaikan */
    }
    try {
      recorder.start()
    } catch {
      finalize()
      return
    }
    try {
      renderFrame(0)
    } catch {
      /* abaikan */
    }
    startedAt = performance.now()
    step()

    stopTimer = window.setTimeout(
      stopRecording,
      Math.round(FRAMED_VIDEO_RECORD_SECONDS * 1000),
    )
    safetyTimer = window.setTimeout(
      stopRecording,
      Math.round(FRAMED_VIDEO_RECORD_SECONDS * 1000) + 1500,
    )
  })
}
