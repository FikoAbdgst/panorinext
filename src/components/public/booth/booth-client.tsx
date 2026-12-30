"use client"

/* eslint-disable @next/next/no-img-element */

import Image from "next/image"
import { useRouter } from "next/navigation"
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"

import {
  BoothToast,
  type ToastType,
} from "@/components/public/booth/booth-toast"
import {
  CropModal,
  type CropRequest,
} from "@/components/public/booth/crop-modal"
import { BoothDevelopOverlay } from "@/components/public/booth/develop-overlay"
import { FaceArPicker } from "@/components/public/booth/face-ar-picker"
import { FramePickerModal } from "@/components/public/booth/frame-picker-modal"
import { BusyOverlay } from "@/components/public/loading-overlay"
import { incrementFrameUsedAction } from "@/app/booth/actions"
import { StripEditor } from "@/components/public/booth/strip-editor"
import { StripFilterOverlay } from "@/components/public/booth/strip-filter-overlay"
import { useFaceAr } from "@/components/public/booth/use-face-ar"
import { useHandsFreeCapture } from "@/components/public/booth/use-hands-free-capture"
import { WelcomeModal } from "@/components/public/booth/welcome-modal"
import { PrintOrderModal } from "@/components/public/print/print-order-modal"
import { PoseReferenceButton } from "@/components/public/pose-references/pose-reference-button"
import {
  STRIP_FILTERS,
  applyStripFilterEffects,
  composeDecoratedStrip,
  stripFilterCss,
  stripFilterLabel,
  type StripFilterValue,
  type StripOverlay,
} from "@/lib/booth/decorate"
import {
  ORIGINAL_BACKGROUND_ID,
  backgroundLabel,
  isBackgroundActive,
  replacePhotoBackground,
  uploadedBackgroundImageUrl,
} from "@/lib/booth/backgrounds"
import {
  createFacePointMapper,
  drawFaceArEffect,
  faceArLabel,
  type FaceArEffectValue,
} from "@/lib/booth/face-ar"
import type { BoothBackground } from "@/lib/backgrounds/types"
import {
  LIVE_CLIP_SECONDS,
  LiveClipRecorder,
  type LiveClip,
} from "@/lib/booth/live-clip"
import { composeFramedVideoBlob } from "@/lib/booth/framed-video"
import { useSingleSession } from "@/lib/booth/single-session"
import type { BoothFrameOption, BoothSticker } from "@/lib/booth/types"
import { createPoseOverlay } from "@/lib/booth/pose-overlay"
import type { BoothPoseReference } from "@/lib/pose-references/types"
import { STORAGE_BUCKETS } from "@/lib/constants"
import { composeStrip } from "@/lib/frames/compose-strip"
import {
  getCoverObjectPosition,
  getCoverSourceRect,
} from "@/lib/frames/geometry"
import { loadImage } from "@/lib/frames/image"
import { getSlotTransform } from "@/lib/frames/rotation"
import type { FrameSlot } from "@/lib/frames/types"
import { createClient } from "@/lib/supabase/client"

export type BoothFrame = {
  id: number
  name: string
  /** URL publik overlay PNG (frame.frames). */
  imageUrl: string | null
  width: number
  height: number
  slots: FrameSlot[]
  isFree: boolean
}

type ToastState = {
  id: number
  message: string
  type: ToastType
  duration: number
}

const COUNTDOWN_OPTIONS = [3, 5, 10]
const TESTIMONI_EMOJIS = ["😊", "😍", "🤩", "😎", "🥰"]

const FILTER_OPTIONS = STRIP_FILTERS

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FEF3E2]"

const BTN_PRIMARY = `inline-flex min-h-12 items-center justify-center gap-2 rounded-[2px] bg-[#BF3131] px-5 py-3 text-sm font-semibold text-[#FEF3E2] shadow-[3px_3px_0_#7A1C1C] transition duration-200 hover:-translate-y-0.5 hover:bg-[#A02828] hover:shadow-[4px_4px_0_#7A1C1C] active:translate-y-0 disabled:pointer-events-none disabled:opacity-40 ${FOCUS_RING}`

const BTN_SECONDARY = `inline-flex min-h-12 items-center justify-center gap-2 rounded-[2px] border border-[#BF3131]/35 bg-[#FFFBF3]/70 px-5 py-3 text-sm font-semibold text-[#BF3131] transition duration-200 hover:bg-[#FFFBF3] disabled:pointer-events-none disabled:opacity-40 ${FOCUS_RING}`

const BTN_GHOST = `inline-flex min-h-11 items-center justify-center gap-2 rounded-[2px] px-4 py-2.5 text-sm font-semibold text-[#7A3E32] transition duration-200 hover:bg-[#BF3131]/8 hover:text-[#2A0A0A] disabled:pointer-events-none disabled:opacity-40 ${FOCUS_RING}`

const MODAL_OVERLAY =
  "fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-[#2A0A0A]/65 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"

const MODAL_CARD =
  "booth-sheet relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[16px] border border-[#BF3131]/25 bg-[#FFFBF3] p-5 shadow-[0_-18px_50px_-30px_rgba(42,10,10,0.6)] sm:rounded-[3px] sm:p-7 sm:shadow-[0_24px_60px_-30px_rgba(42,10,10,0.55)]"

const MODAL_CLOSE = `absolute right-2.5 top-2.5 flex h-11 w-11 items-center justify-center rounded-[2px] text-[#7A5A50] transition hover:bg-[#BF3131]/8 hover:text-[#2A0A0A] ${FOCUS_RING}`

const INPUT_CLASS = `min-h-11 w-full rounded-[2px] border border-[#BF3131]/30 bg-[#FFFBF3] px-3 py-2.5 text-sm text-[#2A0A0A] placeholder:text-[#9A7568] transition focus:border-[#BF3131] focus:outline-none focus:ring-2 focus:ring-[#BF3131]/20`

type IconName =
  | "auto"
  | "back"
  | "camera"
  | "check"
  | "chevron"
  | "close"
  | "download"
  | "filter"
  | "film"
  | "flash"
  | "frame"
  | "hand"
  | "help"
  | "image"
  | "lock"
  | "mail"
  | "mirror"
  | "print"
  | "reset"
  | "share"
  | "sparkle"
  | "star"
  | "timer"
  | "tools"
  | "upload"

const ICON_PATHS: Record<IconName, ReactNode> = {
  filter: <path d="M3 5h18l-7 8v6l-4 2v-8z" />,
  tools: (
    <>
      <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M18 18h2" />
      <circle cx="16" cy="6" r="2" />
      <circle cx="10" cy="12" r="2" />
      <circle cx="16" cy="18" r="2" />
    </>
  ),
  auto: (
    <>
      <path d="M12 3l1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7z" />
      <path d="M18.5 15.5l.7 2.3 2.3.7-2.3.7-.7 2.3-.7-2.3-2.3-.7 2.3-.7z" />
    </>
  ),
  back: <path d="M15 18l-6-6 6-6" />,
  camera: (
    <>
      <path d="M4 8.5h3l1.5-2h7L17 8.5h3V19H4z" />
      <circle cx="12" cy="13.5" r="3.2" />
    </>
  ),
  check: <path d="M5 12.5l4.5 4.5L20 7" />,
  chevron: <path d="M8 10l4 4 4-4" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  download: (
    <>
      <path d="M12 4v11" />
      <path d="M7.5 10.5L12 15l4.5-4.5" />
      <path d="M4 19h16" />
    </>
  ),
  film: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="1.5" />
      <path d="M7.5 4v16M16.5 4v16M3 9h4.5M3 15h4.5M16.5 9H21M16.5 15H21" />
    </>
  ),
  frame: (
    <>
      <rect x="4" y="3" width="16" height="18" rx="1.5" />
      <path d="M4 9h16M4 15h16" />
    </>
  ),
  flash: <path d="M13 2L4 14h7l-1 8 9-12h-7z" />,
  hand: (
    <>
      <path d="M18 11V6a2 2 0 0 0-4 0" />
      <path d="M14 10V4a2 2 0 0 0-4 0v2" />
      <path d="M10 10.5V5a2 2 0 0 0-4 0v9" />
      <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-1.5a6 6 0 0 1-4.6-2.2l-3.2-3.9a2 2 0 0 1 3-2.6L10 15.5" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.2 9.2a2.8 2.8 0 015.5.9c0 1.9-2.7 2.2-2.7 4" />
      <circle cx="12" cy="17.6" r="0.7" fill="currentColor" stroke="none" />
    </>
  ),
  image: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="1.5" />
      <circle cx="8.5" cy="9.5" r="1.5" />
      <path d="M4 17l5-5 4 4 3-3 4 4" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10" width="14" height="10" rx="1.5" />
      <path d="M8 10V7a4 4 0 018 0v3" />
    </>
  ),
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="1.5" />
      <path d="M3.5 7l8.5 6 8.5-6" />
    </>
  ),
  mirror: (
    <>
      <path d="M12 3v18" />
      <path d="M9 7L4.5 12 9 17" />
      <path d="M15 7l4.5 5L15 17" />
    </>
  ),
  print: (
    <>
      <path d="M7 8V4h10v4" />
      <path d="M7 17H5a2 2 0 01-2-2v-4a2 2 0 012-2h14a2 2 0 012 2v4a2 2 0 01-2 2h-2" />
      <path d="M7 14h10v6H7z" />
    </>
  ),
  reset: (
    <>
      <path d="M4 4v6h6" />
      <path d="M4.6 14a8 8 0 103-9.5L4 10" />
    </>
  ),
  share: (
    <>
      <circle cx="18" cy="5" r="2.5" />
      <circle cx="6" cy="12" r="2.5" />
      <circle cx="18" cy="19" r="2.5" />
      <path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4" />
    </>
  ),
  sparkle: (
    <path d="M12 3l1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6z" />
  ),
  star: (
    <path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" />
  ),
  timer: (
    <>
      <circle cx="12" cy="13" r="8" />
      <path d="M12 9v4l2.5 1.5M9 2h6" />
    </>
  ),
  upload: (
    <>
      <path d="M12 16V4" />
      <path d="M7.5 8.5L12 4l4.5 4.5" />
      <path d="M4 17v3h16v-3" />
    </>
  ),
}

function Icon({
  name,
  className = "h-5 w-5",
  filled = false,
}: {
  name: IconName
  className?: string
  filled?: boolean
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={className}
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {ICON_PATHS[name]}
    </svg>
  )
}

const PANEL_WIDTH = 190
const PANEL_MAX_HEIGHT = 500
/* Simpan resolusi asli kamera (maksimal 2560px) agar detail foto tetap tajam
 * saat dikomposit ke frame HD maupun diunduh per slot. */
const CAPTURE_MAX_DIMENSION = 2560
const STRIP_EXPORT_MIN_WIDTH = 1080
const STRIP_EXPORT_MAX_WIDTH = 3840
const SLOT_EXPORT_MIN_LONG_EDGE = 1080
const GIF_WIDTH = 1440
const GIF_HEIGHT = 1080
const GIF_QUALITY = 5
/* Tahan pointer tanpa menggeser selama ini untuk mengangkat foto ke slot lain. */
const PHOTO_HOLD_MS = 340
const FRAME_BACKGROUND = "#FEF3E2"

function isIosDevice(): boolean {
  if (typeof navigator === "undefined") return false
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  )
}

function isMobileDevice(): boolean {
  if (typeof navigator === "undefined") return false
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent,
  )
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, payload] = dataUrl.split(",")
  const mime = header.slice(header.indexOf(":") + 1, header.indexOf(";"))
  const binary = atob(payload)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new Blob([bytes], { type: mime })
}

async function trimWhiteSideMargins(
  dataUrl: string,
): Promise<{ dataUrl: string; aspectRatio: number }> {
  const image = await loadImage(dataUrl)
  const sampleSize = 512
  const scale = Math.min(
    1,
    sampleSize / Math.max(image.naturalWidth, image.naturalHeight),
  )
  const sample = document.createElement("canvas")
  sample.width = Math.max(1, Math.round(image.naturalWidth * scale))
  sample.height = Math.max(1, Math.round(image.naturalHeight * scale))
  const sampleContext = sample.getContext("2d", { willReadFrequently: true })
  if (!sampleContext) {
    throw new Error("Gagal membaca gambar strip.")
  }
  sampleContext.drawImage(image, 0, 0, sample.width, sample.height)
  const pixels = sampleContext.getImageData(
    0,
    0,
    sample.width,
    sample.height,
  ).data
  const minContentPixels = Math.max(2, Math.ceil(sample.height * 0.005))

  function hasVisibleContent(x: number): boolean {
    let contentPixels = 0
    for (let y = 0; y < sample.height; y += 1) {
      const offset = (y * sample.width + x) * 4
      if (
        pixels[offset] < 242 ||
        pixels[offset + 1] < 242 ||
        pixels[offset + 2] < 242
      ) {
        contentPixels += 1
        if (contentPixels >= minContentPixels) return true
      }
    }
    return false
  }

  let left = 0
  while (left < sample.width && !hasVisibleContent(left)) left += 1
  let right = sample.width - 1
  while (right >= left && !hasVisibleContent(right)) right -= 1

  const cropLeft = Math.floor((left / sample.width) * image.naturalWidth)
  const cropRight = Math.ceil(((right + 1) / sample.width) * image.naturalWidth)
  const margin = Math.ceil(image.naturalWidth * 0.003)
  const sourceX = Math.max(0, cropLeft - margin)
  const sourceWidth = Math.min(
    image.naturalWidth - sourceX,
    cropRight + margin - sourceX,
  )

  if (sourceWidth <= 0 || sourceWidth >= image.naturalWidth) {
    return {
      dataUrl,
      aspectRatio: image.naturalWidth / image.naturalHeight,
    }
  }

  const cropped = document.createElement("canvas")
  cropped.width = sourceWidth
  cropped.height = image.naturalHeight
  const croppedContext = cropped.getContext("2d")
  if (!croppedContext) {
    throw new Error("Gagal memotong sisi putih pada strip.")
  }
  croppedContext.drawImage(
    image,
    sourceX,
    0,
    sourceWidth,
    image.naturalHeight,
    0,
    0,
    sourceWidth,
    image.naturalHeight,
  )

  return {
    dataUrl: cropped.toDataURL("image/png"),
    aspectRatio: sourceWidth / image.naturalHeight,
  }
}

function triggerDownload(href: string, filename: string): void {
  const link = document.createElement("a")
  link.href = href
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type = "image/png",
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob)
          return
        }
        reject(new Error("Gagal membuat gambar"))
      },
      type,
      quality,
    )
  })
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

function isHeicFile(file: File): boolean {
  const name = file.name.toLowerCase()
  return (
    file.type === "image/heic" ||
    file.type === "image/heif" ||
    name.endsWith(".heic") ||
    name.endsWith(".heif")
  )
}

async function prepareImageFile(file: File): Promise<Blob> {
  if (!isHeicFile(file)) {
    return file
  }
  const { default: heic2any } = await import("heic2any")
  const result = await heic2any({
    blob: file,
    toType: "image/jpeg",
    quality: 0.9,
  })
  return Array.isArray(result) ? result[0] : result
}

function fileToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error("Gagal membaca file"))
    reader.readAsDataURL(blob)
  })
}

type BoothClientProps = {
  frame: BoothFrame
  frames: BoothFrameOption[]
  stickers: BoothSticker[]
  poseReferences: BoothPoseReference[]
  backgrounds: BoothBackground[]
  orderId: string | null
  accessExpiresAt: string | null
}

/**
 * Booth menyimpan banyak state sesi (foto, filter, overlay). Dengan Cache
 * Components, Next mempertahankan state itu lewat <Activity> saat pengguna
 * keluar-masuk route. `bfcacheId` berubah pada navigasi baru (mis. dari
 * /frame ke /booth?frame_id=1) tetapi tetap sama saat ganti frame lewat
 * search param, jadi key ini memulai sesi booth yang segar tanpa membuang
 * foto ketika pengguna berganti frame di dalam booth.
 */
export function BoothClient(props: BoothClientProps) {
  const { bfcacheId } = useRouter()
  return <BoothSession key={bfcacheId} {...props} />
}

function BoothSession({
  frame: initialFrame,
  frames,
  stickers,
  poseReferences,
  backgrounds,
  orderId,
  accessExpiresAt,
}: BoothClientProps) {
  const [frame, setFrame] = useState<BoothFrame>(initialFrame)
  const [isFramePickerOpen, setIsFramePickerOpen] = useState(false)
  const [isFrameSwitching, setIsFrameSwitching] = useState(false)
  const [overlays, setOverlays] = useState<StripOverlay[]>([])
  const [stripFilter, setStripFilter] = useState<StripFilterValue>("none")
  const [baseStripImage, setBaseStripImage] = useState<string | null>(null)
  const [isEditorOpen, setIsEditorOpen] = useState(false)
  /* Menandai editor dibuka dari layar hasil, supaya tombol batal kembali ke
   * hasil alih-alih membuang strip yang sudah jadi. */
  const [isEditingFromResult, setIsEditingFromResult] = useState(false)
  const slots = frame.slots
  const totalSlots = slots.length

  const [photos, setPhotos] = useState<Array<string | null>>(() =>
    slots.map(() => null),
  )
  /* Foto asli sebelum dipotong. Dipakai sebagai sumber setiap kali pengguna
   * mengatur ulang potongan, termasuk setelah potongan sebelumnya disimpan. */
  const [originalPhotos, setOriginalPhotos] = useState<Array<string | null>>(() =>
    slots.map(() => null),
  )
  /* Foto sumber sebelum latar AI diganti. Disimpan agar pilihan latar bisa
   * diganti/dibatalkan tanpa memotret ulang. */
  const [sourcePhotos, setSourcePhotos] = useState<Array<string | null>>(() =>
    slots.map(() => null),
  )
  const [backgroundId, setBackgroundId] = useState(ORIGINAL_BACKGROUND_ID)
  const [backgroundBusy, setBackgroundBusy] = useState(false)
  const [backgroundSlow, setBackgroundSlow] = useState(false)
  const [backgroundProgress, setBackgroundProgress] = useState<{
    done: number
    total: number
    percent: number
    text: string
  } | null>(null)
  /* Tampilkan peringatan bila proses latar AI memakan waktu lama (mis. unduhan
   * model pertama kali) agar pengguna tidak mengira aplikasi/jaringan macet. */
  useEffect(() => {
    if (!backgroundBusy) return
    const timer = window.setTimeout(() => setBackgroundSlow(true), 6000)
    return () => window.clearTimeout(timer)
  }, [backgroundBusy])
  /* Posisi fokus foto di dalam slot: -1 (kiri/atas) sampai 1 (kanan/bawah).
   * Disimpan di state halaman karena hanya perlu hidup selama sesi booth dan
   * dipakai untuk preview, unduh per slot, GIF, serta strip final. */
  const [photoPans, setPhotoPans] = useState<Array<{ x: number; y: number }>>(
    () => slots.map(() => ({ x: 0, y: 0 })),
  )
  /* Klip video 3 detik sebelum foto diambil, satu untuk tiap slot. */
  const [photoClips, setPhotoClips] = useState<Array<LiveClip | null>>(() =>
    slots.map(() => null),
  )
  const [isMirrored, setIsMirrored] = useState(true)
  const [filter, setFilter] = useState<StripFilterValue>("none")
  const filterCss = stripFilterCss(filter)
  const [faceEffect, setFaceEffect] = useState<FaceArEffectValue>("none")
  const [countdownSetting, setCountdownSetting] = useState(3)
  const [countdownDisplay, setCountdownDisplay] = useState<string | null>(null)
  const [isFlashEnabled, setIsFlashEnabled] = useState(false)
  const [isFlashVisible, setIsFlashVisible] = useState(false)
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user")
  const [isCapturing, setIsCapturing] = useState(false)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [isMobile, setIsMobile] = useState(false)

  const [retakeIndex, setRetakeIndex] = useState<number | null>(null)
  const [revealedSlot, setRevealedSlot] = useState<number | null>(null)
  const [isResetOpen, setIsResetOpen] = useState(false)
  /* Konfirmasi sebelum kembali ke daftar frame; foto sesi ini akan dibuang. */
  const [isBackConfirmOpen, setIsBackConfirmOpen] = useState(false)

  const [previewImage, setPreviewImage] = useState<string | null>(null)
  const [isPreviewOpen, setIsPreviewOpen] = useState(false)
  const [isPrintOpen, setIsPrintOpen] = useState(false)
  const [isComposing, setIsComposing] = useState(false)
  /* null = mesin diam, preparing = strip dasar sedang disusun sebelum diedit,
   * printing = strip final keluar dari celah photobox. */
  const [developMode, setDevelopMode] = useState<
    "preparing" | "printing" | null
  >(null)
  const [developImage, setDevelopImage] = useState<string | null>(null)
  const [developAspectRatio, setDevelopAspectRatio] = useState<number | null>(
    null,
  )
  const [panningSlot, setPanningSlot] = useState<number | null>(null)
  /* Slot yang sedang diangkat untuk dipindah/ditukar dengan slot lain. */
  const [movingSlot, setMovingSlot] = useState<number | null>(null)
  const [dragPoint, setDragPoint] = useState<{
    x: number
    y: number
  } | null>(null)
  const [dropSlot, setDropSlot] = useState<number | null>(null)
  const [posePreview, setPosePreview] = useState<{
    slotIndex: number
    poseIndex: number
  } | null>(null)
  /* Slot yang dipilih di panel referensi pose; menimpa fokus pratinjau kamera
   * sampai slot kosong berikutnya berubah. */
  const [poseFocus, setPoseFocus] = useState<{
    slot: number
    nextEmptySlot: number
  } | null>(null)
  /* Ukuran area strip diukur dari layout supaya preview frame ikut menyempit
   * di layar kecil dan melebar di kolom yang longgar. */
  const [stripBox, setStripBox] = useState({
    width: PANEL_WIDTH,
    maxHeight: PANEL_MAX_HEIGHT,
  })

  const [gifProgress, setGifProgress] = useState({
    percentage: 0,
    text: "Initializing...",
  })
  const [isGifLoading, setIsGifLoading] = useState(false)

  const [isEmailOpen, setIsEmailOpen] = useState(false)
  const [email, setEmail] = useState("")
  const [isSending, setIsSending] = useState(false)
  const [driveProgress, setDriveProgress] = useState({
    percentage: 0,
    text: "Mempersiapkan upload...",
  })

  const [isTestimoniOpen, setIsTestimoniOpen] = useState(false)
  const [rating, setRating] = useState(0)
  const [emoji, setEmoji] = useState("")
  const [testimoniName, setTestimoniName] = useState("")
  const [testimoniMessage, setTestimoniMessage] = useState("")
  const [testimoniConsent, setTestimoniConsent] = useState(false)
  const [isSubmittingTestimoni, setIsSubmittingTestimoni] = useState(false)

  const [hasGif, setHasGif] = useState(false)
  const [toast, setToast] = useState<ToastState | null>(null)

  const [isWelcomeOpen, setIsWelcomeOpen] = useState(false)
  const [isUploadSlotOpen, setIsUploadSlotOpen] = useState(false)
  const [crop, setCrop] = useState<CropRequest | null>(null)
  const [isAutoCaptureEnabled, setIsAutoCaptureEnabled] = useState(false)
  const [isHandsFreeEnabled, setIsHandsFreeEnabled] = useState(false)
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false)
  const [isToolsPanelOpen, setIsToolsPanelOpen] = useState(false)
  /* Panel ide pose opsional: null = ikut otomatis (terbuka bila sudah ada
   * pose), true/false = pilihan pengguna. */
  const [posePanelOpen, setPosePanelOpen] = useState<boolean | null>(null)
  const [sessionAlert, setSessionAlert] = useState<null | "takeover">(null)

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const faceArCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const handsFreeCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const liveClipRef = useRef<LiveClipRecorder | null>(null)
  const liveStyleRef = useRef<{
    filter: StripFilterValue
    mirrored: boolean
  }>({ filter: "none", mirrored: false })
  const frameRef = useRef<HTMLDivElement | null>(null)
  const stripRowRef = useRef<HTMLDivElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const countdownTimerRef = useRef<number | null>(null)
  const gifBlobRef = useRef<Blob | null>(null)
  const hasShownTestimoniRef = useRef(false)
  const toastIdRef = useRef(0)
  const photosRef = useRef<Array<string | null>>(photos)
  const originalPhotosRef = useRef<Array<string | null>>(originalPhotos)
  const sourcePhotosRef = useRef<Array<string | null>>(sourcePhotos)
  const backgroundIdRef = useRef(backgroundId)
  const backgroundVersionRef = useRef(0)
  /* Snapshot sebelum meja edit dibuka; dipakai untuk membatalkan ganti latar
   * bila pengguna menutup editor tanpa menekan "Keluarkan strip". */
  const editorSnapshotRef = useRef<{
    backgroundId: string
    photos: Array<string | null>
  } | null>(null)
  const panDragRef = useRef<{
    index: number
    pointerId: number
    startX: number
    startY: number
    panX: number
    panY: number
    rect: DOMRect
    moved: boolean
    mode: "pan" | "move"
  } | null>(null)
  const panHoldTimerRef = useRef<number | null>(null)
  const panMovedRef = useRef(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const pendingFileRef = useRef<File | null>(null)
  const isAutoCapturingRef = useRef(false)
  const isSendingEmailRef = useRef(false)
  const countedFrameRef = useRef<number | null>(null)

  const router = useRouter()

  useEffect(() => {
    if (countedFrameRef.current === frame.id) return
    countedFrameRef.current = frame.id
    void incrementFrameUsedAction(frame.id)
  }, [frame.id])

  useEffect(() => {
    photosRef.current = photos
  }, [photos])

  useEffect(() => {
    originalPhotosRef.current = originalPhotos
  }, [originalPhotos])

  useEffect(() => {
    sourcePhotosRef.current = sourcePhotos
  }, [sourcePhotos])

  useEffect(() => {
    backgroundIdRef.current = backgroundId
  }, [backgroundId])

  const frameBackground = useMemo(
    () => ({ imageUrl: frame.imageUrl, name: frame.name }),
    [frame.imageUrl, frame.name],
  )

  const { blocked, forceNewSession } = useSingleSession({
    enabled: !frame.isFree,
    orderId,
    frameId: frame.id,
    onTakeover: () => setSessionAlert("takeover"),
  })

  const goToMainMenu = useCallback(() => {
    router.push("/")
  }, [router])

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem("panoricam-booth-intro") === "seen") {
        return
      }
    } catch {
      return
    }
    const startTimer = window.setTimeout(() => {
      setIsWelcomeOpen(true)
    }, 500)
    return () => window.clearTimeout(startTimer)
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => setIsMobile(isMobileDevice()), 0)
    return () => window.clearTimeout(timer)
  }, [])

  const closeWelcome = useCallback(() => {
    setIsWelcomeOpen(false)
    try {
      window.sessionStorage.setItem("panoricam-booth-intro", "seen")
    } catch {
      return
    }
  }, [])

  useEffect(() => {
    if (!accessExpiresAt) return

    const expiresAt = new Date(accessExpiresAt).getTime()
    if (!Number.isFinite(expiresAt)) return

    let timer: number | null = null

    const scheduleExpiryCheck = () => {
      const remaining = expiresAt - Date.now()
      if (remaining <= 0) {
        router.replace("/premium")
        return
      }

      timer = window.setTimeout(
        scheduleExpiryCheck,
        Math.min(remaining, 60_000),
      )
    }

    scheduleExpiryCheck()

    return () => {
      if (timer !== null) window.clearTimeout(timer)
    }
  }, [accessExpiresAt, router])

  const showToast = useCallback(
    (message: string, type: ToastType = "info", duration = 4000) => {
      toastIdRef.current += 1
      setToast({ id: toastIdRef.current, message, type, duration })
    },
    [],
  )

  const dismissToast = useCallback(() => {
    setToast(null)
  }, [])

  function updateOriginalPhotoAt(index: number, value: string | null) {
    setOriginalPhotos((previous) => {
      const next = [...previous]
      next[index] = value
      return next
    })
    const nextRef = [...originalPhotosRef.current]
    nextRef[index] = value
    originalPhotosRef.current = nextRef
  }

  function updateSourcePhotoAt(index: number, value: string | null) {
    setSourcePhotos((previous) => {
      const next = [...previous]
      next[index] = value
      return next
    })
    const nextRef = [...sourcePhotosRef.current]
    nextRef[index] = value
    sourcePhotosRef.current = nextRef
  }

  /** Proses satu foto dengan latar AI yang sedang aktif (dipakai capture/upload). */
  async function applyBackgroundToSlot(index: number, source: string) {
    const targetBackground = backgroundIdRef.current
    if (!isBackgroundActive(targetBackground)) return
    const version = backgroundVersionRef.current
    setBackgroundSlow(false)
    setBackgroundBusy(true)
    setBackgroundProgress({
      done: 0,
      total: 1,
      percent: 0,
      text: "Menyiapkan pengganti latar…",
    })
    try {
      const backgroundImageUrl = uploadedBackgroundImageUrl(
        targetBackground,
        backgrounds,
      )
      const replaced = await replacePhotoBackground(
        source,
        targetBackground,
        frameBackground,
        (percent, text) => {
          if (
            backgroundVersionRef.current === version &&
            sourcePhotosRef.current[index] === source
          ) {
            setBackgroundProgress({ done: 0, total: 1, percent, text })
          }
        },
        backgroundImageUrl,
      )
      if (
        backgroundVersionRef.current !== version ||
        sourcePhotosRef.current[index] !== source
      ) {
        return
      }
      setPhotos((previous) => {
        const next = [...previous]
        next[index] = replaced
        return next
      })
    } catch {
      if (backgroundVersionRef.current === version) {
        showToast(
          "Latar AI gagal diproses untuk foto ini. Foto tetap memakai latar asli.",
          "warning",
          4200,
        )
      }
    } finally {
      if (backgroundVersionRef.current === version) {
        setBackgroundBusy(false)
        setBackgroundProgress(null)
      }
    }
  }

  async function selectBackground(nextBackgroundId: string) {
    if (
      backgroundBusy ||
      isCapturing ||
      isComposing ||
      isAutoCapturingRef.current
    ) {
      return
    }
    if (nextBackgroundId === backgroundIdRef.current) return

    const version = backgroundVersionRef.current + 1
    backgroundVersionRef.current = version
    backgroundIdRef.current = nextBackgroundId
    setBackgroundId(nextBackgroundId)

    const nextLabel = backgroundLabel(nextBackgroundId, backgrounds)
    const sources = [...sourcePhotosRef.current]
    const indexes = sources
      .map((source, index) => (source ? index : -1))
      .filter((index) => index >= 0)

    if (indexes.length === 0) {
      showToast(
        isBackgroundActive(nextBackgroundId)
          ? `Latar ${nextLabel} dipilih. Foto berikutnya otomatis berganti latar.`
          : "Latar asli dipilih.",
        "info",
        3000,
      )
      return
    }

    setBackgroundSlow(false)
    setBackgroundBusy(true)
    let failedCount = 0
    let nextPhotos = [...photosRef.current]
    try {
      if (!isBackgroundActive(nextBackgroundId)) {
        nextPhotos = sources.map((source) => source)
      } else {
        const backgroundImageUrl = uploadedBackgroundImageUrl(
          nextBackgroundId,
          backgrounds,
        )
        for (let position = 0; position < indexes.length; position += 1) {
          const index = indexes[position]
          const source = sources[index]
          if (!source) continue
          if (backgroundVersionRef.current !== version) return
          setBackgroundProgress({
            done: position,
            total: indexes.length,
            percent: 0,
            text: `Menyiapkan latar ${nextLabel} · foto ${position + 1}/${indexes.length}`,
          })
          try {
            const replaced = await replacePhotoBackground(
              source,
              nextBackgroundId,
              frameBackground,
              (percent, text) => {
                if (backgroundVersionRef.current === version) {
                  setBackgroundProgress({
                    done: position,
                    total: indexes.length,
                    percent,
                    text,
                  })
                }
              },
              backgroundImageUrl,
            )
            if (backgroundVersionRef.current !== version) return
            nextPhotos[index] = replaced
          } catch {
            failedCount += 1
            nextPhotos[index] = source
          }
        }
      }

      if (backgroundVersionRef.current !== version) return
      photosRef.current = nextPhotos
      setPhotos(nextPhotos)

      /* Meja edit terbuka: dasar strip harus ikut diperbarui agar pratinjau
       * dan hasil "Keluarkan strip" memakai latar terbaru. */
      if (isEditorOpen) {
        setBackgroundProgress({
          done: indexes.length,
          total: indexes.length,
          percent: 100,
          text: "Menyusun ulang strip…",
        })
        const rebuilt = await buildStripDataUrl(1.0, nextPhotos)
        if (backgroundVersionRef.current !== version) return
        if (rebuilt) {
          setBaseStripImage(rebuilt)
        }
      }

      if (!isBackgroundActive(nextBackgroundId)) {
        showToast("Latar asli dikembalikan.", "info", 2400)
      } else {
        showToast(
          failedCount > 0
            ? `Latar diganti, tetapi ${failedCount} foto gagal diproses AI dan memakai latar asli.`
            : `Latar foto diganti ke ${nextLabel}.`,
          failedCount > 0 ? "warning" : "success",
          3600,
        )
      }
    } finally {
      if (backgroundVersionRef.current === version) {
        setBackgroundBusy(false)
        setBackgroundProgress(null)
      }
    }
  }

  const applyDecorations = useCallback(
    async (base: string): Promise<string> => {
      if (overlays.length === 0 && stripFilter === "none") return base
      return composeDecoratedStrip(base, overlays, stripFilter, {
        frameWidth: frame.width,
        frameHeight: frame.height,
        slots,
      })
    },
    [frame.height, frame.width, overlays, slots, stripFilter],
  )

  const handlePoseInsert = useCallback(
    async (reference: BoothPoseReference, slotIndex: number) => {
      const overlay = await createPoseOverlay(
        reference,
        slotIndex,
        slots,
        frame.width,
        frame.height,
      )
      setOverlays((current) => [...current, overlay])
      setPoseFocus({
        slot: slotIndex,
        nextEmptySlot: photosRef.current.findIndex((photo) => !photo),
      })
      setPosePanelOpen(true)
      showToast(
        `Pose "${reference.title}" dimasukkan ke Slot ${slotIndex + 1}. Bisa diatur di meja edit.`,
        "success",
      )
    },
    [frame.height, frame.width, showToast, slots],
  )

  const poseOverlays = overlays.filter((overlay) => overlay.type === "pose")
  const poseCountBySlot = slots.map(
    (_, index) =>
      poseOverlays.filter((overlay) => overlay.slotIndex === index).length,
  )
  /* Default: panel terbuka saat sudah ada pose, tertutup saat belum ada —
   * supaya fitur opsional ini tidak memakan ruang sebelum dipakai. */
  const isPosePanelOpen = posePanelOpen ?? false

  const removePoseOverlay = useCallback(
    (id: string) => {
      const target = overlays.find((overlay) => overlay.id === id)
      setOverlays((current) => current.filter((overlay) => overlay.id !== id))
      if (target) {
        showToast(
          `Pose di Slot ${(target.slotIndex ?? 0) + 1} dihapus.`,
          "info",
          2500,
        )
      }
    },
    [overlays, showToast],
  )

  const handleFrameSelect = useCallback(
    async (next: BoothFrameOption) => {
      if (isCapturing || isAutoCapturingRef.current) {
        showToast("Tunggu sebentar, sesi foto sedang berjalan.", "warning")
        return
      }
      setIsFramePickerOpen(false)
      if (next.id === frame.id) return

      /* Tampilkan loading transparan selama frame baru dibaca browser. */
      setIsFrameSwitching(true)
      try {
        if (next.imageUrl) {
          await new Promise<void>((resolve) => {
            const image = new window.Image()
            image.onload = () => resolve()
            image.onerror = () => resolve()
            image.src = next.imageUrl as string
            if (image.complete) resolve()
          })
        }
        await sleep(220)
      } finally {
        /* Lanjut pasang frame walau gambar gagal dimuat. */
      }

      const hasPhotos = photos.some(Boolean)

      /* Frame baru = sesi baru: semua foto, klip, dan edit lama dibuang. */
      if (countdownTimerRef.current !== null) {
        window.clearInterval(countdownTimerRef.current)
        countdownTimerRef.current = null
      }
      liveClipRef.current?.cancel()
      setCountdownDisplay(null)
      setFrame(next)
      backgroundVersionRef.current += 1
      backgroundIdRef.current = ORIGINAL_BACKGROUND_ID
      setBackgroundId(ORIGINAL_BACKGROUND_ID)
      setBackgroundBusy(false)
      setBackgroundProgress(null)
      originalPhotosRef.current = next.slots.map(() => null)
      setOriginalPhotos(next.slots.map(() => null))
      sourcePhotosRef.current = next.slots.map(() => null)
      setSourcePhotos(next.slots.map(() => null))
      setPhotos(next.slots.map(() => null))
      setPhotoPans(next.slots.map(() => ({ x: 0, y: 0 })))
      setPhotoClips(next.slots.map(() => null))
      setRevealedSlot(null)
      setRetakeIndex(null)
      setPreviewImage(null)
      setIsPreviewOpen(false)
      setBaseStripImage(null)
      setIsEditorOpen(false)
      setIsEditingFromResult(false)
      setOverlays([])
      setStripFilter("none")

      try {
        const params = new URLSearchParams(window.location.search)
        params.set("frame_id", String(next.id))
        window.history.replaceState(
          null,
          "",
          `${window.location.pathname}?${params.toString()}`,
        )
      } catch {
        /* URL tidak bisa diubah; sesi booth tetap berjalan */
      }

      const message = hasPhotos
        ? `Frame diganti ke ${next.name}. Foto lama dikosongkan, mulai dari awal.`
        : `Frame diganti ke ${next.name}.`

      setIsFrameSwitching(false)
      showToast(message, "success", 3200)
    },
    [frame.id, isCapturing, photos, showToast],
  )

  useEffect(() => {
    const node = stripRowRef.current
    if (!node) return
    const update = () => {
      const width = node.clientWidth
      if (width <= 0) return
      const maxHeight = Math.min(
        PANEL_MAX_HEIGHT,
        Math.max(280, Math.round(window.innerHeight * 0.52)),
      )
      setStripBox((previous) =>
        previous.width === width && previous.maxHeight === maxHeight
          ? previous
          : { width, maxHeight },
      )
    }
    const raf = window.requestAnimationFrame(update)
    const observer = new ResizeObserver(update)
    observer.observe(node)
    window.addEventListener("resize", update)
    return () => {
      window.cancelAnimationFrame(raf)
      observer.disconnect()
      window.removeEventListener("resize", update)
    }
  }, [])

  const takenCount = photos.filter(Boolean).length
  const allPhotosTaken = takenCount === totalSlots
  const nextEmptySlot = photos.findIndex((photo) => !photo)

  /* Pratinjau pose di sudut kamera mengikuti slot yang dipilih di panel
   * referensi pose, lalu kembali ke slot kosong berikutnya setelah jepretan. */
  const focusedPoseSlot =
    poseFocus && poseFocus.nextEmptySlot === nextEmptySlot
      ? poseFocus.slot
      : null
  const poseHudSlot =
    focusedPoseSlot ?? (nextEmptySlot >= 0 ? nextEmptySlot : null)
  const poseHudOverlays =
    poseHudSlot === null
      ? []
      : poseOverlays.filter(
          (overlay) => (overlay.slotIndex ?? 0) === poseHudSlot,
        )
  const poseHudOverlay =
    poseHudOverlays.length > 0
      ? poseHudOverlays[poseHudOverlays.length - 1]
      : null

  const handlePoseSlotChange = useCallback(
    (slotIndex: number) => {
      setPoseFocus({ slot: slotIndex, nextEmptySlot })
    },
    [nextEmptySlot],
  )

  const scale = useMemo(
    () =>
      Math.min(
        Math.max(0, Math.min(stripBox.width, 264)) / frame.width,
        stripBox.maxHeight / frame.height,
      ),
    [frame.height, frame.width, stripBox],
  )
  const panelWidth = Math.round(frame.width * scale)
  const panelHeight = Math.round(frame.height * scale)
  const showFlashToggle =
    facingMode === "user" || (isMobile && facingMode === "environment")
  /* Flash hanya berlaku saat tombolnya tampil: di Laravel, menyembunyikan tombol
   * flash saat berpindah ke kamera belakang desktop juga mematikan flash. */
  const flashEnabled = showFlashToggle && isFlashEnabled

  /* --- Kamera ------------------------------------------------------------ */

  const getLiveClipRecorder = useCallback((): LiveClipRecorder => {
    if (!liveClipRef.current) liveClipRef.current = new LiveClipRecorder()
    return liveClipRef.current
  }, [])

  useEffect(() => {
    liveStyleRef.current = { filter, mirrored: isMirrored }
    liveClipRef.current?.setStyle(filter, isMirrored)
  }, [filter, isMirrored])

  /** Mulai merekam klip untuk slot yang sedang dihitung mundur. */
  const startSlotClip = useCallback(() => {
    const video = videoRef.current
    if (!video) return
    const recorder = getLiveClipRecorder()
    recorder.setStyle(
      liveStyleRef.current.filter,
      liveStyleRef.current.mirrored,
    )
    recorder.start(video)
  }, [getLiveClipRecorder])

  const stopStream = useCallback(() => {
    liveClipRef.current?.cancel()
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
  }, [])

  const attachStream = useCallback(
    async (stream: MediaStream, mode: "user" | "environment") => {
      streamRef.current = stream
      const video = videoRef.current
      if (video) {
        video.srcObject = stream
        try {
          await video.play()
        } catch {
          /* putar otomatis bisa ditunda browser; elemen tetap menampilkan frame */
        }
      }
      setFacingMode(mode)
      setCameraError(null)
    },
    [],
  )

  const startWebcam = useCallback(
    async (mode: "user" | "environment") => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices) {
        setCameraError("Kamera tidak tersedia di perangkat ini.")
        return
      }

      const requestStream = async (
        target: "user" | "environment",
      ): Promise<MediaStream | null> => {
        const ios = isIosDevice()
        try {
          return await navigator.mediaDevices.getUserMedia({
            video: {
              width: { ideal: ios ? 1920 : 3840 },
              height: { ideal: ios ? 1080 : 2160 },
              aspectRatio: ios ? { exact: 4 / 3 } : { ideal: 4 / 3 },
              facingMode: target,
              frameRate: { ideal: ios ? 24 : 30, max: ios ? 30 : 60 },
            },
            audio: false,
          })
        } catch {
          if (!ios) return null
          try {
            return await navigator.mediaDevices.getUserMedia({
              video: {
                facingMode: target,
                width: { min: 640, ideal: 1280 },
                height: { min: 480, ideal: 720 },
              },
              audio: false,
            })
          } catch {
            return null
          }
        }
      }

      stopStream()

      const stream =
        (await requestStream(mode)) ??
        (mode === "environment" ? await requestStream("user") : null)

      if (!stream) {
        setCameraError(
          "Gagal mengakses kamera. Izinkan kamera di browser, lalu tekan Coba lagi.",
        )
        return
      }

      await attachStream(stream, mode)
    },
    [attachStream, stopStream],
  )

  useEffect(() => {
    /* Ditunda satu tick agar pemanggilan setState pertama tidak terjadi di dalam
     * badan effect (aturan react-hooks/set-state-in-effect). */
    const startTimer = window.setTimeout(() => {
      void startWebcam("user")
    }, 0)
    return () => {
      window.clearTimeout(startTimer)
      stopStream()
      if (countdownTimerRef.current !== null) {
        window.clearInterval(countdownTimerRef.current)
      }
    }
  }, [startWebcam, stopStream])

  /* --- Tangkap foto ------------------------------------------------------ */

  const triggerNativeFlash = useCallback(async (): Promise<boolean> => {
    const track = streamRef.current?.getVideoTracks()[0]
    if (!track) return false
    try {
      const capabilities = track.getCapabilities()
      if (!("torch" in capabilities)) return false
      await track.applyConstraints({
        advanced: [{ torch: true } as unknown as MediaTrackConstraintSet],
      })
      await sleep(1000)
      await track.applyConstraints({
        advanced: [{ torch: false } as unknown as MediaTrackConstraintSet],
      })
      return true
    } catch {
      return false
    }
  }, [])

  const {
    status: faceArStatus,
    landmarksRef: faceArLandmarksRef,
    retry: retryFaceAr,
  } = useFaceAr({
    enabled: !cameraError,
    effect: faceEffect,
    videoRef,
    overlayRef: faceArCanvasRef,
    mirrored: isMirrored,
  })

  const captureImage = useCallback(
    async (target: number) => {
      const video = videoRef.current
      const slot = slots[target]
      if (
        !video ||
        !slot ||
        video.videoWidth === 0 ||
        video.videoHeight === 0
      ) {
        liveClipRef.current?.cancel()
        setIsCapturing(false)
        setCountdownDisplay(null)
        return
      }

      /* Hentikan rekaman slot ini tepat sebelum jepretan. finishClip menunggu
       * MediaRecorder selesai menulis file agar hasil MP4/WebM utuh. */
      const clipPromise =
        liveClipRef.current?.finishClip() ?? Promise.resolve(null)

      // Simpan seluruh frame kamera (tidak langsung dipotong ke rasio slot)
      // supaya pengguna masih bisa memilih area potong lewat Recrop. Penyesuaian
      // ke ukuran frame terjadi saat ditampilkan/dikomposit (mode "cover").
      const videoWidth = video.videoWidth
      const videoHeight = video.videoHeight
      /* Jangan pernah menurunkan resolusi di bawah kemampuan kamera. Hanya
       * batasi sisi terpanjang agar memori perangkat tetap aman. */
      const outputScale = Math.min(
        1,
        CAPTURE_MAX_DIMENSION / Math.max(videoWidth, videoHeight),
      )

      const canvas = document.createElement("canvas")
      canvas.width = Math.round(videoWidth * outputScale)
      canvas.height = Math.round(videoHeight * outputScale)
      const ctx = canvas.getContext("2d")
      if (!ctx) {
        liveClipRef.current?.cancel()
        setIsCapturing(false)
        setCountdownDisplay(null)
        return
      }

      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = "high"
      ctx.save()
      if (isMirrored) {
        ctx.translate(canvas.width, 0)
        ctx.scale(-1, 1)
      }
      const videoFilterCss = stripFilterCss(filter)
      const captureFilters = [
        videoFilterCss !== "none" ? videoFilterCss : "",
        flashEnabled ? "brightness(1.2)" : "",
      ]
        .filter(Boolean)
        .join(" ")
      ctx.filter = captureFilters || "none"
      ctx.drawImage(
        video,
        0,
        0,
        videoWidth,
        videoHeight,
        0,
        0,
        canvas.width,
        canvas.height,
      )
      ctx.restore()
      applyStripFilterEffects(ctx, filter, canvas.width, canvas.height)
      if (faceEffect !== "none") {
        const landmarks = faceArLandmarksRef.current
        if (landmarks && landmarks.length > 0) {
          const mapPoint = createFacePointMapper({
            width: canvas.width,
            height: canvas.height,
            mirror: isMirrored,
            cropX: 0,
            cropY: 0,
            cropWidth: 1,
            cropHeight: 1,
          })
          drawFaceArEffect(ctx, faceEffect, landmarks, mapPoint)
        }
      }

      const dataUrl = canvas.toDataURL("image/png", 1.0)
      updateOriginalPhotoAt(target, dataUrl)
      updateSourcePhotoAt(target, dataUrl)
      setPhotos((previous) => {
        const next = [...previous]
        next[target] = dataUrl
        return next
      })
      setPhotoPanAt(target, 0, 0)

      const targetBackground = backgroundIdRef.current
      if (isBackgroundActive(targetBackground)) {
        const version = backgroundVersionRef.current
        setBackgroundSlow(false)
        setBackgroundBusy(true)
        setBackgroundProgress({
          done: 0,
          total: 1,
          percent: 0,
          text: "Menyiapkan pengganti latar…",
        })
        try {
          const replaced = await replacePhotoBackground(
            dataUrl,
            targetBackground,
            frameBackground,
            (percent, text) => {
              if (backgroundVersionRef.current === version) {
                setBackgroundProgress({ done: 0, total: 1, percent, text })
              }
            },
            uploadedBackgroundImageUrl(targetBackground, backgrounds),
          )
          if (backgroundVersionRef.current === version) {
            setPhotos((previous) => {
              const next = [...previous]
              next[target] = replaced
              return next
            })
          }
        } catch {
          if (backgroundVersionRef.current === version) {
            showToast(
              "Latar AI gagal diproses. Foto tetap memakai latar asli.",
              "warning",
              4200,
            )
          }
        } finally {
          if (backgroundVersionRef.current === version) {
            setBackgroundBusy(false)
            setBackgroundProgress(null)
          }
        }
      }

      const clip = await clipPromise
      if (clip) {
        setPhotoClips((previous) => {
          const next = [...previous]
          next[target] = clip
          return next
        })
      }

      setIsCapturing(false)
      setCountdownDisplay(null)
    },
    [
      backgrounds,
      faceArLandmarksRef,
      faceEffect,
      filter,
      flashEnabled,
      frameBackground,
      isMirrored,
      showToast,
      slots,
    ],
  )

  const captureWithFlash = useCallback(
    async (target: number) => {
      if (!flashEnabled) {
        await captureImage(target)
        return
      }
      if (isMobileDevice() && facingMode === "environment") {
        const usedNativeFlash = await triggerNativeFlash()
        if (usedNativeFlash) {
          await sleep(100)
          await captureImage(target)
          return
        }
      }
      setIsFlashVisible(true)
      await sleep(1000)
      setIsFlashVisible(false)
      await captureImage(target)
    },
    [captureImage, facingMode, flashEnabled, triggerNativeFlash],
  )

  const startCountdown = useCallback(
    (target: number) => {
      if (isCapturing || backgroundBusy) return
      setIsCapturing(true)
      setPoseFocus(null)

      /* Flash menambah ±1 detik sebelum jepretan, jadi rekaman dimulai sedetik
       * lebih lambat agar durasi klip tetap ±3 detik sampai foto ditangkap. */
      const clipLeadSeconds = flashEnabled
        ? Math.max(1, LIVE_CLIP_SECONDS - 1)
        : LIVE_CLIP_SECONDS
      let remaining = countdownSetting
      let clipStarted = false
      const ensureClipStarted = () => {
        if (clipStarted || remaining > clipLeadSeconds) return
        clipStarted = true
        startSlotClip()
      }

      ensureClipStarted()
      setCountdownDisplay(String(remaining))
      countdownTimerRef.current = window.setInterval(() => {
        remaining -= 1
        if (remaining > 0) {
          ensureClipStarted()
          setCountdownDisplay(String(remaining))
          return
        }
        if (countdownTimerRef.current !== null) {
          window.clearInterval(countdownTimerRef.current)
          countdownTimerRef.current = null
        }
        setCountdownDisplay("")
        void captureWithFlash(target)
      }, 1000)
    },
    [
      backgroundBusy,
      captureWithFlash,
      countdownSetting,
      flashEnabled,
      isCapturing,
      startSlotClip,
    ],
  )

  function handleCaptureClick() {
    if (isCapturing || backgroundBusy || allPhotosTaken || isAutoCapturingRef.current) return
    if (isAutoCaptureEnabled) {
      void runAutoCapture()
      return
    }
    const nextEmptySlot = photos.findIndex((photo) => !photo)
    if (nextEmptySlot === -1) return
    startCountdown(nextEmptySlot)
  }

  async function captureWithCountdown(target: number) {
    setPoseFocus(null)
    const clipLeadSeconds = flashEnabled
      ? Math.max(1, LIVE_CLIP_SECONDS - 1)
      : LIVE_CLIP_SECONDS
    let clipStarted = false
    for (let remaining = countdownSetting; remaining > 0; remaining -= 1) {
      if (!clipStarted && remaining <= clipLeadSeconds) {
        clipStarted = true
        startSlotClip()
      }
      setCountdownDisplay(String(remaining))
      await sleep(1000)
    }
    setCountdownDisplay("")
    await captureWithFlash(target)
  }

  async function runAutoCapture() {
    const filled = new Set<number>()
    photosRef.current.forEach((photo, index) => {
      if (photo) filled.add(index)
    })
    const firstEmpty = slots.findIndex((_, index) => !filled.has(index))
    if (firstEmpty === -1) {
      showToast("Semua slot sudah terisi!", "warning")
      setIsAutoCaptureEnabled(false)
      return
    }
    isAutoCapturingRef.current = true
    showToast("Auto dimulai. Foto diambil berurutan.", "info", 3000)
    try {
      let target = firstEmpty
      while (target !== -1 && isAutoCapturingRef.current) {
        await captureWithCountdown(target)
        filled.add(target)
        target = slots.findIndex((_, index) => !filled.has(index))
        /* Tanpa timer antar slot, tetap beri jeda agar tidak diambil serentak. */
        if (target !== -1 && isAutoCapturingRef.current) {
          await sleep(1000)
        }
      }
    } finally {
      isAutoCapturingRef.current = false
      setIsAutoCaptureEnabled(false)
    }
    showToast("Auto selesai.", "success", 3000)
  }

  /* --- Deteksi gestur (hands free) -------------------------------------- */

  const handsFreePaused =
    isCapturing ||
    backgroundBusy ||
    allPhotosTaken ||
    isAutoCapturingRef.current ||
    isWelcomeOpen ||
    isFramePickerOpen ||
    isEditorOpen ||
    isPreviewOpen ||
    isPrintOpen ||
    isEmailOpen ||
    isTestimoniOpen ||
    isUploadSlotOpen ||
    retakeIndex !== null ||
    isResetOpen ||
    isBackConfirmOpen ||
    developMode !== null ||
    isComposing ||
    crop !== null ||
    Boolean(cameraError)

  const handleHandsFreeTrigger = useCallback(() => {
    if (isCapturing || allPhotosTaken || isAutoCapturingRef.current) return
    const target = photosRef.current.findIndex((photo) => !photo)
    if (target === -1) return
    startCountdown(target)
  }, [allPhotosTaken, isCapturing, startCountdown])

  const handleHandsFreeError = useCallback(
    (message: string) => {
      setIsHandsFreeEnabled(false)
      showToast(message, "error", 4500)
    },
    [showToast],
  )

  const handsFree = useHandsFreeCapture({
    enabled: isHandsFreeEnabled,
    videoRef,
    overlayRef: handsFreeCanvasRef,
    paused: handsFreePaused,
    mirrored: isMirrored,
    onTrigger: handleHandsFreeTrigger,
    onError: handleHandsFreeError,
  })

  function toggleHandsFree() {
    if (isCapturing || isAutoCapturingRef.current || cameraError) return
    const next = !isHandsFreeEnabled
    setIsHandsFreeEnabled(next)
    if (next) {
      setIsAutoCaptureEnabled(false)
      showToast(
        "Hands Free aktif: angkat telapak tangan terbuka untuk memotret.",
        "info",
        3800,
      )
    }
  }

  function toggleAutoCapture() {
    const next = !isAutoCaptureEnabled
    setIsAutoCaptureEnabled(next)
    if (next) setIsHandsFreeEnabled(false)
  }

  function setPhotoPanAt(index: number, x: number, y: number) {
    setPhotoPans((previous) => {
      const next = [...previous]
      next[index] = {
        x: Math.min(1, Math.max(-1, x)),
        y: Math.min(1, Math.max(-1, y)),
      }
      return next
    })
  }

  /* Cari slot mana yang berada di bawah pointer saat foto diangkat. */
  function slotIndexAtPoint(clientX: number, clientY: number): number | null {
    const root = frameRef.current
    if (!root) return null
    const boxes = root.querySelectorAll<HTMLElement>("[data-slot-box]")
    for (const box of boxes) {
      const rect = box.getBoundingClientRect()
      if (
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom
      ) {
        const value = Number(box.dataset.slotBox)
        if (Number.isInteger(value)) return value
      }
    }
    return null
  }

  /* Tukar isi dua slot beserta posisi fokusnya, jadi framing tiap foto ikut
   * berpindah bersama fotonya. Slot kosong berarti foto benar-benar dipindah. */
  function swapPhotoSlots(from: number, to: number) {
    if (from === to) return
    const targetHadPhoto = Boolean(photos[to])
    setPhotos((previous) => {
      const next = [...previous]
      const moved = next[from]
      next[from] = next[to]
      next[to] = moved
      return next
    })
    setOriginalPhotos((previous) => {
      const next = [...previous]
      const moved = next[from] ?? null
      next[from] = next[to] ?? null
      next[to] = moved
      return next
    })
    const nextOriginalRef = [...originalPhotosRef.current]
    const movedOriginal = nextOriginalRef[from] ?? null
    nextOriginalRef[from] = nextOriginalRef[to] ?? null
    nextOriginalRef[to] = movedOriginal
    originalPhotosRef.current = nextOriginalRef
    setSourcePhotos((previous) => {
      const next = [...previous]
      const moved = next[from] ?? null
      next[from] = next[to] ?? null
      next[to] = moved
      return next
    })
    const nextSourceRef = [...sourcePhotosRef.current]
    const movedSource = nextSourceRef[from] ?? null
    nextSourceRef[from] = nextSourceRef[to] ?? null
    nextSourceRef[to] = movedSource
    sourcePhotosRef.current = nextSourceRef
    setPhotoPans((previous) => {
      const next = [...previous]
      const moved = next[from]
      next[from] = next[to]
      next[to] = moved
      return next
    })
    setPhotoClips((previous) => {
      const next = [...previous]
      const moved = next[from] ?? null
      next[from] = next[to] ?? null
      next[to] = moved
      return next
    })
    setRevealedSlot(null)
    showToast(
      targetHadPhoto
        ? `Foto slot ${from + 1} ditukar dengan slot ${to + 1}.`
        : `Foto slot ${from + 1} dipindah ke slot ${to + 1}.`,
      "success",
      2200,
    )
  }

  function clearHoldTimer() {
    if (panHoldTimerRef.current !== null) {
      window.clearTimeout(panHoldTimerRef.current)
      panHoldTimerRef.current = null
    }
  }

  function endPhotoDrag() {
    clearHoldTimer()
    panDragRef.current = null
    setPanningSlot(null)
    setMovingSlot(null)
    setDragPoint(null)
    setDropSlot(null)
  }

  function clearPhotoSlot(index: number) {
    setPhotos((previous) => {
      const next = [...previous]
      next[index] = null
      return next
    })
    updateOriginalPhotoAt(index, null)
    updateSourcePhotoAt(index, null)
    setPhotoClips((previous) => {
      const next = [...previous]
      next[index] = null
      return next
    })
    setPhotoPanAt(index, 0, 0)
  }

  function setPhotoAt(index: number, dataUrl: string) {
    updateSourcePhotoAt(index, dataUrl)
    setPhotos((previous) => {
      const next = [...previous]
      next[index] = dataUrl
      return next
    })
    setPhotoPanAt(index, 0, 0)
    void applyBackgroundToSlot(index, dataUrl)
  }

  /** Kembali ke daftar frame; foto yang sudah diambil dibuang bila disetujui. */
  function requestBackToFrames() {
    if (takenCount > 0) {
      setIsBackConfirmOpen(true)
      return
    }
    router.push("/frame")
  }

  function confirmBackToFrames() {
    setIsBackConfirmOpen(false)
    resetPhotos()
    router.push("/frame")
  }

  function resetPhotos() {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current)
      countdownTimerRef.current = null
    }
    liveClipRef.current?.cancel()
    setIsCapturing(false)
    setCountdownDisplay(null)
    backgroundVersionRef.current += 1
    backgroundIdRef.current = ORIGINAL_BACKGROUND_ID
    setBackgroundId(ORIGINAL_BACKGROUND_ID)
    setBackgroundBusy(false)
    setBackgroundProgress(null)
    originalPhotosRef.current = slots.map(() => null)
    setOriginalPhotos(slots.map(() => null))
    sourcePhotosRef.current = slots.map(() => null)
    setSourcePhotos(slots.map(() => null))
    setPhotos(slots.map(() => null))
    setPhotoClips(slots.map(() => null))
    setPhotoPans(slots.map(() => ({ x: 0, y: 0 })))
    setPreviewImage(null)
    setIsPreviewOpen(false)
    setBaseStripImage(null)
    setOverlays([])
    setStripFilter("none")
  }

  /* --- Upload & crop ----------------------------------------------------- */

  function handleUploadClick() {
    const input = fileInputRef.current
    if (!input) return
    input.value = ""
    input.click()
  }

  function handleFileSelected(file: File) {
    pendingFileRef.current = file
    setIsUploadSlotOpen(true)
  }

  async function handleSlotChosen(index: number) {
    const file = pendingFileRef.current
    setIsUploadSlotOpen(false)
    pendingFileRef.current = null
    if (!file) return
    const slot = slots[index]
    if (!slot) return
    try {
      showToast("Mempersiapkan foto...", "info", 2500)
      const prepared = await prepareImageFile(file)
      const src = await fileToDataUrl(prepared)
      setCrop({
        src,
        aspectRatio: slot.w / slot.h,
        mode: "crop",
        onConfirm: (dataUrl) => {
          updateOriginalPhotoAt(index, src)
          setPhotoAt(index, dataUrl)
          setPhotoClips((previous) => {
            const next = [...previous]
            next[index] = null
            return next
          })
          setCrop(null)
        },
      })
    } catch {
      showToast(
        "Gagal memproses file. Gunakan format JPEG/PNG bila HEIC gagal.",
        "error",
      )
    }
  }

  function openRecrop(index: number) {
    /* Selalu potong ulang dari foto asli (hasil upload/jepretan pertama),
     * bukan dari hasil potongan yang sudah disimpan. */
    const photo =
      originalPhotosRef.current[index] ?? sourcePhotos[index] ?? photos[index]
    const slot = slots[index]
    if (!photo || !slot) return
    setCrop({
      src: photo,
      aspectRatio: slot.w / slot.h,
      mode: "recrop",
      onConfirm: (dataUrl) => {
        setPhotoAt(index, dataUrl)
        setCrop(null)
      },
    })
  }

  /* --- Foto tanpa frame per slot ----------------------------------------- */

  /** Potong foto slot (mode cover, resolusi tinggi) menjadi PNG blob. */
  async function buildSlotPhotoBlob(index: number): Promise<Blob | null> {
    const photo = photos[index]
    const slot = slots[index]
    if (!photo || !slot) return null

    const image = await loadImage(photo)
    const sourceWidth = image.naturalWidth || image.width
    const sourceHeight = image.naturalHeight || image.height
    if (sourceWidth <= 0 || sourceHeight <= 0) {
      throw new Error("Ukuran foto tidak valid")
    }

    // Potong dengan mode cover persis seperti yang tampil di slot.
    const pan = photoPans[index] ?? { x: 0, y: 0 }
    const { sx, sy, sw, sh } = getCoverSourceRect(
      sourceWidth,
      sourceHeight,
      slot.w,
      slot.h,
      pan.x,
      pan.y,
    )

    let outputWidth = Math.max(1, Math.round(sw))
    let outputHeight = Math.max(1, Math.round(sh))
    const longEdge = Math.max(outputWidth, outputHeight)
    if (longEdge < SLOT_EXPORT_MIN_LONG_EDGE) {
      const upscale = SLOT_EXPORT_MIN_LONG_EDGE / longEdge
      outputWidth = Math.round(outputWidth * upscale)
      outputHeight = Math.round(outputHeight * upscale)
    }

    const canvas = document.createElement("canvas")
    canvas.width = outputWidth
    canvas.height = outputHeight
    const ctx = canvas.getContext("2d")
    if (!ctx) throw new Error("Canvas tidak tersedia")

    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = "high"
    ctx.drawImage(image, sx, sy, sw, sh, 0, 0, outputWidth, outputHeight)

    return canvasToBlob(canvas, "image/png")
  }

  /* --- Share ------------------------------------------------------------- */

  async function sharePhotoStrip() {
    if (!previewImage) {
      showToast("Tidak ada foto yang siap dibagikan", "error")
      return
    }
    if (
      typeof navigator === "undefined" ||
      typeof navigator.share !== "function"
    ) {
      showToast(
        "Perangkat ini tidak mendukung fitur Share. Silakan unduh saja.",
        "warning",
      )
      return
    }
    try {
      const blob = dataUrlToBlob(previewImage)
      const file = new File([blob], "photo-strip.png", { type: "image/png" })
      const canShareFiles =
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] })
      if (canShareFiles) {
        await navigator.share({
          title: "My Photo Strip",
          text: "Yuk, intip hasil foto dari PanoriCam! Follow @panoricam buat update seru lainnya!",
          files: [file],
        })
      } else {
        await navigator.share({
          title: "My Photo Strip",
          text: "Check out my photo strip!",
          url: window.location.href,
        })
      }
      if (!hasShownTestimoniRef.current) {
        window.setTimeout(() => showTestimoniModal(), 1000)
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return
      }
      showToast("Sharing gagal. Silakan unduh fotonya saja.", "error")
    }
  }

  /* --- Komposit strip ---------------------------------------------------- */

  const buildStripDataUrl = useCallback(
    async (
      quality: number,
      photoOverride?: Array<string | null>,
    ): Promise<string | null> => {
      const currentPhotos = photoOverride ?? photos
      if (currentPhotos.every((photo) => !photo)) return null

      let overlay: CanvasImageSource
      if (frame.imageUrl) {
        overlay = await loadImage(frame.imageUrl, true)
      } else {
        const empty = document.createElement("canvas")
        empty.width = frame.width
        empty.height = frame.height
        overlay = empty
      }

      const photoImages = await Promise.all(
        currentPhotos.map((photo) =>
          photo ? loadImage(photo) : Promise.resolve(null),
        ),
      )

      const composed = composeStrip({
        width: frame.width,
        height: frame.height,
        slots,
        photos: photoImages,
        photosPan: photoPans,
        overlay,
      })

      const output = document.createElement("canvas")
      /* Ekspor mengikuti resolusi asli frame (frame HD biasanya 2160px),
       * tidak lagi dipaksa turun ke 1080px. */
      const outputWidth = Math.min(
        Math.max(frame.width, STRIP_EXPORT_MIN_WIDTH),
        STRIP_EXPORT_MAX_WIDTH,
      )
      const outputScale = outputWidth / frame.width
      output.width = outputWidth
      output.height = Math.round(frame.height * outputScale)
      const ctx = output.getContext("2d")
      if (!ctx) return null

      // Samakan dengan preview /booth: latar putih. PNG frame bisa punya tepi
      // transparan (mis. 1px kiri / 3px bawah) yang menjadi garis putih pada
      // hasil; gambar digambar sedikit lebih besar (overscan) agar tepi
      // transparan itu terdorong keluar kanvas -> hasil penuh tanpa garis putih.
      const overscan = Math.max(2, Math.ceil(outputScale * 4))
      ctx.fillStyle = "#ffffff"
      ctx.fillRect(0, 0, output.width, output.height)
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = "high"
      ctx.drawImage(
        composed,
        -overscan,
        -overscan,
        output.width + overscan * 2,
        output.height + overscan * 2,
      )

      return output.toDataURL("image/png", quality)
    },
    [frame.height, frame.imageUrl, frame.width, photoPans, photos, slots],
  )

  function captureEditorSnapshot() {
    editorSnapshotRef.current = {
      backgroundId: backgroundIdRef.current,
      photos: [...photosRef.current],
    }
  }

  /* --- Finalisasi strip -------------------------------------------------- */

  /**
   * Susun komposit dasar lalu buka meja edit. Animasi strip keluar baru
   * diputar saat pengguna menekan "Keluarkan strip", jadi tidak ada lagi
   * edit setelah strip tercetak.
   */
  async function openStripEditor() {
    if (isComposing || backgroundBusy) return
    setIsComposing(true)
    setDevelopMode("preparing")
    const startedAt = Date.now()
    try {
      const base = await buildStripDataUrl(1.0)
      if (!base) {
        showToast("Belum ada foto untuk disiapkan.", "error")
        return
      }
      captureEditorSnapshot()
      setBaseStripImage(base)
      /* Beri jeda singkat agar layar penyiapan terbaca sebelum lembar edit
       * masuk; komposit resolusi penuh bisa selesai hampir instan. */
      const elapsed = Date.now() - startedAt
      await sleep(Math.max(500, 900 - elapsed))
      setIsEditingFromResult(false)
      setIsEditorOpen(true)
    } catch {
      showToast("Strip gagal disiapkan. Coba lagi.", "error")
    } finally {
      setIsComposing(false)
      setDevelopMode(null)
    }
  }

  /** Putar animasi mesin untuk strip final, lalu buka hasil. */
  async function printStrip(image: string) {
    if (isComposing) return
    setIsComposing(true)
    setIsEditorOpen(false)
    setDevelopMode("printing")
    setDevelopImage(null)
    setDevelopAspectRatio(null)
    try {
      setPreviewImage(image)
      const trimmedImage = await trimWhiteSideMargins(image)
      setDevelopImage(trimmedImage.dataUrl)
      setDevelopAspectRatio(trimmedImage.aspectRatio)
      /* Jeda dihitung dari saat strip terpasang, bukan dari awal komposit:
       * animasi keluar butuh 900ms dan tidak boleh terpotong di perangkat
       * lambat. Tambahkan sedikit waktu agar strip sempat berhenti dulu. */
      await sleep(1050)
      setIsPreviewOpen(true)
    } catch {
      showToast("Gagal mengeluarkan strip. Coba lagi.", "error")
    } finally {
      setIsComposing(false)
      setDevelopMode(null)
    }
  }

  /**
   * Unduh semua hasil sebagai file terpisah (tanpa ZIP): strip PNG,
   * GIF (frame gratis), foto tanpa frame per slot, dan satu klip video MP4.
   */
  async function downloadPhotoBundle() {
    if (isComposing) return
    showToast("Menyiapkan file unduhan…", "info", 4000)
    setIsComposing(true)
    try {
      const base = await buildStripDataUrl(0.9)
      if (!base) {
        showToast("Tidak ada foto yang siap diunduh", "error")
        return
      }
      const image = await applyDecorations(base)
      /* Jangan turunkan base full-res yang sudah dipakai meja edit. */
      setBaseStripImage((current) => current ?? base)
      setPreviewImage(image)

      const files: Array<{ name: string; blob: Blob }> = [
        { name: "Panoricam-strip.png", blob: dataUrlToBlob(image) },
      ]

      if (frame.isFree) {
        try {
          let gifBlob = gifBlobRef.current
          if (!gifBlob) {
            setIsGifLoading(true)
            setGifProgress({ percentage: 0, text: "Membuat GIF HD..." })
            gifBlob = await createGifBlob()
            gifBlobRef.current = gifBlob
            setHasGif(true)
          }
          files.push({ name: "Panoricam.gif", blob: gifBlob })
        } catch {
          /* GIF gagal dibuat; file lain tetap diunduh */
        } finally {
          setIsGifLoading(false)
        }
      }

      for (let index = 0; index < slots.length; index += 1) {
        if (!photos[index]) continue
        try {
          const photoBlob = await buildSlotPhotoBlob(index)
          if (photoBlob) {
            files.push({
              name: `Panoricam-foto-${index + 1}.png`,
              blob: photoBlob,
            })
          }
        } catch {
          /* lewati foto yang gagal diproses */
        }
      }

      /* Satu file video: frame yang berisi klip video tiap slot (selalu
       * 3 detik) diputar bersamaan dalam posisi slotnya. */
      showToast("Menyusun video frame…", "info", 4000)
      const framedVideoBlob = await composeFramedVideoBlob({
        width: frame.width,
        height: frame.height,
        slots,
        clips: photoClips,
        photos,
        photoPans,
        overlayUrl: frame.imageUrl,
        onProgress: (done, total) => {
          showToast(`Menyusun video frame… (${done}/${total} slot)`, "info", 2000)
        },
      })
      if (framedVideoBlob) {
        const extension = framedVideoBlob.type.includes("mp4") ? "mp4" : "webm"
        files.push({
          name: `Panoricam-klip-video.${extension}`,
          blob: framedVideoBlob,
        })
      }

      for (let index = 0; index < files.length; index += 1) {
        const file = files[index]
        const url = URL.createObjectURL(file.blob)
        triggerDownload(url, file.name)
        window.setTimeout(() => URL.revokeObjectURL(url), 10000)
        if (index < files.length - 1) {
          await sleep(250)
        }
      }

      showToast(
        `Semua file tersimpan (${files.length} file): strip, ${
          frame.isFree ? "GIF, " : ""
        }foto tanpa frame, dan video frame.`,
        "success",
        4000,
      )
      if (!hasShownTestimoniRef.current) {
        window.setTimeout(() => showTestimoniModal(), 1000)
      }
    } catch {
      showToast("Gagal menyiapkan semua file. Coba lagi.", "error")
    } finally {
      setIsComposing(false)
    }
  }

  /** Hapus latar AI yang aktif dan kembalikan foto ke versi sebelum latar. */
  function clearActiveBackground() {
    if (!isBackgroundActive(backgroundIdRef.current)) return
    backgroundVersionRef.current += 1
    backgroundIdRef.current = ORIGINAL_BACKGROUND_ID
    setBackgroundId(ORIGINAL_BACKGROUND_ID)
    setBackgroundBusy(false)
    setBackgroundProgress(null)
    const restored = photosRef.current.map((photo, index) =>
      photo ? (sourcePhotosRef.current[index] ?? photo) : null,
    )
    photosRef.current = restored
    setPhotos(restored)
  }

  function handleClosePreview() {
    clearActiveBackground()
    setIsPreviewOpen(false)
  }

  /** Hasil edit langsung dicetak keluar mesin, bukan disimpan diam-diam. */
  function handleEditorApply(result: {
    image: string
    overlays: StripOverlay[]
    filter: StripFilterValue
  }) {
    editorSnapshotRef.current = null
    setOverlays(result.overlays)
    setStripFilter(result.filter)
    setIsEditingFromResult(false)
    void printStrip(result.image)
  }

  /** Batal mengedit: kembalikan latar & foto ke kondisi sebelum editor dibuka. */
  function handleEditorClose() {
    const snapshot = editorSnapshotRef.current
    editorSnapshotRef.current = null
    if (snapshot) {
      backgroundVersionRef.current += 1
      backgroundIdRef.current = snapshot.backgroundId
      setBackgroundId(snapshot.backgroundId)
      photosRef.current = snapshot.photos
      setPhotos(snapshot.photos)
      setBackgroundBusy(false)
      setBackgroundProgress(null)
    }
    setIsEditorOpen(false)
    if (isEditingFromResult) {
      setIsEditingFromResult(false)
      setIsPreviewOpen(true)
    }
  }

  /** Edit dari layar hasil berarti mencetak ulang strip yang baru. */
  function handleEditAgain() {
    captureEditorSnapshot()
    setIsPreviewOpen(false)
    setIsEditingFromResult(true)
    setIsEditorOpen(true)
  }

  /* --- GIF --------------------------------------------------------------- */

  const createGifBlob = useCallback(async (): Promise<Blob> => {
    const availablePhotos = photos
      .map((photo, index) => ({ photo, index }))
      .filter(
        (entry): entry is { photo: string; index: number } =>
          typeof entry.photo === "string",
      )

    if (availablePhotos.length === 0) {
      throw new Error("Tidak ada foto untuk dibuat GIF")
    }

    const { default: GIF } = await import("gif.js")

    return new Promise<Blob>((resolve, reject) => {
      // Rasio kanvas GIF disamakan dengan slot pada frame terpilih supaya tiap
      // foto mengisi penuh (tanpa margin latar) seperti pada preview /booth.
      const refSlot = slots.find((slot) => slot.w > 0 && slot.h > 0)
      const gifWidth = GIF_WIDTH
      const gifHeight = refSlot
        ? Math.max(1, Math.round((GIF_WIDTH * refSlot.h) / refSlot.w))
        : GIF_HEIGHT

      const gif = new GIF({
        workers: 4,
        quality: GIF_QUALITY,
        width: gifWidth,
        height: gifHeight,
        dither: false,
        workerScript: "/js/gif.worker.js",
      })

      gif.on("progress", (progress: number) => {
        setGifProgress({
          percentage: Math.round(progress * 100),
          text: `Memproses frame ${Math.ceil(progress * availablePhotos.length)} dari ${availablePhotos.length}...`,
        })
      })
      gif.on("finished", (blob: Blob) => resolve(blob))
      gif.on("error", (error: Error) => reject(error))

      let processed = 0
      const onFrameDone = () => {
        processed += 1
        if (processed === availablePhotos.length) {
          setGifProgress({ percentage: 50, text: "Menyusun GIF HD..." })
          gif.render()
        }
      }

      availablePhotos.forEach(({ photo, index: photoIndex }) => {
        if (typeof window === "undefined") return
        const image = new window.Image()
        image.crossOrigin = "anonymous"
        image.onload = () => {
          const canvas = document.createElement("canvas")
          canvas.width = gifWidth
          canvas.height = gifHeight
          const ctx = canvas.getContext("2d")
          if (ctx) {
            ctx.imageSmoothingEnabled = true
            ctx.imageSmoothingQuality = "high"
            ctx.fillStyle = FRAME_BACKGROUND
            ctx.fillRect(0, 0, canvas.width, canvas.height)
            const sourceWidth = image.naturalWidth || image.width
            const sourceHeight = image.naturalHeight || image.height
            if (sourceWidth > 0 && sourceHeight > 0) {
              const pan = photoPans[photoIndex] ?? { x: 0, y: 0 }
              const { sx, sy, sw, sh } = getCoverSourceRect(
                sourceWidth,
                sourceHeight,
                gifWidth,
                gifHeight,
                pan.x,
                pan.y,
              )
              ctx.drawImage(image, sx, sy, sw, sh, 0, 0, gifWidth, gifHeight)
            }
          }
          gif.addFrame(canvas, { delay: 1000, copy: true })
          setGifProgress({
            percentage: ((processed + 1) / availablePhotos.length) * 50,
            text: `Memuat foto HD ${processed + 1} dari ${availablePhotos.length}...`,
          })
          onFrameDone()
        }
        image.onerror = () => {
          onFrameDone()
        }
        image.src = photo
      })
    })
  }, [photoPans, photos, slots])

  /* --- Email ------------------------------------------------------------- */

  function showEmailModal() {
    if (!previewImage) {
      showToast("Tidak ada foto yang siap dikirim", "error")
      return
    }
    setEmail("")
    setIsEmailOpen(true)
  }

  async function sendPhotoToDrive() {
    if (isSendingEmailRef.current) return

    const target = email.trim()
    if (!target) {
      showToast("Isi email tujuan dulu.", "error")
      return
    }
    if (!isValidEmail(target)) {
      showToast("Format email belum benar.", "error")
      return
    }
    if (!previewImage) {
      showToast("Tidak ada foto yang siap dikirim", "error")
      return
    }

    isSendingEmailRef.current = true
    setIsEmailOpen(false)
    setIsSending(true)
    setDriveProgress({ percentage: 10, text: "Mempersiapkan file..." })

    try {
      const photoBlob = dataUrlToBlob(previewImage)
      setDriveProgress({ percentage: 30, text: "Menyiapkan foto PNG..." })

      let gifFile = gifBlobRef.current
      if (gifFile) {
        setDriveProgress({ percentage: 40, text: "Menyiapkan GIF animasi..." })
      } else {
        setDriveProgress({ percentage: 40, text: "Membuat GIF animasi..." })
        gifFile = await createGifBlob()
        gifBlobRef.current = gifFile
        setHasGif(true)
      }

      setDriveProgress({ percentage: 60, text: "Mengupload file..." })

      const uploadResponse = await fetch("/api/send-email/upload-urls", {
        method: "POST",
      })
      const uploadTargets = (await uploadResponse.json()) as {
        success?: boolean
        message?: string
        photo?: { path: string; token: string }
        gif?: { path: string; token: string }
      }
      if (
        !uploadResponse.ok ||
        !uploadTargets.success ||
        !uploadTargets.photo ||
        !uploadTargets.gif
      ) {
        throw new Error(uploadTargets.message ?? "Gagal menyiapkan upload")
      }

      const supabase = createClient()
      const photoUpload = await supabase.storage
        .from(STORAGE_BUCKETS.photoResults)
        .uploadToSignedUrl(
          uploadTargets.photo.path,
          uploadTargets.photo.token,
          photoBlob,
          { contentType: "image/png" },
        )
      if (photoUpload.error) {
        throw new Error(`Gagal mengunggah foto: ${photoUpload.error.message}`)
      }

      setDriveProgress({ percentage: 75, text: "Mengupload GIF..." })
      const gifUpload = await supabase.storage
        .from(STORAGE_BUCKETS.photoResults)
        .uploadToSignedUrl(
          uploadTargets.gif.path,
          uploadTargets.gif.token,
          gifFile,
          { contentType: "image/gif" },
        )
      if (gifUpload.error) {
        throw new Error(`Gagal mengunggah GIF: ${gifUpload.error.message}`)
      }

      setDriveProgress({ percentage: 85, text: "Mengirim email..." })

      const response = await fetch("/api/send-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: target,
          frame_id: frame.id,
          photo_path: uploadTargets.photo.path,
          gif_path: uploadTargets.gif.path,
        }),
      })
      const result = (await response.json()) as {
        success?: boolean
        message?: string
      }

      if (!response.ok || !result.success) {
        if (response.status === 429) {
          setIsSending(false)
          showToast(
            result.message ??
              "Kuota pengiriman email hari ini sudah tercapai. Silakan coba lagi nanti.",
            "warning",
            10000,
          )
          return
        }

        throw new Error(result.message ?? "Gagal mengirim file")
      }

      setDriveProgress({ percentage: 100, text: "Berhasil!" })
      await sleep(1000)
      setIsSending(false)
      showToast(`Foto dan GIF terkirim ke ${target}`, "success", 5000)

      if (!hasShownTestimoniRef.current) {
        window.setTimeout(() => showTestimoniModal(), 2000)
      }
    } catch (error) {
      setIsSending(false)
      showToast(
        `Gagal mengirim file: ${
          error instanceof Error ? error.message : "kesalahan tidak diketahui"
        }`,
        "error",
      )
    } finally {
      isSendingEmailRef.current = false
    }
  }

  /* --- Testimoni --------------------------------------------------------- */

  function showTestimoniModal() {
    if (hasShownTestimoniRef.current) return
    hasShownTestimoniRef.current = true
    setToast(null)
    setIsTestimoniOpen(true)
  }

  function closeTestimoniModal() {
    setIsTestimoniOpen(false)
    setToast(null)
  }

  async function submitTestimoni() {
    if (rating === 0) {
      showToast("Pilih rating dulu, ya.", "warning")
      return
    }
    if (testimoniName.trim().length < 2) {
      showToast("Isi nama dulu (minimal 2 karakter).", "error")
      return
    }
    if (testimoniMessage.trim().length < 10) {
      showToast("Tulis testimoni minimal 10 karakter.", "error")
      return
    }
    if (!emoji) {
      showToast("Pilih satu emoji dulu, ya.", "warning")
      return
    }

    setIsSubmittingTestimoni(true)
    try {
      let photoPath: string | null = null
      if (testimoniConsent && previewImage) {
        const uploadTargetResponse = await fetch(
          "/api/testimonials/upload-url",
          {
            method: "POST",
          },
        )
        const uploadTarget = (await uploadTargetResponse.json()) as {
          success?: boolean
          message?: string
          photo?: { path: string; token: string }
        }
        if (
          !uploadTargetResponse.ok ||
          !uploadTarget.success ||
          !uploadTarget.photo
        ) {
          showToast(
            uploadTarget.message ?? "Gagal menyiapkan unggahan foto.",
            "error",
          )
          return
        }

        const supabase = createClient()
        const photoUpload = await supabase.storage
          .from(STORAGE_BUCKETS.photoResults)
          .uploadToSignedUrl(
            uploadTarget.photo.path,
            uploadTarget.photo.token,
            dataUrlToBlob(previewImage),
            { contentType: "image/png" },
          )
        if (photoUpload.error) {
          showToast("Gagal mengunggah foto. Coba lagi, ya.", "error")
          return
        }
        photoPath = uploadTarget.photo.path
      }

      const response = await fetch("/api/testimonials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rating,
          emoji,
          name: testimoniName.trim(),
          message: testimoniMessage.trim(),
          frame_id: frame.id,
          photo_consent: photoPath !== null,
          photo_path: photoPath,
        }),
      })
      const data = (await response.json()) as {
        success?: boolean
        message?: string
      }

      if (!response.ok || !data.success) {
        showToast(
          data.message ?? "Gagal mengirim testimoni. Silakan coba lagi.",
          "error",
        )
        return
      }

      showToast("Terima kasih atas testimoni kamu!", "success", 5000)
      closeTestimoniModal()
      setRating(0)
      setEmoji("")
      setTestimoniName("")
      setTestimoniMessage("")
      setTestimoniConsent(false)
      window.setTimeout(() => {
        showToast("Masukanmu sangat membantu.", "success", 3000)
      }, 1500)
    } catch {
      showToast(
        "Terjadi kesalahan saat mengirim testimoni. Silakan coba lagi. 🔄",
        "error",
      )
    } finally {
      setIsSubmittingTestimoni(false)
    }
  }

  /* --- Render ------------------------------------------------------------ */

  const activeFilterLabel =
    filter !== "none" && faceEffect !== "none"
      ? `${stripFilterLabel(filter)} · ${faceArLabel(faceEffect)}`
      : faceEffect !== "none"
        ? faceArLabel(faceEffect)
        : stripFilterLabel(filter)
  const hasCameraEffect = filter !== "none" || faceEffect !== "none"
  const activeToolSummary = isHandsFreeEnabled
    ? "Hands Free"
    : isAutoCaptureEnabled
      ? "Auto Take"
      : flashEnabled
        ? "Flash"
        : isBackgroundActive(backgroundId)
          ? `Latar ${backgroundLabel(backgroundId, backgrounds)}`
          : `Timer ${countdownSetting}s`

  const handsFreePercent = Math.round(handsFree.progress * 100)
  const handsFreeLabel =
    handsFree.phase === "loading"
      ? "Menyiapkan detektor gestur…"
      : handsFree.phase === "holding"
        ? "Tahan telapak tangan…"
        : handsFree.phase === "release"
          ? "Turunkan tangan dulu, lalu angkat lagi"
          : handsFree.phase === "paused"
            ? allPhotosTaken
              ? "Semua slot sudah terisi"
              : isCapturing
                ? "Gestur terdeteksi · memotret…"
                : "Deteksi dijeda sementara"
            : handsFree.phase === "error"
              ? "Detektor gestur tidak tersedia"
              : "Angkat telapak tangan untuk memotret"

  return (
    <div className="page-booth relative flex min-h-screen flex-col bg-[#FEF3E2] font-['Poppins'] text-[#2A0A0A]">
      <div
        aria-hidden="true"
        className="lab-paper pointer-events-none fixed inset-0 opacity-50"
      />
      {toast ? (
        <BoothToast
          key={toast.id}
          message={toast.message}
          type={toast.type}
          duration={toast.duration}
          onDone={dismissToast}
        />
      ) : null}
      <BusyOverlay show={isFrameSwitching} label="Memuat frame…" />
      <BusyOverlay
        show={isComposing && developMode === null}
        label="Menyiapkan…"
      />

      <header className="sticky top-0 z-30 border-b border-[#BF3131]/20 bg-[#FEF3E2]/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-2 px-4 sm:h-16 sm:gap-3 sm:px-6">
          <button
            type="button"
            aria-label="Kembali pilih frame"
            onClick={requestBackToFrames}
            className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded-[2px] px-2 text-sm font-semibold text-[#7A3E32] transition hover:bg-[#BF3131]/8 hover:text-[#2A0A0A] sm:px-3 ${FOCUS_RING}`}
          >
            <Icon name="back" />
            <span className="hidden sm:inline">Kembali</span>
          </button>

          <div className="ml-0.5 min-w-0 flex-1 sm:ml-1">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-[15px] font-semibold leading-tight tracking-[-0.01em] text-[#2A0A0A]">
                {frame.name}
              </h1>
              <span className="shrink-0 border border-[#BF3131]/35 px-1.5 py-0.5 text-[9px] font-bold uppercase leading-tight tracking-[0.12em] text-[#BF3131]">
                {frame.isFree ? "Gratis" : "Premium"}
              </span>
            </div>
            <p className="truncate text-[10px] font-medium leading-tight text-[#7A5A50]">
              {totalSlots} foto · {takenCount} terisi
            </p>
          </div>

          <button
            type="button"
            aria-label={`Ganti frame, sekarang ${frame.name}`}
            onClick={() => setIsFramePickerOpen(true)}
            className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded-[2px] border border-[#BF3131]/30 bg-[#FFFBF3]/70 px-2.5 text-[11px] font-semibold text-[#7A3E32] transition hover:border-[#BF3131]/60 hover:bg-[#FFFBF3] hover:text-[#2A0A0A] sm:px-3 sm:text-sm ${FOCUS_RING}`}
          >
            <Icon name="frame" className="h-4 w-4 shrink-0 text-[#BF3131]" />
            Ganti frame
            <Icon
              name="chevron"
              className="hidden h-3.5 w-3.5 shrink-0 text-[#BF3131]/60 sm:block"
            />
          </button>

          <button
            type="button"
            aria-label="Buka panduan"
            onClick={() => setIsWelcomeOpen(true)}
            className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded-[2px] px-2.5 text-sm font-semibold text-[#7A3E32] transition hover:bg-[#BF3131]/8 hover:text-[#2A0A0A] ${FOCUS_RING}`}
          >
            <Icon name="help" />
            <span className="hidden sm:inline">Panduan</span>
          </button>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-4 sm:px-6 sm:pt-5 md:pb-10">
        {!frame.isFree ? (
          <div
            className="mb-3 flex items-center gap-2 border border-[#BF3131]/25 bg-[#FFFBF3] px-3 py-2 text-[11px] leading-relaxed text-[#5B3A32]"
            role="note"
          >
            <Icon
              name="sparkle"
              className="h-3.5 w-3.5 shrink-0 text-[#BF3131]"
            />
            <p className="min-w-0">
              <span className="font-semibold text-[#2A0A0A]">
                Frame premium.
              </span>{" "}
              Bebas foto dan unduh selama masa aktif paket.
            </p>
          </div>
        ) : null}

        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_284px] md:items-start lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-6">
          <section aria-label="Kamera" className="min-w-0">
            <div className="relative overflow-hidden rounded-[3px] border border-[#2A0A0A]/15 bg-[#1B0D0B] p-2 shadow-[0_22px_45px_-32px_rgba(42,10,10,0.85)] sm:p-3">
              <div className="relative aspect-[4/3] max-h-[64svh] w-full overflow-hidden rounded-[2px] bg-[#0F0706]">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  aria-label="Pratinjau kamera"
                  className="h-full w-full object-cover"
                  style={{
                    transform: isMirrored ? "scaleX(-1)" : "none",
                    filter: filterCss,
                  }}
                />
                <StripFilterOverlay filter={filter} className="z-[4]" />

                <canvas
                  ref={faceArCanvasRef}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-[5] h-full w-full"
                />

                <canvas
                  ref={handsFreeCanvasRef}
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 z-[6] h-full w-full transition-opacity duration-200 ${
                    isHandsFreeEnabled ? "opacity-100" : "opacity-0"
                  }`}
                />

                {isHandsFreeEnabled ? (
                  <div
                    role="status"
                    aria-live="polite"
                    className="pointer-events-none absolute left-3 top-3 z-20 max-w-[calc(100%-5.5rem)] rounded-[2px] border border-[#FEF3E2]/20 bg-[#1B0D0B]/85 px-2.5 py-1.5 text-[10px] font-semibold leading-snug text-[#FEF3E2] shadow-[0_8px_20px_-12px_rgba(0,0,0,0.8)] backdrop-blur-sm"
                  >
                    <span className="flex items-center gap-2">
                      {handsFree.phase === "loading" ? (
                        <svg
                          viewBox="0 0 24 24"
                          className="h-3.5 w-3.5 shrink-0 animate-spin text-[#F16767] motion-reduce:animate-none"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                          aria-hidden="true"
                        >
                          <path d="M21 12a9 9 0 1 1-6.2-8.56" />
                        </svg>
                      ) : handsFree.phase === "holding" ? (
                        <Icon
                          name="hand"
                          className="h-3.5 w-3.5 shrink-0 animate-pulse text-[#F16767] motion-reduce:animate-none"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                            handsFree.phase === "ready"
                              ? "booth-live-dot bg-[#F16767]"
                              : handsFree.phase === "error"
                                ? "bg-[#F16767]"
                                : "bg-[#9A7A72]"
                          }`}
                        />
                      )}
                      <span>{handsFreeLabel}</span>
                    </span>
                    {handsFree.phase === "holding" ? (
                      <span
                        aria-hidden="true"
                        className="mt-1.5 flex items-center gap-2"
                      >
                        <span className="h-1 w-24 overflow-hidden rounded-full bg-[#FEF3E2]/25">
                          <span
                            className="block h-full rounded-full bg-[#F16767] transition-[width] duration-100 ease-linear"
                            style={{ width: `${handsFreePercent}%` }}
                          />
                        </span>
                        <span className="text-[9px] tabular-nums text-[#FEF3E2]/75">
                          {handsFreePercent}%
                        </span>
                      </span>
                    ) : null}
                  </div>
                ) : null}

                {backgroundBusy && backgroundProgress ? (
                  <div
                    role="status"
                    aria-live="polite"
                    className="pointer-events-none absolute bottom-3 left-3 z-20 max-w-[calc(100%-1.5rem)] rounded-[2px] border border-[#FEF3E2]/20 bg-[#1B0D0B]/85 px-2.5 py-1.5 text-[10px] font-semibold leading-snug text-[#FEF3E2] shadow-[0_8px_20px_-12px_rgba(0,0,0,0.8)] backdrop-blur-sm"
                  >
                    <span className="flex items-center gap-2">
                      <svg
                        viewBox="0 0 24 24"
                        className="h-3.5 w-3.5 shrink-0 animate-spin text-[#F16767] motion-reduce:animate-none"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        aria-hidden="true"
                      >
                        <path d="M21 12a9 9 0 1 1-6.2-8.56" />
                      </svg>
                      <span className="truncate">
                        {backgroundProgress.text}
                      </span>
                      <span className="shrink-0 tabular-nums text-[#FEF3E2]/75">
                        {backgroundProgress.percent}%
                      </span>
                    </span>
                    {backgroundSlow ? (
                      <span
                        role="alert"
                        className="mt-1 block max-w-[300px] text-[9px] font-medium leading-snug text-[#FEF3E2]/80"
                      >
                        Masih memproses di perangkat. Proses pertama bisa lebih
                        lama karena memuat model AI — bukan masalah jaringan.
                      </span>
                    ) : null}
                  </div>
                ) : null}

                <div className="pointer-events-none absolute right-3 top-3 z-20 bg-[#FEF3E2] px-2.5 py-1 text-[11px] font-bold tabular-nums text-[#2A0A0A]">
                  {takenCount}/{totalSlots}
                </div>

                {poseHudOverlay && poseHudSlot !== null ? (
                  <button
                    type="button"
                    aria-label={`Lihat pratinjau pose Slot ${poseHudSlot + 1}: ${poseHudOverlay.label ?? "Pose"}`}
                    title="Lihat pratinjau pose"
                    onClick={() =>
                      setPosePreview({
                        slotIndex: poseHudSlot,
                        poseIndex: Math.max(0, poseHudOverlays.length - 1),
                      })
                    }
                    className={`absolute bottom-3 right-3 z-20 flex h-16 w-14 items-center justify-center overflow-hidden rounded-[3px] border border-[#FEF3E2]/40 bg-[#FEF3E2] p-1 shadow-[0_10px_24px_-12px_rgba(0,0,0,0.85)] transition hover:border-[#FEF3E2] hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FEF3E2] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1B0D0B] sm:h-[72px] sm:w-16`}
                  >
                    {poseHudOverlay.imageUrl ? (
                      <img
                        src={poseHudOverlay.imageUrl}
                        alt=""
                        className="h-full w-full rounded-[2px] object-contain"
                        draggable={false}
                      />
                    ) : (
                      <Icon
                        name="sparkle"
                        className="h-4 w-4 text-[#BF3131]"
                      />
                    )}
                    <span className="absolute right-1 top-1 rounded-full bg-[#2A0A0A]/80 px-1 py-[1px] text-[8px] font-bold leading-none tabular-nums text-[#FEF3E2]">
                      {poseHudSlot + 1}
                    </span>
                  </button>
                ) : null}

                <div
                  id="countdown-overlay"
                  className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center text-8xl font-extrabold tabular-nums text-[#FEF3E2] sm:text-9xl"
                >
                  {countdownDisplay}
                </div>
                <div
                  id="flash-overlay"
                  className={isFlashVisible ? "active" : undefined}
                />

                {cameraError ? (
                  <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-[#1B0D0B]/95 px-6 text-center">
                    <Icon name="camera" className="h-8 w-8 text-[#F16767]" />
                    <p className="max-w-xs text-sm leading-relaxed text-[#FEF3E2]">
                      {cameraError}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        void startWebcam(facingMode)
                      }}
                      className={`inline-flex min-h-11 items-center justify-center rounded-[2px] border border-[#FEF3E2]/35 px-4 py-2 text-sm font-semibold text-[#FEF3E2] transition hover:bg-[#FEF3E2]/10 ${FOCUS_RING}`}
                    >
                      Coba lagi
                    </button>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="mt-3 border border-[#BF3131]/25 bg-[#FFFBF3] p-1.5">
              <div className="grid grid-cols-2 overflow-hidden rounded-[2px] border border-[#BF3131]/25">
                <button
                  type="button"
                  aria-expanded={isFilterPanelOpen}
                  aria-controls="boothFilterPanel"
                  onClick={() => {
                    setIsFilterPanelOpen((open) => !open)
                    setIsToolsPanelOpen(false)
                  }}
                  className={`flex min-h-14 items-center gap-2.5 px-3 py-2 text-left transition ${
                    isFilterPanelOpen
                      ? "bg-[#BF3131] text-[#FEF3E2]"
                      : hasCameraEffect
                        ? "bg-[#BF3131]/[0.08] text-[#BF3131] hover:bg-[#BF3131]/[0.14]"
                        : "bg-[#FEF3E2]/50 text-[#7A3E32] hover:bg-[#FEF3E2]"
                  } ${FOCUS_RING}`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${
                      isFilterPanelOpen
                        ? "border-[#FEF3E2]/40 bg-[#FEF3E2]/15 text-[#FEF3E2]"
                        : "border-[#BF3131]/25 bg-[#FFFBF3] text-[#BF3131]"
                    }`}
                  >
                    <Icon name="filter" className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className={`block text-[9px] font-bold uppercase leading-none tracking-[0.16em] ${
                        isFilterPanelOpen ? "text-[#FEF3E2]/75" : "text-[#7A5A50]"
                      }`}
                    >
                      Filter
                    </span>
                    <span className="mt-1 block truncate text-[12px] font-semibold leading-tight">
                      {activeFilterLabel}
                    </span>
                  </span>
                  <Icon
                    name="chevron"
                    className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                      isFilterPanelOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                <button
                  type="button"
                  aria-expanded={isToolsPanelOpen}
                  aria-controls="boothToolsPanel"
                  onClick={() => {
                    setIsToolsPanelOpen((open) => !open)
                    setIsFilterPanelOpen(false)
                  }}
                  className={`flex min-h-14 items-center gap-2.5 border-l border-dashed border-[#BF3131]/25 px-3 py-2 text-left transition ${
                    isToolsPanelOpen
                      ? "bg-[#BF3131] text-[#FEF3E2]"
                      : flashEnabled ||
                          isAutoCaptureEnabled ||
                          isHandsFreeEnabled ||
                          isBackgroundActive(backgroundId) ||
                          backgroundBusy
                        ? "bg-[#BF3131]/[0.08] text-[#BF3131] hover:bg-[#BF3131]/[0.14]"
                        : "bg-[#FEF3E2]/50 text-[#7A3E32] hover:bg-[#FEF3E2]"
                  } ${FOCUS_RING}`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${
                      isToolsPanelOpen
                        ? "border-[#FEF3E2]/40 bg-[#FEF3E2]/15 text-[#FEF3E2]"
                        : "border-[#BF3131]/25 bg-[#FFFBF3] text-[#BF3131]"
                    }`}
                  >
                    <Icon name="tools" className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className={`block text-[9px] font-bold uppercase leading-none tracking-[0.16em] ${
                        isToolsPanelOpen ? "text-[#FEF3E2]/75" : "text-[#7A5A50]"
                      }`}
                    >
                      Alat
                    </span>
                    <span className="mt-1 block truncate text-[12px] font-semibold leading-tight">
                      {activeToolSummary}
                    </span>
                  </span>
                  <Icon
                    name="chevron"
                    className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                      isToolsPanelOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
              </div>

              {isFilterPanelOpen ? (
                <div
                  id="boothFilterPanel"
                  className="mt-1.5 border-t border-dashed border-[#BF3131]/20 pt-1.5"
                >
                  <div
                    role="group"
                    aria-label="Filter kamera"
                    className="flex min-w-0 gap-1.5 overflow-x-auto [scrollbar-width:none] sm:flex-wrap sm:overflow-visible"
                  >
                    {FILTER_OPTIONS.map((option) => {
                      const active = filter === option.value
                      return (
                        <button
                          key={option.value}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setFilter(option.value)}
                          className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[11px] font-semibold transition ${
                            active
                              ? "border-[#BF3131] bg-[#BF3131] text-[#FEF3E2] shadow-[0_4px_12px_-6px_rgba(191,49,49,0.85)]"
                              : "border-[#BF3131]/20 bg-[#FFFBF3] text-[#7A3E32] hover:border-[#BF3131]/45 hover:bg-[#FEF3E2]"
                          } ${FOCUS_RING}`}
                        >
                          <span
                            aria-hidden="true"
                            className="h-2.5 w-2.5 shrink-0 rounded-full border border-[#2A0A0A]/10"
                            style={{ backgroundImage: option.swatch }}
                          />
                          {option.label}
                        </button>
                      )
                    })}
                  </div>

                  <div className="mt-2 border-t border-dashed border-[#BF3131]/15 pt-2">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#7A5A50]">
                        AR Wajah
                      </span>
                      {faceEffect !== "none" ? (
                        <span className="text-[10px] font-semibold text-[#BF3131]">
                          {faceArLabel(faceEffect)}
                        </span>
                      ) : null}
                    </div>
                    <FaceArPicker
                      value={faceEffect}
                      onChange={setFaceEffect}
                      disabled={isCapturing}
                      status={faceArStatus}
                      onRetry={retryFaceAr}
                    />
                  </div>
                </div>
              ) : null}

              {isToolsPanelOpen ? (
                <div
                  id="boothToolsPanel"
                  className="mt-1.5 grid min-w-0 grid-cols-[repeat(auto-fit,minmax(6.75rem,1fr))] gap-1 border-t border-dashed border-[#BF3131]/20 pt-1.5"
                >
                  <button
                    type="button"
                    aria-pressed={isMirrored}
                    onClick={() => setIsMirrored((mirrored) => !mirrored)}
                    className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[2px] border px-2.5 text-xs font-semibold transition ${
                      isMirrored
                        ? "border-[#BF3131] bg-[#BF3131]/[0.1] text-[#BF3131]"
                        : "border-[#BF3131]/20 bg-[#FFFBF3] text-[#7A3E32] hover:border-[#BF3131]/45 hover:bg-[#FEF3E2]"
                    } ${FOCUS_RING}`}
                  >
                    <Icon name="mirror" className="h-4 w-4 shrink-0" />
                    Cermin
                    {isMirrored ? <span className="sr-only">aktif</span> : null}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const currentIndex =
                        COUNTDOWN_OPTIONS.indexOf(countdownSetting)
                      const nextIndex =
                        (currentIndex + 1) % COUNTDOWN_OPTIONS.length
                      setCountdownSetting(COUNTDOWN_OPTIONS[nextIndex])
                    }}
                    className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[2px] border border-[#BF3131] bg-[#BF3131]/[0.1] px-2.5 text-xs font-semibold text-[#BF3131] tabular-nums transition ${FOCUS_RING}`}
                  >
                    <Icon name="timer" className="h-4 w-4 shrink-0" />
                    Timer {countdownSetting}s
                  </button>

                  {showFlashToggle ? (
                    <button
                      type="button"
                      aria-pressed={flashEnabled}
                      onClick={() => setIsFlashEnabled((enabled) => !enabled)}
                      className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[2px] border px-2.5 text-xs font-semibold transition ${
                        flashEnabled
                          ? "border-[#BF3131] bg-[#BF3131]/[0.1] text-[#BF3131]"
                          : "border-[#BF3131]/20 bg-[#FFFBF3] text-[#7A3E32] hover:border-[#BF3131]/45 hover:bg-[#FEF3E2]"
                      } ${FOCUS_RING}`}
                    >
                      <Icon name="flash" className="h-4 w-4 shrink-0" />
                      Flash
                    </button>
                  ) : null}

                  <button
                    type="button"
                    aria-pressed={isAutoCaptureEnabled}
                    onClick={toggleAutoCapture}
                    className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[2px] border px-2.5 text-xs font-semibold transition ${
                      isAutoCaptureEnabled
                        ? "border-[#BF3131] bg-[#BF3131]/[0.1] text-[#BF3131]"
                        : "border-[#BF3131]/20 bg-[#FFFBF3] text-[#7A3E32] hover:border-[#BF3131]/45 hover:bg-[#FEF3E2]"
                    } ${FOCUS_RING}`}
                  >
                    <Icon name="auto" className="h-4 w-4 shrink-0" />
                    Auto jepret
                  </button>

                  <button
                    type="button"
                    aria-pressed={isHandsFreeEnabled}
                    aria-label="Hands Free: deteksi gestur telapak tangan"
                    title="Tunjukkan telapak tangan terbuka untuk memotret tanpa menekan tombol"
                    disabled={
                      Boolean(cameraError) ||
                      isCapturing ||
                      isAutoCaptureEnabled
                    }
                    onClick={toggleHandsFree}
                    className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[2px] border px-2.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                      isHandsFreeEnabled
                        ? "border-[#BF3131] bg-[#BF3131]/[0.1] text-[#BF3131]"
                        : "border-[#BF3131]/20 bg-[#FFFBF3] text-[#7A3E32] hover:border-[#BF3131]/45 hover:bg-[#FEF3E2]"
                    } ${FOCUS_RING}`}
                  >
                    <Icon name="hand" className="h-4 w-4 shrink-0" />
                    Hands Free
                  </button>

                  {isMobile ? (
                    <button
                      type="button"
                      onClick={() => {
                        void startWebcam(
                          facingMode === "user" ? "environment" : "user",
                        )
                      }}
                      className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[2px] border border-[#BF3131]/20 bg-[#FFFBF3] px-2.5 text-xs font-semibold text-[#7A3E32] transition hover:border-[#BF3131]/45 hover:bg-[#FEF3E2] ${FOCUS_RING}`}
                    >
                      <Icon name="camera" className="h-4 w-4 shrink-0" />
                      Balik kamera
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div className="mt-3 space-y-2 border border-[#BF3131]/25 bg-[#FFFBF3] p-2">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    id="captureButton"
                    disabled={isCapturing || backgroundBusy}
                    onClick={() => {
                      if (allPhotosTaken) {
                        void openStripEditor()
                        return
                      }
                      handleCaptureClick()
                    }}
                    className={`${BTN_PRIMARY} w-full sm:flex-1`}
                  >
                    <Icon
                      name={allPhotosTaken ? "check" : "camera"}
                      className={
                        isCapturing || backgroundBusy
                          ? "h-5 w-5 animate-pulse"
                          : "h-5 w-5"
                      }
                    />
                    {backgroundBusy
                      ? "Memproses latar…"
                      : isCapturing
                        ? "Memotret…"
                        : allPhotosTaken
                          ? "Rapikan strip"
                          : "Ambil foto"}
                  </button>

                  <button
                    type="button"
                    id="uploadButton"
                    disabled={backgroundBusy}
                    onClick={handleUploadClick}
                    className={`${BTN_SECONDARY} w-full sm:w-auto`}
                  >
                    <Icon name="upload" />
                    Unggah foto
                  </button>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,.heic,.heif"
                    className="hidden"
                    onChange={(event) => {
                      const file = event.target.files?.[0]
                      if (file) {
                        handleFileSelected(file)
                      }
                    }}
                  />
                </div>

                <p className="px-0.5 text-[11px] leading-relaxed text-[#7A5A50]">
                  {allPhotosTaken
                    ? "Semua slot terisi. Rapikan strip dulu, lalu keluarkan hasilnya."
                    : isHandsFreeEnabled
                      ? handsFree.phase === "release"
                        ? "Tangan masih terangkat. Turunkan dulu, lalu angkat lagi untuk slot berikutnya."
                        : `Hands Free aktif: angkat telapak tangan terbuka dan tahan sebentar${handsFree.phase === "loading" ? " (menyiapkan detektor…)" : ""}. Satu gestur mengisi satu slot kosong.`
                      : isAutoCaptureEnabled
                        ? "Auto aktif: foto diambil berurutan sampai semua slot terisi."
                        : takenCount === 0
                          ? `Tekan Ambil foto untuk mulai. Sesi ini butuh ${totalSlots} jepretan.`
                          : `Sisa ${totalSlots - takenCount} foto · lanjut slot ${nextEmptySlot + 1}. Ketuk foto di strip untuk menggantinya.`}
                </p>
              </div>
          </section>

          <aside
            aria-label="Strip foto"
            className="min-w-0 md:sticky md:top-20"
          >
            <div className="booth-tape relative mt-2 border border-[#BF3131]/25 bg-[#FFFBF3] p-3.5 shadow-[0_18px_40px_-34px_rgba(42,10,10,0.5)] sm:p-4 md:mt-0">
              <span
                aria-hidden="true"
                className="absolute left-2 top-2 h-3 w-3 border-l border-t border-[#BF3131]/40"
              />
              <span
                aria-hidden="true"
                className="absolute right-2 top-2 h-3 w-3 border-r border-t border-[#BF3131]/40"
              />
              <span
                aria-hidden="true"
                className="absolute bottom-2 left-2 h-3 w-3 border-b border-l border-[#BF3131]/40"
              />
              <span
                aria-hidden="true"
                className="absolute bottom-2 right-2 h-3 w-3 border-b border-r border-[#BF3131]/40"
              />

              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#2A0A0A]">
                    Strip kamu
                  </h2>
                  <p className="mt-0.5 text-[10px] font-medium leading-relaxed text-[#7A5A50]">
                    {frame.isFree ? "Gratis" : "Premium"} · {totalSlots} foto ·
                    siap cetak
                  </p>
                </div>
                <span className="shrink-0 border border-[#BF3131]/35 px-2 py-[3px] text-[10px] font-bold leading-none tabular-nums text-[#BF3131]">
                  {String(takenCount).padStart(2, "0")}/
                  {String(totalSlots).padStart(2, "0")}
                </span>
              </div>

              <div
                aria-hidden="true"
                className="mt-2.5 flex items-center gap-1 pb-3"
              >
                {slots.map((_, index) => (
                  <span
                    key={`tick-${index}`}
                    className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${
                      photos[index]
                        ? "bg-[#BF3131]"
                        : index === nextEmptySlot
                          ? "bg-[#BF3131]/35"
                          : "bg-[#BF3131]/12"
                    }`}
                  />
                ))}
              </div>
              <p className="sr-only" aria-live="polite">
                {takenCount} dari {totalSlots} foto sudah terisi.
              </p>

              <div ref={stripRowRef} className="flex justify-center">
                <div
                  className="frame-container relative"
                  style={{
                    width: panelWidth,
                    height: panelHeight,
                  }}
                >
                  {movingSlot !== null &&
                  dragPoint !== null &&
                  photos[movingSlot] ? (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute z-40 h-[74px] w-[74px] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-[2px] shadow-[0_16px_34px_-14px_rgba(42,10,10,0.75)] ring-2 ring-[#BF3131]"
                      style={{ left: dragPoint.x, top: dragPoint.y }}
                    >
                      <img
                        src={photos[movingSlot] ?? undefined}
                        alt=""
                        className="h-full w-full object-cover"
                        style={{
                          objectPosition: getCoverObjectPosition(
                            photoPans[movingSlot]?.x ?? 0,
                            photoPans[movingSlot]?.y ?? 0,
                          ),
                        }}
                      />
                    </div>
                  ) : null}
                  <div
                    id="frameTemplate"
                    ref={frameRef}
                    className="absolute left-0 top-0 rounded-[2px] bg-white shadow-[0_14px_30px_-22px_rgba(42,10,10,0.7)]"
                    style={{ width: panelWidth, height: panelHeight }}
                  >
                    {slots.map((slot, index) => {
                      const slotStyle = {
                        left: slot.x * scale,
                        top: slot.y * scale,
                        width: slot.w * scale,
                        height: slot.h * scale,
                        transform: getSlotTransform(slot),
                        transformOrigin: "center",
                      }
                      return (
                        <div key={`placeholder-${index}`}>
                          {photos[index] ? null : (
                            <div
                              className="photo-overlay absolute z-10 flex items-center justify-center rounded-sm border border-dashed border-[#BF3131]/30 bg-[#FEF3E2]"
                              style={slotStyle}
                              data-slot={index}
                              data-slot-box={index}
                            >
                              <span className="text-[11px] font-bold tabular-nums text-[#BF3131]/45">
                                {index + 1}
                              </span>
                            </div>
                          )}
                        </div>
                      )
                    })}

                    {slots.map((slot, index) => {
                      const slotStyle = {
                        left: slot.x * scale,
                        top: slot.y * scale,
                        width: slot.w * scale,
                        height: slot.h * scale,
                        transform: getSlotTransform(slot),
                        transformOrigin: "center",
                      }
                      const photo = photos[index]
                      const pan = photoPans[index] ?? { x: 0, y: 0 }
                      return (
                        <div
                          key={`slot-${index}`}
                          className={`absolute overflow-hidden ${
                            photo
                              ? "cursor-grab touch-none select-none active:cursor-grabbing"
                              : ""
                          }`}
                          style={slotStyle}
                          data-photo-index={index}
                          data-has-photo={photo ? "true" : "false"}
                          data-panning={
                            panningSlot === index || movingSlot === index
                              ? "true"
                              : undefined
                          }
                          data-slot-box={index}
                          data-moving={
                            movingSlot === index ? "true" : undefined
                          }
                          data-drop-target={
                            dropSlot === index && movingSlot !== index
                              ? "true"
                              : undefined
                          }
                          title={
                            photo
                              ? `Tarik ke slot lain untuk menukar · tarik di dalam frame untuk mengatur posisi · klik dua kali untuk ke tengah`
                              : undefined
                          }
                          onDoubleClick={() => setPhotoPanAt(index, 0, 0)}
                          onDragStart={(event) => event.preventDefault()}
                          onContextMenu={(event) => event.preventDefault()}
                          onPointerDown={(event) => {
                            if (!photo || isCapturing) return
                            if (
                              (event.target as HTMLElement).closest("button")
                            ) {
                              return
                            }
                            if (
                              event.pointerType === "mouse" &&
                              event.button !== 0
                            ) {
                              return
                            }
                            panMovedRef.current = false
                            const rect =
                              event.currentTarget.getBoundingClientRect()
                            setPanningSlot(index)
                            panDragRef.current = {
                              index,
                              pointerId: event.pointerId,
                              startX: event.clientX,
                              startY: event.clientY,
                              panX: pan.x,
                              panY: pan.y,
                              rect,
                              moved: false,
                              mode: "pan",
                            }
                            event.currentTarget.setPointerCapture(
                              event.pointerId,
                            )
                            /* Tahan tanpa menggeser untuk mengangkat foto, lalu
                             * lepaskan di slot lain untuk memindahkannya. */
                            clearHoldTimer()
                            panHoldTimerRef.current = window.setTimeout(() => {
                              panHoldTimerRef.current = null
                              const drag = panDragRef.current
                              if (
                                !drag ||
                                drag.index !== index ||
                                drag.pointerId !== event.pointerId ||
                                drag.mode === "move"
                              ) {
                                return
                              }
                              drag.mode = "move"
                              panMovedRef.current = true
                              setMovingSlot(index)
                              setDropSlot(index)
                              const frameRect =
                                frameRef.current?.getBoundingClientRect()
                              setDragPoint(
                                frameRect
                                  ? {
                                      x: drag.startX - frameRect.left,
                                      y: drag.startY - frameRect.top,
                                    }
                                  : null,
                              )
                            }, PHOTO_HOLD_MS)
                          }}
                          onPointerMove={(event) => {
                            const drag = panDragRef.current
                            if (
                              !drag ||
                              drag.index !== index ||
                              drag.pointerId !== event.pointerId
                            ) {
                              return
                            }
                            const dx = event.clientX - drag.startX
                            const dy = event.clientY - drag.startY
                            if (
                              !drag.moved &&
                              Math.abs(dx) + Math.abs(dy) < 3
                            ) {
                              return
                            }
                            drag.moved = true
                            panMovedRef.current = true
                            clearHoldTimer()

                            if (drag.mode === "pan") {
                              const { rect } = drag
                              /* Menggeser keluar petak slot berarti foto
                               * dipindah ke slot lain, bukan digeser di dalam
                               * frame. Kelonggaran kecil mencegah pan yang
                               * mentok di tepi ikut terangkat. */
                              const margin = Math.max(
                                28,
                                Math.round(rect.width * 0.35),
                              )
                              const outside =
                                event.clientX < rect.left - margin ||
                                event.clientX > rect.right + margin ||
                                event.clientY < rect.top - margin ||
                                event.clientY > rect.bottom + margin
                              if (outside) {
                                drag.mode = "move"
                                setMovingSlot(index)
                                setDropSlot(index)
                              }
                            }

                            if (drag.mode === "move") {
                              const frameRect =
                                frameRef.current?.getBoundingClientRect()
                              if (frameRect) {
                                setDragPoint({
                                  x: event.clientX - frameRect.left,
                                  y: event.clientY - frameRect.top,
                                })
                              }
                              setDropSlot(
                                slotIndexAtPoint(event.clientX, event.clientY),
                              )
                              return
                            }

                            const rect = drag.rect
                            // Kurangi pan agar isi foto ikut bergerak ke arah
                            // tarikan cursor, bukan sebaliknya.
                            setPhotoPanAt(
                              index,
                              drag.panX - (dx / Math.max(1, rect.width)) * 2,
                              drag.panY - (dy / Math.max(1, rect.height)) * 2,
                            )
                          }}
                          onPointerUp={(event) => {
                            const drag = panDragRef.current
                            if (
                              drag &&
                              drag.pointerId === event.pointerId &&
                              drag.mode === "move"
                            ) {
                              const target = slotIndexAtPoint(
                                event.clientX,
                                event.clientY,
                              )
                              if (target !== null) {
                                swapPhotoSlots(drag.index, target)
                              }
                            }
                            endPhotoDrag()
                          }}
                          onPointerCancel={endPhotoDrag}
                          onLostPointerCapture={endPhotoDrag}
                          onClick={() => {
                            if (!photo || isCapturing) return
                            if (panMovedRef.current) {
                              panMovedRef.current = false
                              return
                            }
                            setRevealedSlot((current) =>
                              current === index ? null : index,
                            )
                          }}
                        >
                          <div className="photo-slot relative h-full w-full">
                            {photo ? (
                              <img
                                className="booth-photo h-full w-full bg-[#FEF3E2] object-cover"
                                src={photo}
                                alt={`Foto slot ${index + 1}`}
                                draggable={false}
                                style={{
                                  objectPosition: getCoverObjectPosition(
                                    pan.x,
                                    pan.y,
                                  ),
                                }}
                              />
                            ) : null}
                            {photo ? (
                              <div
                                className={`photo-actions pointer-events-none absolute inset-0 flex items-center justify-center gap-2 ${
                                  revealedSlot === index ? "is-visible" : ""
                                }`}
                              >
                                <button
                                  type="button"
                                  aria-label={`Ganti foto slot ${index + 1}`}
                                  title={`Ganti foto slot ${index + 1}`}
                                  className={`recrop-button booth-recrop-button flex h-9 w-9 items-center justify-center rounded-full bg-[#FFFBF3] text-[#BF3131] shadow-md transition hover:bg-white ${FOCUS_RING}`}
                                  disabled={isCapturing}
                                  onClick={(event) => {
                                    event.stopPropagation()
                                    if (isCapturing) return
                                    setRevealedSlot(null)
                                    setRetakeIndex(index)
                                  }}
                                >
                                  <Icon name="reset" className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Atur ulang potongan foto slot ${index + 1}`}
                                  title="Atur potongan foto"
                                  className={`recrop-button booth-recrop-button flex h-9 w-9 items-center justify-center rounded-full bg-[#FFFBF3] text-[#BF3131] shadow-md transition hover:bg-white ${FOCUS_RING}`}
                                  data-index={index}
                                  data-has-photo="true"
                                  disabled={isCapturing}
                                  onClick={(event) => {
                                    event.stopPropagation()
                                    if (isCapturing) return
                                    setRevealedSlot(null)
                                    openRecrop(index)
                                  }}
                                >
                                  <Icon name="image" className="h-4 w-4" />
                                </button>
                              </div>
                            ) : null}
                          </div>
                        </div>
                      )
                    })}

                    {!frame.isFree
                      ? slots.map((slot, index) => (
                          <div
                            key={`watermark-${index}`}
                            className="watermark absolute z-20 opacity-40"
                            style={{
                              left: slot.x * scale,
                              top: slot.y * scale,
                              width: slot.w * scale,
                              height: slot.h * scale,
                              transform: getSlotTransform(slot),
                              transformOrigin: "center",
                            }}
                            data-slot={index}
                          >
                            <div className="flex h-full items-center justify-center rounded-lg p-2">
                              <Image
                                src="/logo.png"
                                alt=""
                                width={666}
                                height={375}
                                className="h-24 w-auto"
                              />
                            </div>
                          </div>
                        ))
                      : null}

                    {frame.imageUrl ? (
                      <img
                        className="booth-overlay-image"
                        src={frame.imageUrl}
                        alt=""
                      />
                    ) : null}
                  </div>
                </div>
              </div>

              <p className="mt-2.5 text-center text-[10px] leading-relaxed text-[#7A5A50]">
                {takenCount > 0
                  ? "Tarik foto ke slot lain untuk menukar · tarik di dalam frame untuk atur posisi"
                  : "Slot kosong menunggu fotomu"}
              </p>

              <div className="mt-3 space-y-1.5 border-t border-dashed border-[#BF3131]/20 pt-3">
                <button
                  type="button"
                  id="finishButton"
                  disabled={!allPhotosTaken}
                  onClick={() => {
                    void openStripEditor()
                  }}
                  className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[2px] px-5 py-3 text-sm font-semibold transition ${
                    allPhotosTaken
                      ? "bg-[#BF3131] text-[#FEF3E2] shadow-[3px_3px_0_#7A1C1C] hover:-translate-y-0.5 hover:bg-[#A02828]"
                      : "border border-dashed border-[#BF3131]/25 text-[#7A5A50]"
                  } ${FOCUS_RING}`}
                >
                  <Icon name={allPhotosTaken ? "check" : "camera"} />
                  {allPhotosTaken
                    ? "Selesai & rapikan"
                    : `Lengkapi ${totalSlots - takenCount} foto lagi`}
                </button>
                <button
                  type="button"
                  id="resetButton"
                  disabled={takenCount === 0 || isCapturing}
                  onClick={() => setIsResetOpen(true)}
                  className={`${BTN_GHOST} w-full text-xs`}
                >
                  <Icon name="reset" className="h-4 w-4" />
                  Ulangi semua
                </button>
              </div>
            </div>

            <p className="mt-3 flex items-center justify-center gap-1.5 text-[10px] text-[#7A5A50]">
              <Icon name="lock" className="h-3.5 w-3.5" />
              Foto diproses di perangkatmu.
            </p>
          </aside>
        </div>

        {poseReferences.length > 0 ? (
          <div className="pointer-events-none fixed inset-y-0 right-0 z-50">
            <div
              id="booth-pose-panel"
              aria-hidden={!isPosePanelOpen}
              className={`booth-tape pointer-events-auto absolute right-9 top-1/2 flex max-h-[calc(100dvh-1.5rem)] w-[min(19rem,calc(100vw-3rem))] -translate-y-1/2 flex-col overflow-hidden border border-[#BF3131]/25 bg-[#FFFBF3] shadow-[-20px_0_48px_-30px_rgba(42,10,10,0.55)] transition-all duration-300 ease-out ${
                isPosePanelOpen
                  ? "visible translate-x-0 opacity-100"
                  : "invisible pointer-events-none translate-x-6 opacity-0"
              }`}
            >
              <div className="border-b border-dashed border-[#BF3131]/20 bg-[#FEF3E2]/55 px-4 py-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="mt-1 flex items-center gap-1.5 text-base font-extrabold leading-tight text-[#2A0A0A]">
                      <Icon
                        name="sparkle"
                        className="h-4 w-4 shrink-0 text-[#BF3131]"
                      />
                      Ide pose
                    </h2>
                  </div>
                  <button
                    type="button"
                    aria-label="Tutup ide pose"
                    title="Tutup"
                    onClick={() => setPosePanelOpen(false)}
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[2px] text-[#7A5A50] transition hover:bg-[#BF3131]/10 hover:text-[#BF3131] ${FOCUS_RING}`}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="h-4 w-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      aria-hidden="true"
                    >
                      <path d="M6 6l12 12M18 6 6 18" />
                    </svg>
                  </button>
                </div>
              </div>
              <div className="overflow-y-auto px-4 py-3.5">
                <p className="text-xs leading-relaxed text-[#5B3A32]">
                  Bingung bergaya? Pilih pose lalu masukkan ke slot frame. Fitur
                  ini opsional dan boleh dilewati.
                </p>
                <PoseReferenceButton
                  references={poseReferences}
                  disabled={isCapturing}
                  slotCount={totalSlots}
                  slotUsage={poseCountBySlot}
                  defaultSlot={poseHudSlot ?? 0}
                  onSlotChange={handlePoseSlotChange}
                  onInsert={handlePoseInsert}
                  triggerLabel="Butuh ide pose?"
                  triggerClassName={`mt-3 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-[2px] bg-[#BF3131] px-4 py-2 text-xs font-semibold text-[#FEF3E2] shadow-[3px_3px_0_#7A1C1C] transition hover:-translate-y-0.5 hover:bg-[#A02828] disabled:pointer-events-none disabled:opacity-40 ${FOCUS_RING}`}
                />
                {poseOverlays.length > 0 ? (
                  <div className="mt-3 space-y-1.5 border-t border-dashed border-[#BF3131]/20 pt-3">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A5A50]">
                      Pose terpasang ({poseOverlays.length})
                    </p>
                    <ul className="space-y-1">
                      {poseOverlays.map((overlay) => {
                        const slotIndex = overlay.slotIndex ?? 0
                        const slotPoses = poseOverlays.filter(
                          (item) => (item.slotIndex ?? 0) === slotIndex,
                        )
                        return (
                          <li
                            key={overlay.id}
                            className="flex items-center gap-1.5 rounded-[2px] border border-[#BF3131]/15 bg-[#FFFBF3] px-1.5 py-1"
                          >
                            <button
                              type="button"
                              aria-label={`Lihat pratinjau pose Slot ${slotIndex + 1}: ${overlay.label ?? "Pose"}`}
                              title="Lihat pratinjau pose"
                              onClick={() =>
                                setPosePreview({
                                  slotIndex,
                                  poseIndex: Math.max(
                                    0,
                                    slotPoses.findIndex(
                                      (item) => item.id === overlay.id,
                                    ),
                                  ),
                                })
                              }
                              className={`flex min-w-0 flex-1 items-center gap-2 text-left ${FOCUS_RING}`}
                            >
                              {overlay.imageUrl ? (
                                <img
                                  src={overlay.imageUrl}
                                  alt=""
                                  className="h-9 w-9 shrink-0 rounded-[2px] border border-[#BF3131]/15 object-cover"
                                  draggable={false}
                                />
                              ) : (
                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[2px] border border-[#BF3131]/15 bg-[#FEF3E2]">
                                  <Icon
                                    name="sparkle"
                                    className="h-4 w-4 text-[#BF3131]"
                                  />
                                </span>
                              )}
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-[11px] font-semibold text-[#2A0A0A]">
                                  {overlay.label ?? "Pose"}
                                </span>
                                <span className="block text-[10px] text-[#7A5A50]">
                                  Slot {slotIndex + 1}
                                </span>
                              </span>
                            </button>
                            <button
                              type="button"
                              aria-label={`Hapus pose dari Slot ${slotIndex + 1}`}
                              title="Hapus pose"
                              onClick={() => removePoseOverlay(overlay.id)}
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] text-[#7A5A50] transition hover:bg-[#BF3131]/10 hover:text-[#BF3131] ${FOCUS_RING}`}
                            >
                              <svg
                                viewBox="0 0 24 24"
                                className="h-3.5 w-3.5"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.2"
                                strokeLinecap="round"
                                aria-hidden="true"
                              >
                                <path d="M6 6l12 12M18 6 6 18" />
                              </svg>
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                ) : (
                  <div className="mt-3 flex items-start gap-2 border-t border-dashed border-[#BF3131]/20 pt-2.5">
                    <Icon
                      name="sparkle"
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#BF3131]"
                    />
                    <p className="text-[10px] leading-relaxed text-[#7A5A50]">
                      Pose yang sudah masuk tampil di panel ini. Klik kartunya
                      untuk melihat pratinjau, atau klik tanda × untuk
                      menghapusnya.
                    </p>
                  </div>
                )}
              </div>
            </div>
            <button
              type="button"
              aria-expanded={isPosePanelOpen}
              aria-controls="booth-pose-panel"
              aria-label={isPosePanelOpen ? "Tutup ide pose" : "Buka ide pose"}
              title={isPosePanelOpen ? "Tutup ide pose" : "Buka ide pose"}
              onClick={() => setPosePanelOpen(!isPosePanelOpen)}
              className={`pointer-events-auto absolute right-0 top-1/2 flex w-9 -translate-y-1/2 flex-col items-center gap-2 rounded-l-[3px] border border-r-0 border-[#BF3131]/35 px-1 py-4 shadow-[-12px_0_28px_-22px_rgba(42,10,10,0.5)] transition-colors ${
                isPosePanelOpen
                  ? "bg-[#FEF3E2]"
                  : "bg-[#FFFBF3] hover:bg-[#FEF3E2]"
              } ${FOCUS_RING}`}
            >
              <Icon name="sparkle" className="h-4 w-4 text-[#BF3131]" />
              <span
                className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#BF3131]"
                style={{ writingMode: "vertical-rl" }}
              >
                Ide pose
              </span>
              {poseOverlays.length > 0 ? (
                <span className="rounded-full bg-[#BF3131] px-1.5 py-0.5 text-[9px] font-bold leading-none tabular-nums text-[#FEF3E2]">
                  {poseOverlays.length}
                </span>
              ) : null}
              <Icon
                name="chevron"
                className={`h-3.5 w-3.5 text-[#BF3131] transition-transform duration-200 ${
                  isPosePanelOpen ? "-rotate-90" : "rotate-90"
                }`}
              />
            </button>
          </div>
        ) : null}
      </main>

      {allPhotosTaken && !isPreviewOpen ? (
        <div className="booth-bar fixed inset-x-0 bottom-0 z-40 border-t border-[#BF3131]/25 bg-[#FEF3E2]/95 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur-sm md:hidden">
          <div className="mx-auto flex max-w-md items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#7A5A50]">
                {totalSlots} dari {totalSlots} foto
              </p>
              <p className="truncate text-sm font-semibold text-[#2A0A0A]">
                Strip kamu siap.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                void openStripEditor()
              }}
              className={BTN_PRIMARY}
            >
              <Icon name="check" />
              Rapikan
            </button>
          </div>
        </div>
      ) : null}

      {retakeIndex !== null ? (
        <div
          className={MODAL_OVERLAY}
          role="dialog"
          aria-modal="true"
          aria-labelledby="retakeTitle"
        >
          <div className={MODAL_CARD}>
            <button
              type="button"
              aria-label="Tutup"
              className={MODAL_CLOSE}
              onClick={() => setRetakeIndex(null)}
            >
              <Icon name="close" />
            </button>
            <h2
              id="retakeTitle"
              className="pr-10 text-xl font-bold tracking-[-0.02em]"
            >
              Ganti foto ini?
            </h2>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-[#5B3A32]">
              Foto di slot {retakeIndex + 1} akan diganti dengan hasil jepretan
              baru. Slot lain tidak berubah.
            </p>
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                className={BTN_SECONDARY}
                onClick={() => setRetakeIndex(null)}
              >
                Batal
              </button>
              <button
                type="button"
                className={BTN_PRIMARY}
                onClick={() => {
                  clearPhotoSlot(retakeIndex)
                  setRetakeIndex(null)
                }}
              >
                <Icon name="camera" />
                Ganti foto
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {posePreview
        ? (() => {
            const previewPoses = poseOverlays.filter(
              (overlay) => (overlay.slotIndex ?? 0) === posePreview.slotIndex,
            )
            if (previewPoses.length === 0) return null
            const activeIndex = Math.min(
              posePreview.poseIndex,
              previewPoses.length - 1,
            )
            const activePose = previewPoses[activeIndex]
            return (
              <div
                className={MODAL_OVERLAY}
                role="dialog"
                aria-modal="true"
                aria-labelledby="posePreviewTitle"
                onClick={(event) => {
                  if (event.target === event.currentTarget) setPosePreview(null)
                }}
              >
                <div className={MODAL_CARD}>
                  <button
                    type="button"
                    aria-label="Tutup pratinjau pose"
                    className={MODAL_CLOSE}
                    onClick={() => setPosePreview(null)}
                  >
                    <Icon name="close" />
                  </button>
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#BF3131]">
                    Pose Slot {posePreview.slotIndex + 1}
                  </p>
                  <h2
                    id="posePreviewTitle"
                    className="mt-1 pr-10 text-xl font-bold tracking-[-0.02em] text-[#2A0A0A]"
                  >
                    {activePose.label ?? "Pose"}
                  </h2>
                  <div className="mt-4 flex max-h-[55vh] items-center justify-center overflow-hidden rounded-[2px] border border-[#BF3131]/15 bg-[#FEF3E2]">
                    {activePose.imageUrl ? (
                      <img
                        src={activePose.imageUrl}
                        alt={activePose.label ?? "Pose"}
                        className="max-h-[55vh] w-auto max-w-full object-contain"
                      />
                    ) : null}
                  </div>
                  {previewPoses.length > 1 ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {previewPoses.map((pose, index) => (
                        <button
                          key={pose.id}
                          type="button"
                          aria-label={`Lihat pose ${pose.label ?? "pose"}`}
                          aria-pressed={index === activeIndex}
                          onClick={() =>
                            setPosePreview({
                              slotIndex: posePreview.slotIndex,
                              poseIndex: index,
                            })
                          }
                          className={`h-14 w-14 overflow-hidden rounded-[3px] border-2 bg-[#FEF3E2] transition ${
                            index === activeIndex
                              ? "border-[#BF3131]"
                              : "border-[#BF3131]/20 hover:border-[#BF3131]/60"
                          } ${FOCUS_RING}`}
                        >
                          {pose.imageUrl ? (
                            <img
                              src={pose.imageUrl}
                              alt=""
                              className="h-full w-full object-cover"
                              draggable={false}
                            />
                          ) : null}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            )
          })()
        : null}

      {isBackConfirmOpen ? (
        <div
          className={MODAL_OVERLAY}
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="backConfirmTitle"
          aria-describedby="backConfirmBody"
        >
          <div className={MODAL_CARD}>
            <button
              type="button"
              aria-label="Tutup"
              className={MODAL_CLOSE}
              onClick={() => setIsBackConfirmOpen(false)}
            >
              <Icon name="close" />
            </button>
            <h2
              id="backConfirmTitle"
              className="pr-10 text-xl font-bold tracking-[-0.02em]"
            >
              Hapus foto yang sudah diambil?
            </h2>
            <p
              id="backConfirmBody"
              className="mt-2 max-w-sm text-sm leading-relaxed text-[#5B3A32]"
            >
              {takenCount} dari {totalSlots} foto sudah terisi. Kalau kembali
              sekarang, semua foto di sesi ini dibuang dan kamu harus memfoto
              ulang dari awal.
            </p>
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                className={BTN_SECONDARY}
                onClick={() => setIsBackConfirmOpen(false)}
              >
                Batal
              </button>
              <button
                type="button"
                className={BTN_PRIMARY}
                onClick={confirmBackToFrames}
              >
                <Icon name="back" />
                Ya, kembali
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {isResetOpen ? (
        <div
          className={MODAL_OVERLAY}
          role="dialog"
          aria-modal="true"
          aria-labelledby="resetTitle"
        >
          <div className={MODAL_CARD}>
            <button
              type="button"
              aria-label="Tutup"
              className={MODAL_CLOSE}
              onClick={() => setIsResetOpen(false)}
            >
              <Icon name="close" />
            </button>
            <h2
              id="resetTitle"
              className="pr-10 text-xl font-bold tracking-[-0.02em]"
            >
              Ulangi semua foto?
            </h2>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-[#5B3A32]">
              Semua {totalSlots} slot akan dikosongkan. Tindakan ini tidak bisa
              dibatalkan.
            </p>
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                className={BTN_SECONDARY}
                onClick={() => setIsResetOpen(false)}
              >
                Batal
              </button>
              <button
                type="button"
                className={BTN_PRIMARY}
                onClick={() => {
                  resetPhotos()
                  setIsResetOpen(false)
                }}
              >
                <Icon name="reset" />
                Ya, ulangi
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {isPreviewOpen && !isEditorOpen ? (
        <div
          className={MODAL_OVERLAY}
          role="dialog"
          aria-modal="true"
          aria-labelledby="previewTitle"
        >
          <div className={MODAL_CARD}>
            <button
              type="button"
              aria-label="Tutup"
              className={MODAL_CLOSE}
              onClick={handleClosePreview}
            >
              <Icon name="close" />
            </button>

            <h2
              id="previewTitle"
              className="pr-10 text-xl font-bold tracking-[-0.02em]"
            >
              Strip kamu siap.
            </h2>
            <p className="mt-1 text-xs text-[#7A5A50]">
              Strip PNG, {frame.isFree ? "GIF, " : ""}foto tanpa frame, dan
              video frame (klip 3 detik per slot) diunduh sebagai file terpisah.
            </p>

            <div className="mt-4 flex justify-center">
              <div className="relative border border-[#BF3131]/25 bg-[#FEF3E2] p-2.5">
                <span
                  aria-hidden="true"
                  className="absolute left-1.5 top-1.5 h-2.5 w-2.5 border-l border-t border-[#BF3131]/50"
                />
                <span
                  aria-hidden="true"
                  className="absolute right-1.5 top-1.5 h-2.5 w-2.5 border-r border-t border-[#BF3131]/50"
                />
                <span
                  aria-hidden="true"
                  className="absolute bottom-1.5 left-1.5 h-2.5 w-2.5 border-b border-l border-[#BF3131]/50"
                />
                <span
                  aria-hidden="true"
                  className="absolute bottom-1.5 right-1.5 h-2.5 w-2.5 border-b border-r border-[#BF3131]/50"
                />
                {previewImage ? (
                  <img
                    src={previewImage}
                    alt="Hasil strip foto"
                    className="max-h-[42vh] w-auto max-w-full"
                  />
                ) : null}
              </div>
            </div>

            <div className="mt-5 space-y-2">
              <p className="flex items-center justify-center gap-2 border border-dashed border-[#BF3131]/30 bg-[#FEF3E2]/60 px-3 py-2 text-center text-xs font-semibold leading-relaxed text-[#2A0A0A]">
                <Icon
                  name="sparkle"
                  className="h-4 w-4 shrink-0 text-[#BF3131]"
                />
                <span>
                  Jangan lupa tag IG{" "}
                  <span className="text-[#BF3131]">@panoricam</span> ya
                  temantimun!{" "}
                </span>
              </p>

              <button
                type="button"
                id="modalPrintButton"
                onClick={() => setIsPrintOpen(true)}
                className={`flex w-full items-center gap-3 rounded-[2px] border border-[#BF3131]/35 bg-[#FEF3E2] p-3 text-left transition duration-200 hover:-translate-y-0.5 hover:border-[#BF3131] hover:shadow-[4px_4px_0_#BF3131]/20 ${FOCUS_RING}`}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[2px] bg-[#BF3131] text-[#FEF3E2]">
                  <Icon name="print" className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-[#2A0A0A]">
                    Cetak &amp; Kirim
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-relaxed text-[#7A5A50]">
                    Cetak photostrip, ambil di studio atau antar area Bandung.
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className="shrink-0 text-lg text-[#BF3131]"
                >
                  →
                </span>
              </button>

              <button
                type="button"
                id="modalDownloadButton"
                disabled={isComposing}
                onClick={() => {
                  void downloadPhotoBundle()
                }}
                className={`${BTN_PRIMARY} w-full`}
              >
                <Icon name="download" />
                {isComposing ? "Menyiapkan…" : "Unduh Semua"}
              </button>

              <div
                className={`grid gap-2 ${frame.isFree ? "grid-cols-2" : ""}`}
              >
                <button
                  type="button"
                  id="modalDriveButton"
                  onClick={showEmailModal}
                  className={BTN_SECONDARY}
                >
                  <Icon name="mail" className="h-4 w-4" />
                  Email
                </button>
                {frame.isFree ? (
                  <button
                    type="button"
                    id="modalShareButton"
                    onClick={() => {
                      void sharePhotoStrip()
                    }}
                    className={BTN_SECONDARY}
                  >
                    <Icon name="share" className="h-4 w-4" />
                    Bagikan
                  </button>
                ) : null}
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                {baseStripImage ? (
                  <button
                    type="button"
                    id="modalEditButton"
                    onClick={handleEditAgain}
                    className={BTN_GHOST}
                  >
                    <Icon name="sparkle" className="h-4 w-4" />
                    Edit &amp; cetak ulang
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={handleClosePreview}
                  className={`${BTN_GHOST} ${baseStripImage ? "" : "sm:col-span-2"}`}
                >
                  Kembali ke kamera
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {isPrintOpen ? (
        <PrintOrderModal
          open
          onClose={() => setIsPrintOpen(false)}
          imageDataUrl={previewImage}
          frameName={frame.name}
        />
      ) : null}

      {isGifLoading ? (
        <div
          className={MODAL_OVERLAY}
          role="dialog"
          aria-modal="true"
          aria-labelledby="gifTitle"
        >
          <div className={`${MODAL_CARD} max-w-md`}>
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[2px] bg-[#BF3131]/10 text-[#BF3131]">
                <Icon name="film" />
              </span>
              <div>
                <h2
                  id="gifTitle"
                  className="text-lg font-bold tracking-[-0.02em]"
                >
                  Membuat GIF…
                </h2>
                <p className="text-xs text-[#7A5A50]">Jangan tutup tab ini.</p>
              </div>
            </div>
            <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-[#BF3131]/12">
              <div
                className="h-full bg-[#BF3131] transition-all duration-300"
                style={{ width: `${gifProgress.percentage}%` }}
              />
            </div>
            <div className="mt-2 flex items-center justify-between gap-3 text-xs text-[#7A5A50]">
              <span>{gifProgress.text}</span>
              <span className="tabular-nums">{gifProgress.percentage}%</span>
            </div>
          </div>
        </div>
      ) : null}

      {isEmailOpen ? (
        <div
          className={MODAL_OVERLAY}
          role="dialog"
          aria-modal="true"
          aria-labelledby="emailTitle"
        >
          <div className={MODAL_CARD}>
            <button
              type="button"
              aria-label="Tutup"
              className={MODAL_CLOSE}
              onClick={() => setIsEmailOpen(false)}
            >
              <Icon name="close" />
            </button>
            <h2
              id="emailTitle"
              className="pr-10 text-xl font-bold tracking-[-0.02em]"
            >
              Kirim ke email
            </h2>
            <p className="mt-1 text-xs text-[#7A5A50]">
              Strip PNG dan GIF animasi dikirim ke alamat ini.
            </p>

            <label
              htmlFor="emailInput"
              className="mt-5 block text-[10px] font-bold uppercase tracking-[0.18em] text-[#7A5A50]"
            >
              Email tujuan
            </label>
            <input
              type="email"
              id="emailInput"
              inputMode="email"
              autoComplete="email"
              className={`${INPUT_CLASS} mt-1.5`}
              placeholder="nama@email.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  void sendPhotoToDrive()
                }
              }}
            />

            <div className="mt-4 space-y-1.5 border-t border-dashed border-[#BF3131]/25 pt-3 text-xs text-[#5B3A32]">
              <p className="flex items-center gap-2">
                <Icon name="image" className="h-4 w-4 text-[#BF3131]" />
                Foto strip HD (PNG)
              </p>
              <p className="flex items-center gap-2">
                <Icon name="film" className="h-4 w-4 text-[#BF3131]" />
                {hasGif ? "GIF animasi" : "GIF animasi (dibuat otomatis)"}
              </p>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                className={BTN_SECONDARY}
                onClick={() => setIsEmailOpen(false)}
              >
                Batal
              </button>
              <button
                type="button"
                id="sendToDriveButton"
                disabled={isSending}
                className={BTN_PRIMARY}
                onClick={() => {
                  void sendPhotoToDrive()
                }}
              >
                <Icon name="mail" />
                Kirim
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {isSending ? (
        <div
          className={MODAL_OVERLAY}
          role="dialog"
          aria-modal="true"
          aria-labelledby="sendTitle"
        >
          <div className={`${MODAL_CARD} max-w-md`}>
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[2px] bg-[#BF3131]/10 text-[#BF3131]">
                <Icon name="mail" />
              </span>
              <div>
                <h2
                  id="sendTitle"
                  className="text-lg font-bold tracking-[-0.02em]"
                >
                  Mengirim…
                </h2>
                <p className="text-xs text-[#7A5A50]">
                  Tetap di halaman ini sampai selesai.
                </p>
              </div>
            </div>
            <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-[#BF3131]/12">
              <div
                className="h-full bg-[#BF3131] transition-all duration-300"
                style={{ width: `${driveProgress.percentage}%` }}
              />
            </div>
            <div className="mt-2 flex items-center justify-between gap-3 text-xs text-[#7A5A50]">
              <span>{driveProgress.text}</span>
              <span className="tabular-nums">{driveProgress.percentage}%</span>
            </div>
          </div>
        </div>
      ) : null}

      {isTestimoniOpen ? (
        <div
          id="testimoniModal"
          className={`${MODAL_OVERLAY} testimoni-modal`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="testimoniTitle"
        >
          <div className={MODAL_CARD}>
            <button
              type="button"
              aria-label="Tutup"
              className={MODAL_CLOSE}
              onClick={closeTestimoniModal}
            >
              <Icon name="close" />
            </button>

            <h2
              id="testimoniTitle"
              className="pr-10 text-xl font-bold tracking-[-0.02em]"
            >
              Gimana pengalamannya?
            </h2>
            <p className="mt-1 text-xs text-[#7A5A50]">
              Ceritamu bantu kami bikin booth ini lebih seru.
            </p>

            <div className="mt-5">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#7A5A50]">
                Rating
              </p>
              <div
                className="mt-1.5 flex gap-1"
                role="group"
                aria-label="Rating bintang"
              >
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-label={`Bintang ${value}`}
                    aria-pressed={rating === value}
                    onClick={() => setRating(value)}
                    className={`flex h-11 w-11 items-center justify-center rounded-[2px] transition ${
                      rating >= value
                        ? "text-[#BF3131]"
                        : "text-[#BF3131]/25 hover:text-[#BF3131]/50"
                    } ${FOCUS_RING}`}
                  >
                    <Icon
                      name="star"
                      className="h-7 w-7"
                      filled={rating >= value}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#7A5A50]">
                Mood
              </p>
              <div
                className="mt-1.5 flex flex-wrap gap-1.5"
                role="group"
                aria-label="Pilih emoji"
              >
                {TESTIMONI_EMOJIS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-label={`Emoji ${option}`}
                    aria-pressed={emoji === option}
                    onClick={() => setEmoji(option)}
                    className={`flex h-11 w-11 items-center justify-center rounded-[2px] border text-xl transition ${
                      emoji === option
                        ? "border-[#BF3131] bg-[#BF3131]/10"
                        : "border-transparent hover:bg-[#BF3131]/8"
                    } ${FOCUS_RING}`}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 space-y-2.5">
              <div>
                <label
                  htmlFor="testimoniName"
                  className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.18em] text-[#7A5A50]"
                >
                  Nama
                </label>
                <input
                  type="text"
                  id="testimoniName"
                  placeholder="Nama kamu"
                  minLength={2}
                  maxLength={50}
                  className={INPUT_CLASS}
                  value={testimoniName}
                  onChange={(event) => setTestimoniName(event.target.value)}
                />
              </div>

              <div>
                <label
                  htmlFor="testimoniMessage"
                  className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.18em] text-[#7A5A50]"
                >
                  Cerita singkat
                </label>
                <textarea
                  id="testimoniMessage"
                  placeholder="Seru nggak? Ada masukan?"
                  rows={3}
                  minLength={10}
                  maxLength={500}
                  className={`${INPUT_CLASS} resize-none`}
                  value={testimoniMessage}
                  onChange={(event) => setTestimoniMessage(event.target.value)}
                />
                <p className="mt-1 text-right text-[10px] tabular-nums text-[#9A7568]">
                  {testimoniMessage.length}/500
                </p>
              </div>
            </div>

            {previewImage ? (
              <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-[2px] border border-[#BF3131]/25 bg-[#FEF3E2]/60 p-3">
                <input
                  type="checkbox"
                  checked={testimoniConsent}
                  onChange={(event) =>
                    setTestimoniConsent(event.target.checked)
                  }
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#BF3131]"
                />
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-[#2A0A0A]">
                    Boleh pakai fotoku di halaman depan
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-relaxed text-[#7A5A50]">
                    Fotostrip sesi ini boleh tampil di bagian testimoni landing
                    page.
                  </span>
                </span>
              </label>
            ) : null}

            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                id="skipTestimoni"
                className={BTN_SECONDARY}
                onClick={closeTestimoniModal}
              >
                Lewati
              </button>
              <button
                type="button"
                id="submitTestimoni"
                disabled={isSubmittingTestimoni}
                className={BTN_PRIMARY}
                onClick={() => {
                  void submitTestimoni()
                }}
              >
                {isSubmittingTestimoni ? "Mengirim…" : "Kirim testimoni"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {isUploadSlotOpen ? (
        <div
          className={MODAL_OVERLAY}
          role="dialog"
          aria-modal="true"
          aria-labelledby="uploadTitle"
        >
          <div className={MODAL_CARD}>
            <button
              type="button"
              aria-label="Tutup"
              className={MODAL_CLOSE}
              onClick={() => {
                setIsUploadSlotOpen(false)
                pendingFileRef.current = null
              }}
            >
              <Icon name="close" />
            </button>
            <h2
              id="uploadTitle"
              className="pr-10 text-xl font-bold tracking-[-0.02em]"
            >
              Taruh di slot mana?
            </h2>
            <p className="mt-1 text-xs text-[#7A5A50]">
              Pilih slot untuk foto yang baru kamu unggah.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {slots.map((slot, index) => (
                <button
                  key={`upload-slot-${index}`}
                  type="button"
                  aria-label={`Slot ${index + 1}, ${photos[index] ? "sudah terisi" : "kosong"}`}
                  className={`flex min-h-16 flex-col items-start justify-center gap-0.5 rounded-[2px] border px-3 py-2.5 text-left transition ${
                    photos[index]
                      ? "border-[#BF3131]/20 bg-[#BF3131]/5 hover:border-[#BF3131]/50"
                      : "border-dashed border-[#BF3131]/35 bg-[#FEF3E2]/50 hover:border-[#BF3131]"
                  } ${FOCUS_RING}`}
                  onClick={() => {
                    void handleSlotChosen(index)
                  }}
                >
                  <span className="text-sm font-bold text-[#2A0A0A]">
                    Slot {index + 1}
                  </span>
                  <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#7A5A50]">
                    {photos[index] ? "Terisi · timpa" : "Kosong"}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {crop ? <CropModal request={crop} onClose={() => setCrop(null)} /> : null}

      {developMode ? (
        <BoothDevelopOverlay
          mode={developMode}
          imageUrl={developMode === "printing" ? developImage : null}
          imageAspectRatio={
            developMode === "printing" ? developAspectRatio : null
          }
        />
      ) : null}

      {blocked ? (
        <div
          id="activeSessionAlert"
          className={`${MODAL_OVERLAY} z-[60]`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="sessionBlockedTitle"
        >
          <div className={MODAL_CARD}>
            <h3
              id="sessionBlockedTitle"
              className="text-xl font-bold tracking-[-0.02em]"
            >
              Sesi sudah aktif
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#5B3A32]">
              Halaman ini sudah terbuka di tab atau browser lain. Tutup tab lain
              dulu, atau lanjutkan di sini.
            </p>
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                className={BTN_SECONDARY}
                onClick={goToMainMenu}
              >
                Kembali
              </button>
              <button
                type="button"
                className={BTN_PRIMARY}
                onClick={forceNewSession}
              >
                Lanjut di sini
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {sessionAlert === "takeover" ? (
        <div
          id="sessionTakeoverAlert"
          className={`${MODAL_OVERLAY} z-[60]`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="sessionTakeoverTitle"
        >
          <div className={MODAL_CARD}>
            <h3
              id="sessionTakeoverTitle"
              className="text-xl font-bold tracking-[-0.02em]"
            >
              Sesi diambil alih
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#5B3A32]">
              Booth ini baru dibuka di tab atau browser lain. Hanya satu sesi
              yang bisa aktif.
            </p>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                className={BTN_PRIMARY}
                onClick={goToMainMenu}
              >
                Kembali ke menu
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {isFramePickerOpen ? (
        <FramePickerModal
          frames={frames}
          currentFrameId={frame.id}
          onSelect={handleFrameSelect}
          onClose={() => setIsFramePickerOpen(false)}
        />
      ) : null}

      {isEditorOpen && baseStripImage ? (
        <StripEditor
          baseImage={baseStripImage}
          stickers={stickers}
          poseReferences={poseReferences}
          initialOverlays={overlays}
          initialFilter={stripFilter}
          onClose={handleEditorClose}
          onApply={handleEditorApply}
          poseSlots={slots}
          frameWidth={frame.width}
          frameHeight={frame.height}
          frameOverlayImage={frame.imageUrl ?? null}
          backgrounds={backgrounds}
          activeBackgroundId={backgroundId}
          onSelectBackground={(id) => {
            void selectBackground(id)
          }}
          backgroundBusy={backgroundBusy}
          backgroundProgress={
            backgroundProgress
              ? {
                  percent: backgroundProgress.percent,
                  text: backgroundProgress.text,
                }
              : null
          }
          backgroundSlow={backgroundSlow}
        />
      ) : null}

      {isWelcomeOpen ? <WelcomeModal onClose={closeWelcome} /> : null}
    </div>
  )
}
