/**
 * Perekam klip pendek ("mirip Live Photo") untuk booth photostrip.
 *
 * Kamera dipantulkan ke kanvas kecil dengan filter dan cermin yang sama
 * seperti foto, lalu MediaRecorder merekam klip per slot. Rekaman dimulai
 * saat hitung mundur tersisa 3 detik dan dihentikan tepat sebelum jepretan,
 * sehingga tiap slot mendapat satu file video utuh berdurasi sekitar 3 detik.
 *
 * File dibuat oleh satu sesi MediaRecorder penuh (start -> stop), bukan dengan
 * memotong-motong chunk, supaya struktur MP4 (ftyp/moov + seluruh fragmen)
 * selalu lengkap dan bisa diputar.
 */

import {
  applyStripFilterEffects,
  stripFilterCss,
  type StripFilterValue,
} from "./decorate"

export const LIVE_CLIP_SECONDS = 3

export type LiveClip = {
  blob: Blob
  /** "mp4" (atau "webm" pada browser yang tidak mendukung MP4). */
  extension: string
}

type MimeChoice = {
  mimeType: string
  extension: string
}

type Session = {
  video: HTMLVideoElement
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  stream: MediaStream
  recorder: MediaRecorder
  mime: MimeChoice
  chunks: Blob[]
  raf: number | null
  active: boolean
}

const CLIP_MAX_DIMENSION = 960
const CLIP_FPS = 24
const CLIP_BITRATE = 1_500_000

const MIME_CANDIDATES: MimeChoice[] = [
  { mimeType: "video/mp4", extension: "mp4" },
  { mimeType: "video/mp4;codecs=avc1", extension: "mp4" },
  { mimeType: "video/mp4;codecs=avc1.42E01E", extension: "mp4" },
  { mimeType: "video/webm;codecs=vp9", extension: "webm" },
  { mimeType: "video/webm;codecs=vp8", extension: "webm" },
  { mimeType: "video/webm", extension: "webm" },
]

function getSupportedMimeChoices(): MimeChoice[] {
  if (typeof MediaRecorder === "undefined") return []
  const supported: MimeChoice[] = []
  for (const candidate of MIME_CANDIDATES) {
    try {
      if (MediaRecorder.isTypeSupported(candidate.mimeType)) {
        supported.push(candidate)
      }
    } catch {
      /* coba kandidat berikutnya */
    }
  }
  return supported
}

function supportsCanvasCapture(): boolean {
  return (
    typeof HTMLCanvasElement !== "undefined" &&
    typeof HTMLCanvasElement.prototype.captureStream === "function"
  )
}

/** Apakah browser bisa merekam klip video dari kamera. */
export function canRecordLiveClip(): boolean {
  return (
    typeof window !== "undefined" &&
    supportsCanvasCapture() &&
    getSupportedMimeChoices().length > 0
  )
}

export class LiveClipRecorder {
  private session: Session | null = null
  private filter: StripFilterValue = "none"
  private mirrored = false

  /** Mulai sesi rekaman baru; sesi lama yang belum selesai dibatalkan. */
  start(video: HTMLVideoElement): void {
    this.cancel()
    if (!supportsCanvasCapture()) return

    const choices = getSupportedMimeChoices()
    if (choices.length === 0) return

    const canvas = document.createElement("canvas")
    canvas.width = CLIP_MAX_DIMENSION
    canvas.height = Math.round((CLIP_MAX_DIMENSION * 3) / 4)
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    let stream: MediaStream
    try {
      stream = canvas.captureStream(CLIP_FPS)
    } catch {
      return
    }

    let recorder: MediaRecorder | null = null
    let mime: MimeChoice | null = null
    for (const choice of choices) {
      try {
        recorder = new MediaRecorder(stream, {
          mimeType: choice.mimeType,
          videoBitsPerSecond: CLIP_BITRATE,
        })
        mime = choice
        break
      } catch {
        /* coba kandidat berikutnya */
      }
    }

    if (!recorder || !mime) {
      stream.getTracks().forEach((track) => track.stop())
      return
    }

    const session: Session = {
      video,
      canvas,
      ctx,
      stream,
      recorder,
      mime,
      chunks: [],
      raf: null,
      active: true,
    }
    this.session = session

    recorder.ondataavailable = (event: BlobEvent) => {
      if (event.data && event.data.size > 0) {
        session.chunks.push(event.data)
      }
    }

    try {
      /* Tanpa timeslice: MediaRecorder menulis satu file utuh saat stop. */
      recorder.start()
    } catch {
      stream.getTracks().forEach((track) => track.stop())
      if (this.session === session) this.session = null
      return
    }

    this.drawLoop(session)
  }

  setStyle(filter: StripFilterValue, mirrored: boolean): void {
    this.filter = filter ?? "none"
    this.mirrored = mirrored
  }

  /**
   * Akhiri rekaman dan kembalikan klip yang sudah difinalisasi. Null bila
   * tidak ada rekaman aktif atau hasilnya kosong.
   */
  finishClip(): Promise<LiveClip | null> {
    const session = this.session
    if (!session) return Promise.resolve(null)
    this.session = null

    session.active = false
    if (session.raf !== null && typeof window !== "undefined") {
      window.cancelAnimationFrame(session.raf)
      session.raf = null
    }

    const { recorder, mime, chunks, stream } = session
    return new Promise<LiveClip | null>((resolve) => {
      let settled = false
      const finalize = () => {
        if (settled) return
        settled = true
        recorder.ondataavailable = null
        recorder.onstop = null
        recorder.onerror = null
        stream.getTracks().forEach((track) => track.stop())

        const blob =
          chunks.length > 0 ? new Blob(chunks, { type: mime.mimeType }) : null
        if (!blob || blob.size === 0) {
          resolve(null)
          return
        }
        resolve({ blob, extension: mime.extension })
      }

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          chunks.push(event.data)
        }
      }
      recorder.onstop = finalize
      recorder.onerror = finalize

      try {
        if (recorder.state === "inactive") {
          finalize()
        } else {
          recorder.stop()
        }
      } catch {
        finalize()
      }
    })
  }

  /** Batalkan rekaman tanpa menghasilkan klip. */
  cancel(): void {
    const session = this.session
    if (!session) return
    this.session = null
    session.active = false

    if (session.raf !== null && typeof window !== "undefined") {
      window.cancelAnimationFrame(session.raf)
      session.raf = null
    }

    session.recorder.ondataavailable = null
    session.recorder.onstop = null
    session.recorder.onerror = null
    try {
      if (session.recorder.state !== "inactive") {
        session.recorder.stop()
      }
    } catch {
      /* abaikan */
    }
    session.stream.getTracks().forEach((track) => track.stop())
  }

  /** Alias lama; menghentikan rekaman tanpa menyimpan klip. */
  stop(): void {
    this.cancel()
  }

  private drawLoop = (session: Session): void => {
    if (!session.active || typeof window === "undefined") return
    session.raf = window.requestAnimationFrame(() => this.drawLoop(session))

    const { video, canvas, ctx } = session
    const videoWidth = video.videoWidth
    const videoHeight = video.videoHeight
    if (videoWidth <= 0 || videoHeight <= 0) return

    const scale = Math.min(
      1,
      CLIP_MAX_DIMENSION / Math.max(videoWidth, videoHeight),
    )
    const width = Math.max(2, Math.round(videoWidth * scale))
    const height = Math.max(2, Math.round(videoHeight * scale))
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }

    ctx.save()
    ctx.filter = stripFilterCss(this.filter)
    if (this.mirrored) {
      ctx.translate(width, 0)
      ctx.scale(-1, 1)
    }
    ctx.drawImage(video, 0, 0, videoWidth, videoHeight, 0, 0, width, height)
    ctx.restore()
    applyStripFilterEffects(ctx, this.filter, width, height)
  }
}
