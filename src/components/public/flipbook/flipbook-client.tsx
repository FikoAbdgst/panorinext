"use client"

/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"

import { FaceArPicker } from "@/components/public/booth/face-ar-picker"
import { StripEditor } from "@/components/public/booth/strip-editor"
import { StripFilterOverlay } from "@/components/public/booth/strip-filter-overlay"
import { useFaceAr } from "@/components/public/booth/use-face-ar"
import { AspectFit } from "@/components/public/flipbook/aspect-fit"
import { FlipbookCutouts } from "@/components/public/flipbook/flipbook-cutouts"
import {
  BoothToast,
  type ToastType,
} from "@/components/public/booth/booth-toast"
import { BusyOverlay } from "@/components/public/loading-overlay"
import { FlipbookAssembleOverlay } from "@/components/public/flipbook/flipbook-assemble-overlay"
import { FlipbookFramePickerModal } from "@/components/public/flipbook/flipbook-frame-picker-modal"
import { FlipbookTestimonialModal } from "@/components/public/flipbook/flipbook-testimonial-modal"
import { FlipbookTutorial } from "@/components/public/flipbook/flipbook-tutorial"
import { useFlipbookStage } from "@/components/public/flipbook/flipbook-stage"
import { useHandsFreeCapture } from "@/components/public/booth/use-hands-free-capture"
import { FlipbookViewer } from "@/components/public/flipbook/flipbook-viewer"
import { FlipbookWizard } from "@/components/public/flipbook/flipbook-wizard"
import { FramedPhoto } from "@/components/public/flipbook/framed-photo"
import { useFramedPhotos } from "@/components/public/flipbook/use-framed-photos"
import {
  STRIP_FILTERS,
  applyStripFilterEffects,
  stripFilterCss,
  stripFilterLabel,
  type StripFilterValue,
  type StripOverlay,
} from "@/lib/booth/decorate"
import {
  createFacePointMapper,
  drawFaceArEffect,
  faceArLabel,
  type FaceArEffectValue,
} from "@/lib/booth/face-ar"
import {
  FLIPBOOK_CLIP_MS,
  FLIPBOOK_CLIP_SECONDS,
  FLIPBOOK_FRAME_INTERVAL_MS,
  FLIPBOOK_PAGE_COUNT,
} from "@/lib/constants"
import {
  FLIPBOOK_FRAME_ASPECT,
  FLIPBOOK_FRAME_HEIGHT,
  FLIPBOOK_FRAME_WIDTH,
} from "@/lib/flipbook/constants"
import { buildMeta, createCoverEditBase } from "@/lib/flipbook/export"
import {
  overlayIndexFor,
  pageAssetAt,
  type FlipbookFrame,
} from "@/lib/flipbook/types"
import type { BoothSticker } from "@/lib/stickers/types"

type FacingMode = "user" | "environment"

type ToastState = {
  id: number
  message: string
  type: ToastType
  duration: number
}

const COUNTDOWN_OPTIONS = [3, 5, 10] as const

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FEF3E2]"

const BTN_PRIMARY = `inline-flex min-h-12 items-center justify-center gap-2 rounded-[2px] bg-[#BF3131] px-5 py-3 text-sm font-semibold text-[#FEF3E2] shadow-[3px_3px_0_#7A1C1C] transition duration-200 hover:-translate-y-0.5 hover:bg-[#A02828] hover:shadow-[4px_4px_0_#7A1C1C] active:translate-y-0 disabled:pointer-events-none disabled:opacity-40 ${FOCUS_RING}`

const BTN_SECONDARY = `inline-flex min-h-11 items-center justify-center gap-2 rounded-[2px] border border-[#BF3131]/35 bg-[#FFFBF3] px-4 py-2.5 text-sm font-semibold text-[#BF3131] transition duration-200 hover:border-[#BF3131] hover:bg-[#FEF3E2] disabled:pointer-events-none disabled:opacity-40 ${FOCUS_RING}`

const BTN_GHOST = `inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[2px] px-2.5 text-xs font-semibold text-[#7A3E32] transition hover:bg-[#BF3131]/8 hover:text-[#2A0A0A] disabled:pointer-events-none disabled:opacity-40 ${FOCUS_RING}`

const ICON_BUTTON = `flex h-11 w-11 items-center justify-center rounded-full bg-[#FEF3E2]/90 text-[#2A0A0A] shadow-[0_6px_18px_-10px_rgba(42,10,10,0.7)] backdrop-blur transition hover:bg-[#FEF3E2] disabled:pointer-events-none disabled:opacity-45 ${FOCUS_RING}`

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

function isIosDevice(): boolean {
  if (typeof navigator === "undefined") {
    return false
  }
  return /iPad|iPhone|iPod/.test(navigator.userAgent)
}

function pad(value: number): string {
  return String(value).padStart(2, "0")
}

function emptyPhotos(): Array<string | null> {
  return Array.from({ length: FLIPBOOK_PAGE_COUNT }, () => null)
}

/** Nama query param frame, sama seperti `/booth?frame_id=`. */
const FRAME_PARAM = "frame_id"

/**
 * Membaca frame awal dari URL. Tanpa id yang valid tidak ada frame terpilih,
 * jadi kamera baru bisa dinyalakan setelah pengguna memilih satu frame.
 */
function frameIdFromParam(
  value: string | null,
  frames: FlipbookFrame[],
): number | null {
  const id = value ? Number(value) : Number.NaN
  if (Number.isInteger(id) && frames.some((frame) => frame.id === id)) {
    return id
  }
  return null
}

/**
 * Menyalin frame yang sedang dipakai kamera ke address bar tanpa navigasi
 * server, mengikuti perilaku `/booth`. `replaceState` dipakai supaya tombol
 * "Back" tidak dipenuhi satu entri untuk tiap ganti frame.
 */
function syncFrameParam(id: number | null): void {
  try {
    const params = new URLSearchParams(window.location.search)
    if (id === null) {
      params.delete(FRAME_PARAM)
    } else {
      params.set(FRAME_PARAM, String(id))
    }
    const query = params.toString()
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`,
    )
  } catch {
    /* URL tidak bisa diubah; sesi flipbook tetap berjalan. */
  }
}

function ArrowLeftIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M15 19l-7-7 7-7" />
    </svg>
  )
}

function RecordIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="currentColor"
    >
      <circle cx="12" cy="12" r="6" />
    </svg>
  )
}

function StopIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="currentColor"
    >
      <rect x="6" y="6" width="12" height="12" rx="1" />
    </svg>
  )
}

function FilterIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 5h18l-7 8v6l-4 2v-8z" />
    </svg>
  )
}

function ToolsIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M18 18h2" />
      <circle cx="16" cy="6" r="2" />
      <circle cx="10" cy="12" r="2" />
      <circle cx="16" cy="18" r="2" />
    </svg>
  )
}

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={`h-3.5 w-3.5 shrink-0 transition-transform ${
        open ? "rotate-180" : ""
      }`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  )
}

function HandsFreeIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M18 11V6a2 2 0 0 0-4 0" />
      <path d="M14 10V4a2 2 0 0 0-4 0v2" />
      <path d="M10 10.5V5a2 2 0 0 0-4 0v9" />
      <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-1.5a6 6 0 0 1-4.6-2.2l-3.2-3.9a2 2 0 0 1 3-2.6L10 15.5" />
    </svg>
  )
}

function MirrorIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 3v18" />
      <path d="M8 7L4 12l4 5" />
      <path d="M16 7l4 5-4 5" />
    </svg>
  )
}

function SwapIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 9a7 7 0 0112-3l2 2" />
      <path d="M18 4v4h-4" />
      <path d="M20 15a7 7 0 01-12 3l-2-2" />
      <path d="M6 20v-4h4" />
    </svg>
  )
}

function FrameIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="4" y="4" width="16" height="16" rx="1.5" />
      <path d="M8 4v16M16 4v16M4 8h16M4 16h16" />
    </svg>
  )
}

export function FlipbookClient({
  frames,
  stickers,
}: {
  frames: FlipbookFrame[]
  stickers: BoothSticker[]
}) {
  const searchParams = useSearchParams()
  const { stage, setStage } = useFlipbookStage()
  const [countdownSetting, setCountdownSetting] = useState<number>(3)
  const [filter, setFilter] = useState<StripFilterValue>("none")
  const filterCss = stripFilterCss(filter)
  const [faceEffect, setFaceEffect] = useState<FaceArEffectValue>("none")
  const [isMirrored, setIsMirrored] = useState(true)
  const [facingMode, setFacingMode] = useState<FacingMode>("user")
  const [selectedFrameId, setSelectedFrameId] = useState<number | null>(() =>
    frameIdFromParam(searchParams.get(FRAME_PARAM), frames),
  )
  const [isFramePickerOpen, setIsFramePickerOpen] = useState(false)
  const [coverImage, setCoverImage] = useState<string | null>(null)
  /** Gambar cover sebelum dekorasi; dipakai lagi saat editor dibuka ulang. */
  const [coverBase, setCoverBase] = useState<string | null>(null)
  /** Dekorasi cover tersimpan supaya masih bisa dipilih dan diubah. */
  const [coverOverlays, setCoverOverlays] = useState<StripOverlay[]>([])
  const [coverFilter, setCoverFilter] = useState<StripFilterValue>("none")
  const [coverEditBase, setCoverEditBase] = useState<string | null>(null)
  const [isPreparingCover, setIsPreparingCover] = useState(false)
  const [isAssembling, setIsAssembling] = useState(false)
  /** Label overlay loading transparan (muat frame / buka kamera). */
  const [busyLabel, setBusyLabel] = useState<string | null>(null)

  const [photos, setPhotos] = useState<Array<string | null>>(emptyPhotos)
  const [activeIndex, setActiveIndex] = useState(0)
  /** True sejak tombol rekam ditekan (termasuk hitung mundur) sampai selesai. */
  const [isCapturing, setIsCapturing] = useState(false)
  /** True hanya selama video 6 detik benar-benar berjalan. */
  const [isRecording, setIsRecording] = useState(false)
  const [countdownDisplay, setCountdownDisplay] = useState<string | null>(null)
  const [cameraError, setCameraError] = useState<string | null>(null)
  /** Dialog konfirmasi sebelum rekaman yang ada dibuang. */
  const [isRetakeConfirmOpen, setIsRetakeConfirmOpen] = useState(false)
  /** Dialog konfirmasi sebelum foto yang sudah diambil dibuang lewat "Kembali". */
  const [isBackConfirmOpen, setIsBackConfirmOpen] = useState(false)
  const [isTestimonialOpen, setIsTestimonialOpen] = useState(false)
  const [isHandsFreeEnabled, setIsHandsFreeEnabled] = useState(false)
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false)
  const [isToolsPanelOpen, setIsToolsPanelOpen] = useState(false)

  const [toast, setToast] = useState<ToastState | null>(null)

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const faceArCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const handsFreeCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const photosRef = useRef<Array<string | null>>(photos)
  const captureRunRef = useRef(0)
  const toastIdRef = useRef(0)
  const resultDialogRef = useRef<HTMLDivElement | null>(null)
  const bookTriggerRef = useRef<HTMLButtonElement | null>(null)
  const assemblyTimerRef = useRef<number | null>(null)
  /** Selesai saat semua overlay frame aktif sudah di-decode browser. */
  const overlayReadyRef = useRef<Promise<void>>(Promise.resolve())
  const framePickerOpenRef = useRef(false)
  const retakeConfirmRef = useRef(false)
  const coverEditorOpenRef = useRef(false)
  const testimonialOpenRef = useRef(false)
  const hasShownTestimonialRef = useRef(false)
  const testimonialTimerRef = useRef<number | null>(null)

  useEffect(() => {
    photosRef.current = photos
  }, [photos])

  useEffect(() => {
    testimonialOpenRef.current = isTestimonialOpen
  }, [isTestimonialOpen])

  const promptTestimonial = useCallback(() => {
    if (hasShownTestimonialRef.current) return
    hasShownTestimonialRef.current = true
    if (testimonialTimerRef.current !== null) {
      window.clearTimeout(testimonialTimerRef.current)
    }
    /* Beri jeda supaya toast unduhan selesai dibaca dulu. */
    testimonialTimerRef.current = window.setTimeout(() => {
      testimonialTimerRef.current = null
      setIsTestimonialOpen(true)
    }, 900)
  }, [])

  useEffect(() => {
    retakeConfirmRef.current = isRetakeConfirmOpen
  }, [isRetakeConfirmOpen])

  useEffect(() => {
    coverEditorOpenRef.current = Boolean(coverEditBase)
  }, [coverEditBase])

  /**
   * URL baru mencerminkan frame saat mode kamera aktif, bukan saat masih
   * memilih frame. Ganti frame lewat modal di mode kamera ikut menyesuaikan.
   */
  useEffect(() => {
    if (stage === "frame") {
      return
    }
    syncFrameParam(selectedFrameId)
  }, [selectedFrameId, stage])

  useEffect(() => {
    return () => {
      if (assemblyTimerRef.current !== null) {
        window.clearTimeout(assemblyTimerRef.current)
      }
      if (testimonialTimerRef.current !== null) {
        window.clearTimeout(testimonialTimerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    const root = document.documentElement
    const fullscreen = stage === "capture" || stage === "book"
    if (!fullscreen) {
      delete root.dataset.flipbookCapture
      return
    }
    /* Navbar & hero disembunyikan saat kamera dan hasil flipbook aktif. */
    root.dataset.flipbookCapture = "true"
    document
      .getElementById("flipbook-studio")
      ?.scrollIntoView({ behavior: "smooth", block: "start" })
    return () => {
      delete root.dataset.flipbookCapture
    }
  }, [stage])

  useEffect(() => {
    if (stage !== "book") {
      return
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === "Escape" &&
        !framePickerOpenRef.current &&
        !retakeConfirmRef.current &&
        !coverEditorOpenRef.current &&
        !testimonialOpenRef.current
      ) {
        setStage("capture")
      }
    }
    const previousOverflow = document.body.style.overflow
    const trigger = bookTriggerRef.current
    document.body.style.overflow = "hidden"
    window.addEventListener("keydown", onKeyDown)
    resultDialogRef.current?.focus()
    return () => {
      window.removeEventListener("keydown", onKeyDown)
      document.body.style.overflow = previousOverflow
      trigger?.focus()
    }
  }, [stage, setStage])

  const showToast = useCallback(
    (message: string, type: ToastType = "info", duration = 4000) => {
      toastIdRef.current += 1
      setToast({ id: toastIdRef.current, message, type, duration })
    },
    [],
  )

  const dismissToast = useCallback(() => setToast(null), [])

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
  }, [])

  const attachStream = useCallback(
    async (stream: MediaStream, mode: FacingMode) => {
      streamRef.current = stream
      const video = videoRef.current
      if (video) {
        video.srcObject = stream
        try {
          await video.play()
        } catch {
          /* Autoplay bisa ditunda browser; elemen tetap menampilkan frame. */
        }
      }
      setFacingMode(mode)
      setCameraError(null)
      setBusyLabel(null)
    },
    [],
  )

  const startWebcam = useCallback(
    async (mode: FacingMode) => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices) {
        setCameraError("Kamera tidak tersedia di perangkat ini.")
        setBusyLabel(null)
        return
      }

      const requestStream = async (
        target: FacingMode,
      ): Promise<MediaStream | null> => {
        const ios = isIosDevice()
        try {
          return await navigator.mediaDevices.getUserMedia({
            video: {
              width: { ideal: ios ? 1920 : 2560 },
              height: { ideal: ios ? 1080 : 1440 },
              aspectRatio: { ideal: FLIPBOOK_FRAME_ASPECT },
              facingMode: target,
              frameRate: { ideal: 30, max: 60 },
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
        setBusyLabel(null)
        return
      }

      await attachStream(stream, mode)
    },
    [attachStream, stopStream],
  )

  useEffect(() => {
    if (stage !== "capture") {
      return
    }
    /* Ditunda satu tick agar setState pertama tidak terjadi di badan effect. */
    const timer = window.setTimeout(() => {
      void startWebcam("user")
    }, 0)
    return () => {
      window.clearTimeout(timer)
      captureRunRef.current += 1
      stopStream()
      setIsCapturing(false)
      setIsRecording(false)
      setCountdownDisplay(null)
    }
  }, [stage, startWebcam, stopStream])

  const takenCount = photos.filter(Boolean).length
  const allFilled = takenCount === photos.length
  /** Daftar foto terisi yang stabil, supaya viewer tidak memuat ulang aset
   * setiap render. */
  const takenPhotos = useMemo(
    () => photos.filter((photo): photo is string => Boolean(photo)),
    [photos],
  )
  /** Ada rekaman tersimpan: tombol rekam berhenti dipakai, ganti lewat dialog rekam ulang. */
  const hasRecording = takenCount > 0
  const selectedFrame =
    frames.find((frame) => frame.id === selectedFrameId) ?? null
  /** Versi datar halaman (foto + overlay menyatu) untuk pratinjau & viewer. */
  const framedPhotos = useFramedPhotos(takenPhotos, selectedFrame, allFilled)
  const activePages = selectedFrame?.pages ?? []
  const activePageAsset = pageAssetAt(activePages, activeIndex)
  /** Overlay yang sedang tampil. Semua overlay sudah terpasang di layar,
   * jadi pergantian halaman saat merekam tidak menunggu gambar dimuat. */
  const activeAssetIndex = overlayIndexFor(activeIndex, activePages.length)
  const activeFrameRatio =
    activePageAsset && activePageAsset.width > 0 && activePageAsset.height > 0
      ? activePageAsset.width / activePageAsset.height
      : FLIPBOOK_FRAME_ASPECT

  const resetPhotos = useCallback(() => {
    const empty = emptyPhotos()
    photosRef.current = empty
    setPhotos(empty)
    setActiveIndex(0)
    /* Cover lama tidak boleh menempel ke rekaman atau frame yang baru. */
    setCoverImage(null)
    setCoverBase(null)
    setCoverOverlays([])
    setCoverFilter("none")
    setCoverEditBase(null)
  }, [])

  /**
   * Semua overlay frame aktif diunduh dan di-decode lebih dulu, memakai URL
   * asli yang sama persis dengan yang dipasang di atas video. Dengan begini
   * overlay tinggal dilukis dari cache browser: tidak ada permintaan gambar
   * baru di tengah rekaman, jadi tidak ada frame yang kosong sesaat.
   *
   * `decode()` dipanggil setelah `src` dipasang. Tanpa itu browser hanya
   * menyelesaikan unduhannya dan menunda decode sampai gambar benar-benar
   * dilukis; overlay yang masih `opacity: 0` dilewati, jadi saat halaman itu
   * tiba-tiba tampil di tengah rekaman gambarnya belum siap (berkedip).
   */
  useEffect(() => {
    const urls = [
      selectedFrame?.cover?.imageUrl ?? null,
      selectedFrame?.back?.imageUrl ?? null,
      ...(selectedFrame?.pages ?? []).map((asset) => asset?.imageUrl ?? null),
    ].filter((url): url is string => Boolean(url))
    const images = urls.map((url) => {
      const image = new window.Image()
      image.decoding = "async"
      image.src = url
      return image
    })
    /* Rekaman menunggu promise ini sebentar supaya frame pertama tidak
     * diambil sebelum overlay siap dilukis. */
    overlayReadyRef.current = Promise.all(
      images.map((image) => image.decode().catch(() => undefined)),
    ).then(() => undefined)
  }, [selectedFrame])

  const waitCountdown = useCallback(
    async (token: number): Promise<boolean> => {
      for (let remaining = countdownSetting; remaining > 0; remaining -= 1) {
        if (token !== captureRunRef.current) {
          return false
        }
        setCountdownDisplay(String(remaining))
        await sleep(1000)
      }
      if (token !== captureRunRef.current) {
        return false
      }
      setCountdownDisplay(null)
      return true
    },
    [countdownSetting],
  )

  const {
    status: faceArStatus,
    landmarksRef: faceArLandmarksRef,
    retry: retryFaceAr,
  } = useFaceAr({
    enabled: stage === "capture" && !cameraError,
    effect: faceEffect,
    videoRef,
    overlayRef: faceArCanvasRef,
    mirrored: isMirrored,
  })

  /**
   * Mengambil satu frame dari video yang sedang berjalan. Hasil selalu
   * di-crop tengah ke 16:9 dan berukuran tetap, supaya cocok dengan overlay
   * walaupun webcam mengeluarkan rasio berbeda. JPEG dipakai agar capture cepat dan
   * jadwal 500 ms tidak terganggu.
   */
  const captureAt = useCallback(
    (index: number): boolean => {
      const video = videoRef.current
      if (
        !video ||
        !Number.isFinite(index) ||
        video.videoWidth === 0 ||
        video.videoHeight === 0
      ) {
        return false
      }

      const vw = video.videoWidth
      const vh = video.videoHeight
      let sw = vw
      let sh = vh
      if (vw / vh > FLIPBOOK_FRAME_ASPECT) {
        sw = Math.round(vh * FLIPBOOK_FRAME_ASPECT) // terlalu lebar: crop kiri-kanan
      } else {
        sh = Math.round(vw / FLIPBOOK_FRAME_ASPECT) // terlalu tinggi: crop atas-bawah
      }
      const sx = Math.round((vw - sw) / 2)
      const sy = Math.round((vh - sh) / 2)

      const canvas = document.createElement("canvas")
      canvas.width = FLIPBOOK_FRAME_WIDTH
      canvas.height = FLIPBOOK_FRAME_HEIGHT
      const ctx = canvas.getContext("2d")
      if (!ctx) {
        return false
      }

      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = "high"
      ctx.save()
      if (isMirrored) {
        ctx.translate(canvas.width, 0)
        ctx.scale(-1, 1)
      }
      ctx.filter = filterCss
      ctx.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height)
      ctx.restore()
      applyStripFilterEffects(ctx, filter, canvas.width, canvas.height)
      if (faceEffect !== "none") {
        const landmarks = faceArLandmarksRef.current
        if (landmarks && landmarks.length > 0) {
          const mapPoint = createFacePointMapper({
            width: canvas.width,
            height: canvas.height,
            mirror: isMirrored,
            cropX: sx / vw,
            cropY: sy / vh,
            cropWidth: sw / vw,
            cropHeight: sh / vh,
          })
          drawFaceArEffect(ctx, faceEffect, landmarks, mapPoint)
        }
      }

      const dataUrl = canvas.toDataURL("image/jpeg", 0.92)
      const next = [...photosRef.current]
      next[index] = dataUrl
      photosRef.current = next
      setPhotos(next)
      return true
    },
    [faceArLandmarksRef, faceEffect, filter, filterCss, isMirrored],
  )

  const stopRecording = () => {
    captureRunRef.current += 1
    setIsCapturing(false)
    setIsRecording(false)
    setCountdownDisplay(null)
    /* Klip yang tidak lengkap dibuang. */
    resetPhotos()
    showToast("Rekaman dibatalkan.", "info", 2500)
  }

  const handleRecord = async () => {
    if (isCapturing || photosRef.current.some(Boolean)) {
      return
    }

    setIsCapturing(true)
    const token = ++captureRunRef.current
    try {
      const ready = await waitCountdown(token)
      if (!ready) {
        return
      }

      /* Tunggu overlay selesai di-decode, tapi jangan menggantung rekaman
       * bila browser lambat: setelah 4 detik tetap jalan. */
      await Promise.race([overlayReadyRef.current, sleep(4000)])
      if (token !== captureRunRef.current) {
        return
      }

      resetPhotos()
      setIsRecording(true)

      const startAt = performance.now()
      for (let i = 0; i < FLIPBOOK_PAGE_COUNT; i += 1) {
        /* Jadwal absolut dari startAt supaya tidak drift: 0, 500, 1000, ... */
        const wait =
          startAt + i * FLIPBOOK_FRAME_INTERVAL_MS - performance.now()
        if (wait > 0) {
          await sleep(wait)
        }
        if (token !== captureRunRef.current) {
          return
        }

        setActiveIndex(i)
        if (!captureAt(i)) {
          resetPhotos()
          showToast("Kamera belum siap. Rekaman dibatalkan.", "warning")
          return
        }
      }

      /* Genapkan sampai durasi video benar-benar 6 detik. */
      const remain = startAt + FLIPBOOK_CLIP_MS - performance.now()
      if (remain > 0) {
        await sleep(remain)
      }
      if (token !== captureRunRef.current) {
        return
      }

      showToast(
        `Video ${FLIPBOOK_CLIP_SECONDS} detik selesai. ${FLIPBOOK_PAGE_COUNT} frame siap diputar.`,
        "success",
      )
    } finally {
      if (token === captureRunRef.current) {
        setIsCapturing(false)
        setIsRecording(false)
        setCountdownDisplay(null)
      }
    }
  }

  /* --- Deteksi gestur (hands free) -------------------------------------- */

  const handsFreePaused =
    stage !== "capture" ||
    isCapturing ||
    hasRecording ||
    isFramePickerOpen ||
    isRetakeConfirmOpen ||
    Boolean(coverEditBase) ||
    isAssembling ||
    isTestimonialOpen ||
    Boolean(cameraError)

  const handleHandsFreeTrigger = () => {
    if (isCapturing || photosRef.current.some(Boolean)) return
    void handleRecord()
  }

  const handleHandsFreeError = useCallback(
    (message: string) => {
      setIsHandsFreeEnabled(false)
      showToast(message, "error", 4500)
    },
    [showToast],
  )

  const handsFree = useHandsFreeCapture({
    enabled: isHandsFreeEnabled && stage === "capture",
    videoRef,
    overlayRef: handsFreeCanvasRef,
    paused: handsFreePaused,
    mirrored: isMirrored,
    onTrigger: handleHandsFreeTrigger,
    onError: handleHandsFreeError,
  })

  const activeFilterLabel =
    filter !== "none" && faceEffect !== "none"
      ? `${stripFilterLabel(filter)} · ${faceArLabel(faceEffect)}`
      : faceEffect !== "none"
        ? faceArLabel(faceEffect)
        : stripFilterLabel(filter)
  const hasCameraEffect = filter !== "none" || faceEffect !== "none"
  const activeToolSummary = isHandsFreeEnabled
    ? "Hands Free"
    : `Timer ${countdownSetting}s`

  /* Label status Hands Free di atas pratinjau kamera. */
  const handsFreePercent = Math.round(handsFree.progress * 100)
  let handsFreeLabel: string
  if (handsFree.phase === "loading") {
    handsFreeLabel = "Menyiapkan detektor gestur…"
  } else if (handsFree.phase === "holding") {
    handsFreeLabel = "Tahan telapak tangan…"
  } else if (handsFree.phase === "release") {
    handsFreeLabel = "Turunkan tangan dulu, lalu angkat lagi"
  } else if (handsFree.phase === "paused") {
    handsFreeLabel = hasRecording
      ? "Rekaman sudah tersimpan"
      : isCapturing
        ? "Gestur terdeteksi · merekam…"
        : "Deteksi dijeda sementara"
  } else if (handsFree.phase === "error") {
    handsFreeLabel = "Detektor gestur tidak tersedia"
  } else {
    handsFreeLabel = "Angkat telapak tangan untuk merekam"
  }

  const toggleHandsFree = () => {
    if (isCapturing || hasRecording || cameraError) return
    const next = !isHandsFreeEnabled
    setIsHandsFreeEnabled(next)
    if (next) {
      showToast(
        "Hands Free aktif: angkat telapak tangan terbuka untuk mulai merekam.",
        "info",
        3800,
      )
    }
  }

  const handleRetake = () => {
    captureRunRef.current += 1
    if (assemblyTimerRef.current !== null) {
      window.clearTimeout(assemblyTimerRef.current)
      assemblyTimerRef.current = null
    }
    setIsAssembling(false)
    resetPhotos()
    setIsCapturing(false)
    setIsRecording(false)
    setCountdownDisplay(null)
    setStage("capture")
    showToast(
      `Tekan rekam untuk merekam ulang video ${FLIPBOOK_CLIP_SECONDS} detik.`,
      "info",
      4500,
    )
  }

  /** Rekam ulang selalu membuang rekaman lama, jadi minta izin dulu. */
  const requestRetake = () => setIsRetakeConfirmOpen(true)

  const confirmRetake = () => {
    setIsRetakeConfirmOpen(false)
    handleRetake()
  }

  /** Hentikan rekaman yang sedang berjalan tanpa mengubah halaman. */
  const cancelCapture = useCallback(() => {
    captureRunRef.current += 1
    setIsCapturing(false)
    setIsRecording(false)
    setCountdownDisplay(null)
  }, [])

  /**
   * Kembali ke pilih frame. Bila sudah ada foto terekam, minta izin dulu:
   * foto itu dibuang dan tidak ikut tersimpan.
   */
  const handleBackStage = () => {
    if (stage !== "capture") {
      return
    }
    if (photosRef.current.some(Boolean)) {
      setIsBackConfirmOpen(true)
      return
    }
    cancelCapture()
    setStage("frame")
  }

  const confirmBackStage = () => {
    setIsBackConfirmOpen(false)
    cancelCapture()
    resetPhotos()
    setStage("frame")
    showToast("Foto dibuang. Pilih frame untuk mulai lagi.", "info", 3500)
  }

  const openFramePicker = useCallback(() => {
    framePickerOpenRef.current = true
    setIsFramePickerOpen(true)
  }, [])

  const closeFramePicker = useCallback(() => {
    framePickerOpenRef.current = false
    setIsFramePickerOpen(false)
  }, [])

  /** Ganti frame = sesi baru: foto dan cover lama langsung dibuang. */
  const handleSelectFrame = useCallback(
    async (id: number) => {
      if (id === selectedFrameId) return
      cancelCapture()
      setIsAssembling(false)
      if (assemblyTimerRef.current !== null) {
        window.clearTimeout(assemblyTimerRef.current)
        assemblyTimerRef.current = null
      }
      const nextFrame = frames.find((frame) => frame.id === id) ?? null
      const urls = [
        nextFrame?.cover?.imageUrl ?? null,
        nextFrame?.back?.imageUrl ?? null,
        ...(nextFrame?.pages ?? []).map((asset) => asset?.imageUrl ?? null),
      ].filter((url): url is string => Boolean(url))
      if (urls.length > 0) {
        setBusyLabel("Memuat frame…")
        try {
          await Promise.all(
            urls.map((url) => {
              const image = new window.Image()
              image.src = url
              return image.decode().catch(() => undefined)
            }),
          )
        } catch {
          /* Tetap lanjut walau pratinjau frame gagal di-decode. */
        }
        await new Promise((resolve) => window.setTimeout(resolve, 220))
      }
      setSelectedFrameId(id)
      resetPhotos()
      setBusyLabel(null)
    },
    [cancelCapture, frames, resetPhotos, selectedFrameId],
  )

  /**
   * Langkah setelah rekaman: ratakan cover menjadi satu gambar, lalu buka
   * meja edit. Halaman foto tetap memakai frame aslinya.
   */
  const handleOpenCoverEditor = async () => {
    if (isPreparingCover) {
      return
    }
    const taken = photos.filter((photo): photo is string => Boolean(photo))
    if (taken.length !== photos.length) {
      showToast("Rekam dulu semua halaman sebelum lanjut.", "warning")
      return
    }
    /* Saat edit ulang, buka gambar dasar yang belum didekorasi dan pasang
     * lagi overlay lama. Dengan begitu dekorasi sebelumnya tetap berupa objek
     * yang bisa dipilih, dipindah, atau dihapus—bukan menyatu di gambar. */
    if (coverBase) {
      setCoverEditBase(coverBase)
      return
    }
    setIsPreparingCover(true)
    try {
      const base = await createCoverEditBase(taken, buildMeta(), selectedFrame)
      setCoverBase(base)
      setCoverEditBase(base)
    } catch {
      showToast("Cover gagal disiapkan. Coba lagi.", "error")
    } finally {
      setIsPreparingCover(false)
    }
  }

  /** Cover hasil edit disimpan, lalu animasi susun berjalan singkat. */
  const handleCoverApply = (result: {
    image: string
    overlays: StripOverlay[]
    filter: StripFilterValue
  }) => {
    setCoverImage(result.image)
    /* Simpan dekorasi terpisah dari gambar agar bisa diedit lagi nanti. */
    setCoverOverlays(result.overlays)
    setCoverFilter(result.filter)
    setCoverEditBase(null)
    if (assemblyTimerRef.current !== null) {
      window.clearTimeout(assemblyTimerRef.current)
    }
    setIsAssembling(true)
    assemblyTimerRef.current = window.setTimeout(() => {
      setIsAssembling(false)
      setStage("book")
      assemblyTimerRef.current = null
    }, 1900)
  }

  const activeLabel = `Halaman ${pad(activeIndex + 1)}`

  return (
    <div className="relative">
      {toast ? (
        <BoothToast
          key={toast.id}
          message={toast.message}
          type={toast.type}
          duration={toast.duration}
          onDone={dismissToast}
        />
      ) : null}
      <BusyOverlay show={busyLabel !== null} label={busyLabel ?? "Memuat…"} />
      <BusyOverlay show={isPreparingCover} label="Menyiapkan cover…" />

      {stage === "frame" ? (
        <FlipbookWizard
          frames={frames}
          selectedFrameId={selectedFrameId}
          onSelectFrame={handleSelectFrame}
          onStartCapture={() => {
            const firstEmpty = photos.findIndex((photo) => !photo)
            setActiveIndex(firstEmpty === -1 ? 0 : firstEmpty)
            setBusyLabel("Membuka kamera…")
            setStage("capture")
          }}
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-center">
          <div className="mx-auto w-full min-w-0 max-w-3xl lg:mx-0 lg:max-w-none">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleBackStage}
                aria-label="Kembali ke pilih frame"
                className={`${BTN_GHOST} -ml-1.5`}
              >
                <ArrowLeftIcon />
                Kembali
              </button>

              <div className="flex flex-wrap items-center justify-end gap-2">
                {allFilled ? null : (
                  <button
                    type="button"
                    onClick={openFramePicker}
                    aria-label={`Ganti frame${
                      selectedFrame ? `, sekarang ${selectedFrame.name}` : ""
                    }`}
                    className={`${BTN_SECONDARY} min-h-10 px-3 text-[11px]`}
                  >
                    <FrameIcon />
                    Ganti frame
                  </button>
                )}
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] tabular-nums text-[#7A5A50]">
                  {takenCount + 1}/{photos.length + 1} lembar
                </span>
              </div>
            </div>

            <div className="relative mt-3 overflow-hidden rounded-[3px] border border-[#BF3131]/30 bg-[#2A0A0A] shadow-[0_28px_60px_-38px_rgba(42,10,10,0.8)]">
              <div
                className="relative w-full"
                style={{ aspectRatio: `${activeFrameRatio}` }}
              >
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="h-full w-full object-cover"
                  style={{
                    transform: isMirrored ? "scaleX(-1)" : undefined,
                    filter: filterCss,
                  }}
                />
                <StripFilterOverlay filter={filter} className="z-[5]" />

                <canvas
                  ref={faceArCanvasRef}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-[6] h-full w-full"
                />

                <canvas
                  ref={handsFreeCanvasRef}
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 z-[12] h-full w-full transition-opacity duration-200 ${
                    isHandsFreeEnabled ? "opacity-100" : "opacity-0"
                  }`}
                />

                {/* Semua overlay halaman ditumpuk dan hanya satu yang terlihat.
                 * Dengan cara ini overlay halaman berikutnya sudah tergambar
                 * sebelum halaman itu terekam, jadi tidak ada frame yang telat
                 * muncul di video.
                 *
                 * URL asli dipakai langsung (bukan lewat optimizer Next) dan
                 * gambarnya sudah diunduh + di-decode di awal oleh efek di atas.
                 * Permintaan optimizer untuk PNG besar butuh waktu berbeda-beda
                 * tiap ukuran layar, dan itulah yang membuat overlay kadang
                 * tampil, kadang tidak. Dengan URL yang sama seperti hasil
                 * preload, browser tinggal melukis dari cache.
                 *
                 * `decoding="sync"` penting di sini: overlay yang masih
                 * transparan bisa belum di-decode browser, lalu tampil kosong
                 * sesaat ketika diaktifkan (terlihat seperti frame telat
                 * terender pada rekaman pertama). */}
                {!cameraError
                  ? activePages.map((asset, assetIndex) =>
                      asset ? (
                        <img
                          key={asset.id}
                          src={asset.imageUrl}
                          alt=""
                          draggable={false}
                          decoding={
                            assetIndex === activeAssetIndex ? "sync" : "auto"
                          }
                          className={`pointer-events-none absolute inset-0 z-10 h-full w-full object-cover ${
                            assetIndex === activeAssetIndex
                              ? "opacity-100"
                              : "opacity-0"
                          }`}
                        />
                      ) : null,
                    )
                  : null}

                {cameraError ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#2A0A0A] p-6 text-center text-[#FEF3E2]">
                    <span className="flex h-12 w-12 items-center justify-center rounded-full border border-[#FEF3E2]/30">
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        className="h-6 w-6"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M4 8h3l1.6-2h6.8L17 8h3v10H4z" />
                        <path d="M4 4l16 16" />
                      </svg>
                    </span>
                    <p className="text-sm font-bold">Kamera belum aktif</p>
                    <p className="max-w-xs text-xs leading-relaxed text-[#FEF3E2]/75">
                      {cameraError}
                    </p>
                    <div className="mt-1 flex flex-wrap justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          void startWebcam(facingMode)
                        }}
                        className="inline-flex min-h-11 items-center justify-center rounded-[2px] bg-[#FEF3E2] px-4 py-2 text-xs font-bold text-[#BF3131] transition hover:bg-white"
                      >
                        Coba lagi
                      </button>
                    </div>
                  </div>
                ) : null}

                <div className="pointer-events-none absolute left-3 top-3 z-20 flex items-center gap-2">
                  <span className="rounded-[2px] bg-[#FEF3E2]/90 px-2 py-1 text-[9px] font-bold uppercase tracking-[0.14em] text-[#2A0A0A]">
                    {activeLabel}
                  </span>
                  {isRecording ? (
                    <span className="inline-flex items-center gap-1.5 rounded-[2px] bg-[#BF3131] px-2 py-1 text-[9px] font-bold uppercase tracking-[0.18em] text-[#FEF3E2]">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#FEF3E2]" />
                      REC
                    </span>
                  ) : null}
                </div>

                {isHandsFreeEnabled ? (
                  <div
                    role="status"
                    aria-live="polite"
                    className="pointer-events-none absolute left-3 top-12 z-20 max-w-[calc(100%-1.5rem)] rounded-[2px] border border-[#FEF3E2]/20 bg-[#2A0A0A]/85 px-2.5 py-1.5 text-[10px] font-semibold leading-snug text-[#FEF3E2] shadow-[0_8px_20px_-12px_rgba(0,0,0,0.8)] backdrop-blur-sm"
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
                        <HandsFreeIcon />
                      ) : (
                        <span
                          aria-hidden="true"
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                            handsFree.phase === "ready"
                              ? "animate-pulse bg-[#F16767] motion-reduce:animate-none"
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

                {isCapturing ? (
                  <button
                    type="button"
                    onClick={stopRecording}
                    className="absolute right-3 top-3 z-20 inline-flex min-h-11 items-center gap-1.5 rounded-[2px] bg-[#BF3131] px-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#FEF3E2] shadow-[0_8px_20px_-10px_rgba(0,0,0,0.8)] transition hover:bg-[#A02828] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FEF3E2]"
                  >
                    <StopIcon />
                    <span className="hidden sm:inline">Batal</span>
                  </button>
                ) : null}

                {countdownDisplay ? (
                  <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#2A0A0A]/20">
                    <span className="text-[clamp(4.5rem,16vw,9rem)] font-extrabold leading-none text-[#FEF3E2] [text-shadow:0_4px_30px_rgba(0,0,0,0.55)]">
                      {countdownDisplay}
                    </span>
                  </div>
                ) : null}

                {!cameraError ? (
                  <div className="absolute inset-x-0 bottom-0 z-20 bg-[linear-gradient(0deg,rgba(42,10,10,0.8)_0%,rgba(42,10,10,0)_100%)] px-4 pb-3.5 pt-10">
                    <div className="flex items-end justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setIsMirrored((value) => !value)}
                          disabled={isCapturing}
                          aria-pressed={isMirrored}
                          aria-label="Balik tampilan kamera"
                          title="Balik tampilan"
                          className={ICON_BUTTON}
                        >
                          <MirrorIcon />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void startWebcam(
                              facingMode === "user" ? "environment" : "user",
                            )
                          }}
                          disabled={isCapturing}
                          aria-label="Ganti kamera depan atau belakang"
                          title="Ganti kamera"
                          className={ICON_BUTTON}
                        >
                          <SwapIcon />
                        </button>
                      </div>

                      <div className="flex flex-col items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (isCapturing) {
                              stopRecording()
                              return
                            }
                            void handleRecord()
                          }}
                          disabled={hasRecording && !isCapturing}
                          aria-label={
                            isCapturing
                              ? "Batalkan rekaman"
                              : hasRecording
                                ? "Rekaman sudah tersimpan, pakai tombol rekam ulang"
                                : `Rekam video ${FLIPBOOK_CLIP_SECONDS} detik`
                          }
                          className={`flex h-16 w-16 items-center justify-center rounded-full border-[3px] border-[#FEF3E2] bg-[#BF3131] text-[#FEF3E2] shadow-[0_10px_30px_-12px_rgba(0,0,0,0.8)] transition duration-200 hover:scale-105 hover:bg-[#A02828] active:scale-95 disabled:pointer-events-none disabled:opacity-50 ${FOCUS_RING}`}
                        >
                          {isCapturing ? <StopIcon /> : <RecordIcon />}
                        </button>
                        <span className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#FEF3E2]/85">
                          {isRecording
                            ? "Merekam..."
                            : isCapturing
                              ? "Bersiap..."
                              : hasRecording
                                ? "Tersimpan"
                                : "Rekam"}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="mt-3 border border-[#BF3131]/25 bg-[#FFFBF3] p-1.5">
              <div className="grid grid-cols-2 overflow-hidden rounded-[10px] border border-[#BF3131]/25">
                <button
                  type="button"
                  aria-expanded={isFilterPanelOpen}
                  aria-controls="flipbookFilterPanel"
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
                    <FilterIcon />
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
                  <ChevronIcon open={isFilterPanelOpen} />
                </button>

                <button
                  type="button"
                  aria-expanded={isToolsPanelOpen}
                  aria-controls="flipbookToolsPanel"
                  onClick={() => {
                    setIsToolsPanelOpen((open) => !open)
                    setIsFilterPanelOpen(false)
                  }}
                  className={`flex min-h-14 items-center gap-2.5 border-l border-dashed border-[#BF3131]/25 px-3 py-2 text-left transition ${
                    isToolsPanelOpen
                      ? "bg-[#BF3131] text-[#FEF3E2]"
                      : isHandsFreeEnabled || isMirrored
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
                    <ToolsIcon />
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
                  <ChevronIcon open={isToolsPanelOpen} />
                </button>
              </div>

              {isFilterPanelOpen ? (
                <div
                  id="flipbookFilterPanel"
                  className="mt-1.5 border-t border-dashed border-[#BF3131]/20 pt-1.5"
                >
                  <div
                    role="group"
                    aria-label="Filter kamera"
                    className="flex flex-wrap items-center gap-1.5"
                  >
                    {STRIP_FILTERS.map((option) => {
                      const active = filter === option.value
                      return (
                        <button
                          key={option.value}
                          type="button"
                          aria-pressed={active}
                          disabled={isCapturing}
                          onClick={() => setFilter(option.value)}
                          className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full border px-2.5 text-[10px] font-semibold transition disabled:pointer-events-none disabled:opacity-50 sm:px-3 ${
                            active
                              ? "border-[#BF3131] bg-[#BF3131] text-[#FEF3E2] shadow-[0_4px_12px_-6px_rgba(191,49,49,0.85)]"
                              : "border-[#BF3131]/25 bg-[#FFFBF3] text-[#7A3E32] hover:border-[#BF3131]/60"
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
                  id="flipbookToolsPanel"
                  className="mt-1.5 flex flex-wrap items-center gap-1 border-t border-dashed border-[#BF3131]/20 pt-1.5 sm:gap-1.5"
                >
                <span className="mr-0.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#7A5A50] sm:mr-1">
                  Timer
                </span>
                {COUNTDOWN_OPTIONS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={countdownSetting === option}
                    disabled={isCapturing}
                    onClick={() => setCountdownSetting(option)}
                    className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border px-2.5 text-[11px] font-semibold tabular-nums transition disabled:pointer-events-none disabled:opacity-50 sm:px-3 ${
                      countdownSetting === option
                        ? "border-[#BF3131] bg-[#BF3131] text-[#FEF3E2]"
                        : "border-[#BF3131]/25 bg-[#FFFBF3] text-[#7A3E32] hover:border-[#BF3131]/60"
                    } ${FOCUS_RING}`}
                  >
                    {`${option}s`}
                  </button>
                ))}

                <button
                  type="button"
                  aria-pressed={isHandsFreeEnabled}
                  aria-label="Hands Free: deteksi gestur telapak tangan"
                  title="Tunjukkan telapak tangan terbuka untuk mulai merekam tanpa menekan tombol"
                  disabled={isCapturing || hasRecording || Boolean(cameraError)}
                  onClick={toggleHandsFree}
                  className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border px-3 text-[11px] font-semibold transition disabled:pointer-events-none disabled:opacity-50 ${
                    isHandsFreeEnabled
                      ? "border-[#BF3131] bg-[#BF3131] text-[#FEF3E2]"
                      : "border-[#BF3131]/25 bg-[#FFFBF3] text-[#7A3E32] hover:border-[#BF3131]/60"
                  } ${FOCUS_RING}`}
                >
                  <HandsFreeIcon />
                  Hands Free
                </button>
                </div>
              ) : null}
            </div>

            <p className="mt-3 text-[11px] leading-relaxed text-[#7A5A50]">
              {allFilled
                ? `Rekaman ${FLIPBOOK_CLIP_SECONDS} detik sudah tersimpan. Pakai “Rekam ulang” bila ingin mengambil video baru.`
                : hasRecording
                  ? "Rekaman sedang disiapkan. Tombol rekam aktif lagi setelah rekam ulang."
                  : isHandsFreeEnabled
                    ? handsFree.phase === "release"
                      ? "Tangan masih terangkat. Turunkan dulu, lalu angkat lagi untuk mulai merekam."
                      : `Hands Free aktif: angkat telapak tangan terbuka dan tahan sebentar${handsFree.phase === "loading" ? " (menyiapkan detektor…)" : ""}. Satu gestur memulai rekaman ${FLIPBOOK_CLIP_SECONDS} detik.`
                    : `Tekan rekam untuk merekam video ${FLIPBOOK_CLIP_SECONDS} detik (${photos.length} foto + cover).`}
            </p>
          </div>

          <aside className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border border-dashed border-[#BF3131]/25 bg-[#FFFBF3]/70 px-3 py-2">
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#7A5A50]">
                Panduan
              </span>
              <FlipbookTutorial />
            </div>

            <div className="border border-[#BF3131]/25 bg-[#FFFBF3] p-3 sm:p-4">
              <h3 className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#7A5A50]">
                Hasil
              </h3>

              {/* 21 lembar = 1 cover + 20 foto, ukuran tetap seperti sebelumnya. */}
              <div className="mt-3 grid grid-cols-4 gap-1.5 sm:grid-cols-6 sm:gap-2 lg:grid-cols-3">
                {selectedFrame?.cover ? (
                  <div className="relative aspect-video overflow-hidden rounded-[2px] border border-[#BF3131]/35 bg-[#BF3131]">
                    <AspectFit
                      ratio={
                        selectedFrame.cover.width > 0 &&
                        selectedFrame.cover.height > 0
                          ? selectedFrame.cover.width / selectedFrame.cover.height
                          : FLIPBOOK_FRAME_ASPECT
                      }
                      boxClassName="bg-[#FEF3E2]"
                    >
                      <img
                        src={selectedFrame.cover.imageUrl}
                        alt="Cover flipbook"
                        draggable={false}
                        decoding="async"
                        className="absolute inset-0 h-full w-full object-cover"
                      />
                      <FlipbookCutouts
                        asset={selectedFrame.cover}
                        photo={photos[0] ?? null}
                        showGuides={false}
                      />
                    </AspectFit>
                    <span className="absolute inset-x-0 bottom-0 bg-[#2A0A0A]/70 py-px text-center text-[7px] font-extrabold uppercase leading-tight tracking-[0.1em] text-[#FEF3E2]">
                      Cover
                    </span>
                  </div>
                ) : (
                  <div className="relative aspect-video overflow-hidden rounded-[2px] border border-dashed border-[#BF3131]/30 bg-[#FEF3E2]/70">
                    <span className="flex h-full w-full items-center justify-center text-[8px] font-extrabold uppercase tracking-[0.08em] text-[#BF3131]/40">
                      Cover
                    </span>
                  </div>
                )}
                {photos.map((photo, index) => {
                  const pageAsset = pageAssetAt(
                    selectedFrame?.pages ?? [],
                    index,
                  )
                  return (
                    <div
                      key={index}
                      className="relative aspect-video overflow-hidden rounded-[2px] border border-[#BF3131]/20 bg-[#FEF3E2]/70"
                    >
                      {photo ? (
                        framedPhotos?.[index] ? (
                          <img
                            key={framedPhotos[index]}
                            src={framedPhotos[index]}
                            alt={`Halaman ${index + 1}`}
                            draggable={false}
                            decoding="async"
                            className="h-full w-full object-cover"
                          />
                        ) : pageAsset ? (
                          <FramedPhoto photo={photo} asset={pageAsset} />
                        ) : (
                          <img
                            src={photo}
                            alt={`Halaman ${index + 1}`}
                            draggable={false}
                            className="h-full w-full object-cover"
                          />
                        )
                      ) : (
                        <span className="flex h-full w-full items-center justify-center text-[11px] font-extrabold tabular-nums text-[#BF3131]/40">
                          {pad(index + 1)}
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>

              {allFilled ? (
                <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
                  <button
                    ref={bookTriggerRef}
                    type="button"
                    onClick={() => {
                      void handleOpenCoverEditor()
                    }}
                    disabled={isPreparingCover}
                    className={BTN_PRIMARY}
                  >
                    {isPreparingCover ? "Menyiapkan cover..." : "Selanjutnya"}
                  </button>
                  <button
                    type="button"
                    onClick={requestRetake}
                    className={BTN_SECONDARY}
                  >
                    Rekam ulang
                  </button>
                </div>
              ) : (
                <p className="mt-3 text-[11px] leading-relaxed text-[#7A5A50]">
                  Hasil muncul setelah video {FLIPBOOK_CLIP_SECONDS} detik
                  selesai direkam.
                </p>
              )}
            </div>
          </aside>
        </div>
      )}

      {stage === "book" ? (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-[#2A0A0A]/70 p-0 backdrop-blur-[2px] sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="flipbook-result-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setStage("capture")
            }
          }}
        >
          <div
            ref={resultDialogRef}
            tabIndex={-1}
            className="relative flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-t-[16px] border border-[#BF3131]/25 bg-[#FEF3E2] shadow-[0_-18px_50px_-30px_rgba(42,10,10,0.6)] outline-none sm:max-h-[90vh] sm:rounded-[3px] sm:shadow-[0_24px_60px_-30px_rgba(42,10,10,0.55)]"
          >
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#BF3131]/20 bg-[#FEF3E2]/95 px-4 py-2.5 sm:px-6">
              <p
                id="flipbook-result-title"
                className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#7A5A50]"
              >
                Hasil flipbook
              </p>
              <div className="flex flex-wrap items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setStage("capture")}
                  className={`${BTN_SECONDARY} min-h-10 px-3 text-xs`}
                >
                  Tutup
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                  >
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto overscroll-contain">
              <div className="mx-auto w-full max-w-6xl px-4 pb-8 pt-4 sm:px-6 sm:pb-10 sm:pt-5">
                <FlipbookViewer
                  photos={takenPhotos}
                  previewPhotos={framedPhotos}
                  frame={selectedFrame}
                  coverImage={coverImage}
                  onRetake={requestRetake}
                  onEdit={() => {
                    void handleOpenCoverEditor()
                  }}
                  onDownloaded={promptTestimonial}
                />
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {isFramePickerOpen ? (
        <FlipbookFramePickerModal
          frames={frames}
          selectedFrameId={selectedFrameId}
          onSelect={handleSelectFrame}
          onClose={closeFramePicker}
        />
      ) : null}

      {coverEditBase ? (
        <StripEditor
          baseImage={coverEditBase}
          underlayImage={photos[0] ?? null}
          stickers={stickers}
          initialOverlays={coverOverlays}
          initialFilter={coverFilter}
          onClose={() => setCoverEditBase(null)}
          onApply={handleCoverApply}
          eyebrow="Meja cover"
          title="Rapikan cover dulu"
          description="Tambah stiker dan teks, atur letak, lalu selesai. Halaman lain tetap memakai frame aslinya."
          previewLabel="Pratinjau cover"
          applyLabel="Selesai & susun"
          applyBusyLabel="Menyusun…"
          showStickers={stickers.length > 0}
          showFilters={false}
          initialAspectRatio={FLIPBOOK_FRAME_ASPECT}
          stageOverlay={
            selectedFrame?.cover ? (
              <FlipbookCutouts
                asset={selectedFrame.cover}
                photo={photos[0] ?? null}
              />
            ) : null
          }
        />
      ) : null}

      {isAssembling ? (
        <FlipbookAssembleOverlay
          coverImage={coverImage}
          photos={takenPhotos}
          previewPhotos={framedPhotos}
          frame={selectedFrame}
          pageCount={photos.length}
        />
      ) : null}

      {isBackConfirmOpen ? (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-[#2A0A0A]/70 p-4 backdrop-blur-[2px]"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="flipbookBackTitle"
          aria-describedby="flipbookBackBody"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setIsBackConfirmOpen(false)
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setIsBackConfirmOpen(false)
            }
          }}
        >
          <div className="w-full max-w-sm border border-[#BF3131]/30 bg-[#FEF3E2] p-5 shadow-[0_24px_60px_-30px_rgba(42,10,10,0.6)] sm:p-6">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#BF3131]/12 text-[#BF3131]">
                <ArrowLeftIcon />
              </span>
              <div className="min-w-0">
                <h2
                  id="flipbookBackTitle"
                  className="text-lg font-extrabold leading-tight tracking-[-0.02em] text-[#2A0A0A]"
                >
                  Hapus foto yang sudah diambil?
                </h2>
                <p
                  id="flipbookBackBody"
                  className="mt-1.5 text-[13px] leading-relaxed text-[#7A5A50]"
                >
                  {photos.length} halaman sudah terekam. Kalau kembali sekarang,
                  foto itu dibuang dan kamu harus merekam ulang dari awal.
                </p>
              </div>
            </div>

            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                autoFocus
                onClick={() => setIsBackConfirmOpen(false)}
                className={`${BTN_SECONDARY} order-2 sm:order-1`}
              >
                Batal
              </button>
              <button
                type="button"
                onClick={confirmBackStage}
                className={`${BTN_PRIMARY} order-1 sm:order-2`}
              >
                Ya, kembali
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {isTestimonialOpen ? (
        <FlipbookTestimonialModal
          onClose={() => setIsTestimonialOpen(false)}
          onSubmitted={() =>
            showToast("Terima kasih atas testimoni kamu!", "success", 4000)
          }
        />
      ) : null}

      {isRetakeConfirmOpen ? (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-[#2A0A0A]/70 p-4 backdrop-blur-[2px]"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="flipbookRetakeTitle"
          aria-describedby="flipbookRetakeBody"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setIsRetakeConfirmOpen(false)
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setIsRetakeConfirmOpen(false)
            }
          }}
        >
          <div className="w-full max-w-sm border border-[#BF3131]/30 bg-[#FEF3E2] p-5 shadow-[0_24px_60px_-30px_rgba(42,10,10,0.6)] sm:p-6">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#BF3131]/12 text-[#BF3131]">
                <SwapIcon />
              </span>
              <div className="min-w-0">
                <h2
                  id="flipbookRetakeTitle"
                  className="text-lg font-extrabold leading-tight tracking-[-0.02em] text-[#2A0A0A]"
                >
                  Rekam ulang sekarang?
                </h2>
                <p
                  id="flipbookRetakeBody"
                  className="mt-1.5 text-[13px] leading-relaxed text-[#7A5A50]"
                >
                  {photos.length} frame dan edit cover saat ini akan dibuang.
                  Kamu perlu merekam video {FLIPBOOK_CLIP_SECONDS} detik lagi dari
                  awal.
                </p>
              </div>
            </div>

            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                autoFocus
                onClick={() => setIsRetakeConfirmOpen(false)}
                className={`${BTN_SECONDARY} order-2 sm:order-1`}
              >
                Batal
              </button>
              <button
                type="button"
                onClick={confirmRetake}
                className={`${BTN_PRIMARY} order-1 sm:order-2`}
              >
                Ya, rekam ulang
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
