"use client"

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"

import { BoothToast, type ToastType } from "@/components/public/booth/booth-toast"
import {
  FLIP_AUTOPLAY_MS,
  FLIP_MANUAL_MS,
  FlipbookBook,
  type FlipbookBookHandle,
  type TurnDirection,
} from "@/components/public/flipbook/flipbook-book"
import {
  buildMeta,
  createCoverPng,
  createFlipbookGif,
  createPhotoPagesZip,
  createPhotoPagePng,
  downloadBlob,
  flipbookFilename,
  flipbookGifFilename,
  flipbookPhotosZipFilename,
} from "@/lib/flipbook/export"
import type { FlipbookFrame } from "@/lib/flipbook/types"

type ToastState = {
  id: number
  message: string
  type: ToastType
  duration: number
}

type BusyState = {
  label: string
  progress: number | null
}

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FEF3E2]"

const BTN_PRIMARY = `inline-flex min-h-12 items-center justify-center gap-2 rounded-[2px] bg-[#BF3131] px-5 py-3 text-sm font-semibold text-[#FEF3E2] shadow-[3px_3px_0_#7A1C1C] transition duration-200 hover:-translate-y-0.5 hover:bg-[#A02828] hover:shadow-[4px_4px_0_#7A1C1C] active:translate-y-0 disabled:pointer-events-none disabled:opacity-40 ${FOCUS_RING}`

const BTN_SECONDARY = `inline-flex min-h-11 items-center justify-center gap-2 rounded-[2px] border border-[#BF3131]/35 bg-[#FFFBF3] px-4 py-2.5 text-sm font-semibold text-[#BF3131] transition duration-200 hover:border-[#BF3131] hover:bg-[#FEF3E2] disabled:pointer-events-none disabled:opacity-40 ${FOCUS_RING}`

const PAGER_BTN = `flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#BF3131]/30 bg-[#FFFBF3] text-[#BF3131] shadow-[0_8px_18px_-12px_rgba(42,10,10,0.5)] transition duration-200 hover:border-[#BF3131] hover:bg-[#BF3131] hover:text-[#FEF3E2] active:scale-95 disabled:pointer-events-none disabled:opacity-35 disabled:shadow-none ${FOCUS_RING}`

function pad(value: number): string {
  return String(value).padStart(2, "0")
}

function ArrowIcon({
  direction,
  className = "h-5 w-5",
}: {
  direction: TurnDirection
  className?: string
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={`${className} ${direction === "prev" ? "rotate-180" : ""}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  )
}

export function FlipbookViewer({
  photos,
  previewPhotos,
  frame,
  coverImage = null,
  onRetake,
  onEdit,
  onDownloaded,
}: {
  photos: string[]
  /** Foto mentah + overlay frame yang sudah diratakan lewat kanvas. */
  previewPhotos: string[] | null
  frame: FlipbookFrame | null
  /** Cover yang sudah diedit (overlay + dekorasi sudah menyatu). */
  coverImage?: string | null
  onRetake: () => void
  /** Kembali ke meja edit untuk mengubah cover lagi. */
  onEdit: () => void
  /** Dipanggil sekali setelah pengguna berhasil mengunduh hasil flipbook. */
  onDownloaded?: () => void
}) {
  const meta = useMemo(() => buildMeta(), [])
  const [current, setCurrent] = useState(0)
  const [autoplay, setAutoplay] = useState(false)
  const [flipping, setFlipping] = useState(false)
  /** Disimpan bersama referensi halaman supaya halaman lama tidak dianggap siap. */
  const [readyState, setReadyState] = useState<{
    previewPhotos: string[]
    coverImage: string | null
    frameId: number | null
  } | null>(null)
  const [toast, setToast] = useState<ToastState | null>(null)
  const [busy, setBusy] = useState<BusyState | null>(null)

  const bookRef = useRef<FlipbookBookHandle>(null)
  const toastIdRef = useRef(0)
  const frameId = frame?.id ?? null

  /** False sampai semua halaman datar, cover, dan overlay selesai di-decode. */
  const isReady =
    previewPhotos !== null &&
    readyState !== null &&
    readyState.previewPhotos === previewPhotos &&
    readyState.coverImage === coverImage &&
    readyState.frameId === frameId

  const showToast = useCallback(
    (message: string, type: ToastType = "info", duration = 4000) => {
      toastIdRef.current += 1
      setToast({ id: toastIdRef.current, message, type, duration })
    },
    [],
  )

  const dismissToast = useCallback(() => setToast(null), [])

  /**
   * Semua halaman datar (foto + overlay sudah menyatu) dan cover di-decode
   * lebih dulu supaya lembar yang dibalik tidak pernah tampil tanpa frame.
   */
  useEffect(() => {
    if (!previewPhotos) {
      return
    }
    let cancelled = false
    const urls = new Set<string>()
    for (const photo of previewPhotos) {
      urls.add(photo)
    }
    if (photos[0]) {
      urls.add(photos[0])
    }
    if (coverImage) {
      urls.add(coverImage)
    }
    if (frame?.cover) {
      urls.add(frame.cover.imageUrl)
    }
    const images = Array.from(urls, (url) => {
      const image = new window.Image()
      image.decoding = "async"
      image.src = url
      return image
    })
    void Promise.all(
      images.map((image) => image.decode().catch(() => undefined)),
    ).then(() => {
      if (!cancelled) {
        setReadyState({
          previewPhotos,
          coverImage,
          frameId: frame?.id ?? null,
        })
      }
    })
    return () => {
      cancelled = true
    }
  }, [coverImage, frame, frameId, photos, previewPhotos])

  const handleCommit = useCallback(
    (next: number) => {
      setCurrent(next)
      if (next >= photos.length) {
        setAutoplay(false)
      }
    },
    [photos.length],
  )

  const handleAnimatingChange = useCallback((value: boolean) => {
    setFlipping(value)
  }, [])

  const handleUserTurn = useCallback(() => {
    setAutoplay(false)
  }, [])

  const goNext = useCallback(() => {
    setAutoplay(false)
    bookRef.current?.flip("next", { ms: FLIP_MANUAL_MS })
  }, [])

  const goPrev = useCallback(() => {
    setAutoplay(false)
    bookRef.current?.flip("prev", { ms: FLIP_MANUAL_MS })
  }, [])

  /**
   * Putar seperti buku: seluruh lembar dibalik beruntun dengan tempo cepat
   * ala riffle flipbook, berhenti di foto terakhir. Tombol yang sama dipakai
   * untuk jeda, lanjut, atau memutar ulang dari cover.
   */
  const toggleAutoplay = useCallback(() => {
    if (autoplay) {
      setAutoplay(false)
      return
    }
    if (!isReady || photos.length === 0) {
      return
    }
    if (current >= photos.length) {
      setCurrent(0)
    }
    setAutoplay(true)
  }, [autoplay, current, isReady, photos.length])

  /* Autoplay: lembar pertama dimulai di sini; FlipbookBook menyambung
   * lembar-lembar berikutnya tanpa jeda sampai halaman terakhir. */
  useEffect(() => {
    if (!autoplay) {
      return
    }
    if (!isReady || photos.length === 0) {
      return
    }
    if (flipping) {
      return
    }
    if (current >= photos.length) {
      return
    }
    const started =
      bookRef.current?.flip("next", { ms: FLIP_AUTOPLAY_MS }) ?? false
    if (!started) {
      setAutoplay(false)
    }
  }, [autoplay, current, flipping, isReady, photos.length])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target
      if (
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return
      }
      if (event.key === "ArrowRight") {
        event.preventDefault()
        goNext()
      } else if (event.key === "ArrowLeft") {
        event.preventDefault()
        goPrev()
      } else if (event.key === " ") {
        event.preventDefault()
        toggleAutoplay()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [goNext, goPrev, toggleAutoplay])

  const currentLabel =
    current === 0 ? "Cover" : `Halaman ${current} dari ${photos.length}`
  const progressPct =
    photos.length > 0
      ? Math.min(100, Math.max(0, (current / photos.length) * 100))
      : 0

  const handleDownloadPage = async () => {
    if (busy) return
    setBusy({ label: "Menyiapkan halaman...", progress: null })
    try {
      const blob =
        current === 0
          ? await createCoverPng(photos, meta, frame, coverImage)
          : await createPhotoPagePng(photos, meta, current - 1, frame)
      const suffix = current === 0 ? "cover" : `halaman-${pad(current)}`
      downloadBlob(blob, flipbookFilename(suffix))
      showToast("Halaman flipbook tersimpan.", "success", 2500)
      onDownloaded?.()
    } catch {
      showToast("Gagal menyiapkan halaman. Coba lagi.", "error")
    } finally {
      setBusy(null)
    }
  }

  const handleDownloadAll = async () => {
    if (busy) return
    setBusy({
      label: "Menyiapkan cover & foto...",
      progress: 0,
    })
    try {
      const blob = await createPhotoPagesZip(
        photos,
        meta,
        frame,
        (progress, label) => setBusy({ label, progress }),
        coverImage,
      )
      downloadBlob(blob, flipbookPhotosZipFilename())
      showToast(
        `Cover + ${photos.length} foto tersimpan dalam satu file ZIP.`,
        "success",
        4000,
      )
      onDownloaded?.()
    } catch {
      showToast("Gagal menyiapkan file ZIP. Coba lagi.", "error")
    } finally {
      setBusy(null)
    }
  }

  const handleDownloadGif = async () => {
    if (busy) return
    setBusy({ label: "Menyiapkan GIF...", progress: 0 })
    try {
      const blob = await createFlipbookGif({
        photos,
        meta,
        frame,
        onProgress: (progress, label) =>
          setBusy({ label, progress: Math.min(99, progress) }),
      })
      downloadBlob(blob, flipbookGifFilename())
      showToast("GIF flipbook siap dibagikan.", "success", 3500)
      onDownloaded?.()
    } catch {
      showToast("GIF gagal dibuat. Coba lagi.", "error")
    } finally {
      setBusy(null)
    }
  }

  const atEnd = current >= photos.length
  const canPrev = current > 0
  const canNext = !atEnd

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

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onEdit}
            aria-label="Kembali untuk edit cover"
            className={`inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full border border-[#BF3131]/30 bg-[#FFFBF3] px-2.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#BF3131] transition hover:bg-[#BF3131] hover:text-[#FEF3E2] ${FOCUS_RING}`}
          >
            <ArrowIcon direction="prev" className="h-4 w-4" />
            Edit
          </button>
          <h2 className="text-2xl font-extrabold leading-tight tracking-[-0.03em] text-[#2A0A0A] sm:text-3xl">
            Siap diputar.
          </h2>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          {frame ? (
            <span className="border border-[#BF3131]/25 bg-[#FEF3E2] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#BF3131]">
              {frame.name}
            </span>
          ) : null}
          <span className="border border-[#BF3131]/25 bg-[#FFFBF3] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#7A5A50]">
            {photos.length} halaman
          </span>
        </div>
      </div>

      {/* Meja baca: buku fisik + kontrol halaman */}
      <div className="fb-desk relative mt-5 rounded-[20px] border border-[#BF3131]/12">
        <FlipbookBook
          ref={bookRef}
          photos={photos}
          previewPhotos={previewPhotos}
          meta={meta}
          frame={frame}
          coverImage={coverImage}
          current={current}
          ready={isReady}
          autoplay={autoplay}
          onCommit={handleCommit}
          onAnimatingChange={handleAnimatingChange}
          onUserTurn={handleUserTurn}
        />

        {!isReady ? (
          <div className="absolute inset-0 z-20 flex items-center justify-center rounded-[20px] bg-[#FEF3E2]/70">
            <span className="rounded-full border border-[#BF3131]/20 bg-[#FFFBF3] px-4 py-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#7A5A50]">
              Menyiapkan halaman…
            </span>
          </div>
        ) : null}

        <div className="fb-pager flex items-center justify-center gap-3 pb-5 sm:gap-5 sm:pb-7">
          <button
            type="button"
            onClick={goPrev}
            disabled={!canPrev}
            aria-label="Halaman sebelumnya"
            className={PAGER_BTN}
          >
            <ArrowIcon direction="prev" className="h-[18px] w-[18px]" />
          </button>
          <div className="w-[min(52vw,12.5rem)] text-center">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#5B3A32]">
              {currentLabel}
            </p>
            <div
              className="mx-auto mt-2 h-[3px] w-full overflow-hidden rounded-full bg-[#BF3131]/15"
              aria-hidden="true"
            >
              <div
                className="h-full rounded-full bg-[#BF3131] transition-[width] duration-200 ease-out"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
          <button
            type="button"
            onClick={goNext}
            disabled={!canNext}
            aria-label="Halaman berikutnya"
            className={PAGER_BTN}
          >
            <ArrowIcon direction="next" className="h-[18px] w-[18px]" />
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={toggleAutoplay}
          disabled={!isReady}
          className={BTN_SECONDARY}
        >
          {autoplay ? (
            <>
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="currentColor"
              >
                <rect x="6" y="5" width="4" height="14" rx="0.5" />
                <rect x="14" y="5" width="4" height="14" rx="0.5" />
              </svg>
              Jeda putar
            </>
          ) : (
            <>
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="currentColor"
              >
                <path d="M8 5.5v13l11-6.5z" />
              </svg>
              {!isReady ? "Menyiapkan…" : atEnd ? "Putar ulang" : "Putar otomatis"}
            </>
          )}
        </button>
        <button type="button" onClick={onRetake} className={BTN_SECONDARY}>
          Rekam ulang
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
        <p className="text-center text-[9px] font-medium uppercase leading-relaxed tracking-[0.12em] text-[#9A7A72] sm:text-[10px] sm:tracking-[0.14em]">
          Tarik halaman atau tekan tombol panah · Seret buku untuk memutar
        </p>
        <button
          type="button"
          onClick={() => bookRef.current?.resetView()}
          className="rounded-full border border-[#BF3131]/25 bg-[#FFFBF3] px-3 py-1 text-[9px] font-bold uppercase tracking-[0.16em] text-[#BF3131] transition hover:border-[#BF3131] hover:bg-[#FEF3E2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FEF3E2]"
        >
          Reset tampilan
        </button>
      </div>

      <div className="mt-5 border border-[#BF3131]/25 bg-[#FFFBF3] p-4 shadow-[0_20px_50px_-42px_rgba(42,10,10,0.7)] sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between lg:gap-6">
          <div className="lg:max-w-[250px]">
            <h3 className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#BF3131]">
              Bawa pulang
            </h3>
            {busy ? (
              <div className="mt-2.5" role="status" aria-live="polite">
                <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#7A5A50]">
                  <span>{busy.label}</span>
                  {busy.progress !== null ? (
                    <span className="tabular-nums">{busy.progress}%</span>
                  ) : null}
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#BF3131]/15">
                  <div
                    className={`h-full rounded-full bg-[#BF3131] transition-all duration-300 ${
                      busy.progress === null ? "w-1/3 animate-pulse" : ""
                    }`}
                    style={
                      busy.progress === null
                        ? undefined
                        : { width: `${busy.progress}%` }
                    }
                  />
                </div>
              </div>
            ) : (
              <p className="mt-1.5 text-xs leading-relaxed text-[#7A5A50]">
                Unduh semua (cover + seluruh halaman), halaman aktif, atau GIF
                beranimasi. Semua diproses di perangkatmu.
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDownloadAll}
              disabled={Boolean(busy)}
              className={`${BTN_PRIMARY} w-full sm:w-auto`}
            >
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
                <path d="M12 3v10M8 9l4 4 4-4M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
              </svg>
              Unduh semua (cover + {photos.length} foto)
            </button>
            <button
              type="button"
              onClick={handleDownloadPage}
              disabled={Boolean(busy)}
              className={`${BTN_SECONDARY} w-full sm:w-auto`}
            >
              Unduh halaman ini
            </button>
            <button
              type="button"
              onClick={handleDownloadGif}
              disabled={Boolean(busy)}
              className={`${BTN_SECONDARY} w-full sm:w-auto`}
            >
              Unduh GIF flipbook
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
