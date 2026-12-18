"use client"

/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState, type CSSProperties } from "react"

import { AspectFit } from "@/components/public/flipbook/aspect-fit"
import { FlipbookCutouts } from "@/components/public/flipbook/flipbook-cutouts"
import {
  FrameAssetImage,
  frameThumbnailUrl,
  type FrameAssetImageVariant,
} from "@/components/public/flipbook/frame-asset-image"
import { FLIPBOOK_PAGE_COUNT } from "@/lib/constants"
import {
  FLIPBOOK_FRAME_HEIGHT,
  FLIPBOOK_FRAME_WIDTH,
} from "@/lib/flipbook/constants"
import {
  pageAssetAt,
  type FlipbookAsset,
  type FlipbookFrame,
} from "@/lib/flipbook/types"
import { getSlotTransform } from "@/lib/frames/rotation"

const FRAME_SAMPLE_PHOTO = "/images/m1.jpeg"
/** Jeda niat hover sebelum memuat halaman tambahan (ms). */
const HOVER_INTENT_MS = 140
/**
 * Satu permintaan optimizer dalam satu waktu: PNG sumber 4K butuh 2–3,5 detik
 * per berkas, dan bila dua diminta bersamaan waktunya mendekati batas timeout
 * upstream 7 detik yang menyebabkan 504.
 */
const MAX_CONCURRENT_PRELOADS = 1
/** Jumlah lembar total flipbook: cover + 20 foto. */
const TOTAL_LEAVES = FLIPBOOK_PAGE_COUNT + 1

let activePreloads = 0
let drainingPreloadQueue = false
const preloadQueue: Array<() => void> = []

function drainPreloadQueue() {
  if (drainingPreloadQueue) {
    return
  }
  drainingPreloadQueue = true
  try {
    while (activePreloads < MAX_CONCURRENT_PRELOADS && preloadQueue.length > 0) {
      const start = preloadQueue.shift()
      start?.()
    }
  } finally {
    drainingPreloadQueue = false
  }
}

/**
 * Antrean global untuk memuat lembar thumbnail. Tugas yang dibatalkan (kursor
 * sudah keluar sebelum giliran jalan) dilewati agar sapuan kursor cepat tidak
 * menimbun puluhan permintaan.
 */
function schedulePreload<T>(
  isCancelled: () => boolean,
  task: () => Promise<T>,
): Promise<T | null> {
  return new Promise((resolve) => {
    const start = () => {
      if (isCancelled()) {
        resolve(null)
        drainPreloadQueue()
        return
      }
      activePreloads += 1
      void task().then(
        (value) => {
          activePreloads -= 1
          drainPreloadQueue()
          resolve(value)
        },
        () => {
          activePreloads -= 1
          drainPreloadQueue()
          resolve(null)
        },
      )
    }
    preloadQueue.push(start)
    drainPreloadQueue()
  })
}

async function probeImage(src: string): Promise<boolean> {
  try {
    const image = new window.Image()
    image.decoding = "async"
    image.src = src
    await image.decode()
    return true
  } catch {
    return false
  }
}

/**
 * Menyiapkan varian gambar untuk satu lembar: coba versi optimizer kecil dulu,
 * bila gagal (mis. 504) coba URL asli.
 */
async function prepareThumb(
  imageUrl: string,
): Promise<FrameAssetImageVariant | null> {
  if (await probeImage(frameThumbnailUrl(imageUrl))) {
    return "thumb"
  }
  if (await probeImage(imageUrl)) {
    return "raw"
  }
  return null
}

/**
 * Satu lembar contoh: foto sampel di slot frame, overlay PNG di atasnya.
 *
 * Foto dan overlay baru ditampilkan bersamaan setelah overlay selesai
 * dimuat. Sebelum itu yang terlihat hanya kotak foto mentah tanpa frame
 * (kesan foto terpotong), jadi selama memuat ditampilkan penanda ringan.
 */
function ThumbLayer({
  asset,
  variant = "raw",
  showCutouts = false,
  preloaded = false,
}: {
  asset: FlipbookAsset
  variant?: FrameAssetImageVariant
  showCutouts?: boolean
  /** Lembar sudah di-decode sebelum dipasang, jadi langsung tampil. */
  preloaded?: boolean
}) {
  const width = asset.width > 0 ? asset.width : FLIPBOOK_FRAME_WIDTH
  const height = asset.height > 0 ? asset.height : FLIPBOOK_FRAME_HEIGHT
  const [loadedUrl, setLoadedUrl] = useState<string | null>(
    preloaded ? asset.imageUrl : null,
  )
  const ready = loadedUrl === asset.imageUrl

  return (
    <>
      {!ready ? (
        <span className="absolute inset-0 z-0 flex items-center justify-center bg-[#FFFBF3] text-[9px] font-bold uppercase tracking-[0.12em] text-[#BF3131]/45">
          Memuat…
        </span>
      ) : null}
      <span
        aria-hidden="true"
        className={`absolute inset-0 block transition-opacity duration-150 ${
          ready ? "opacity-100" : "opacity-0"
        }`}
      >
        {asset.slots.length > 0 ? (
          asset.slots.map((slot, index) => (
            <span
              key={`${asset.id}-thumb-slot-${index}`}
              className="absolute overflow-hidden"
              style={{
                left: `${(slot.x / width) * 100}%`,
                top: `${(slot.y / height) * 100}%`,
                width: `${(slot.w / width) * 100}%`,
                height: `${(slot.h / height) * 100}%`,
                transform: getSlotTransform(slot),
                transformOrigin: "center",
              }}
            >
              <img
                src={FRAME_SAMPLE_PHOTO}
                alt=""
                draggable={false}
                decoding="async"
                className="h-full w-full object-cover"
              />
            </span>
          ))
        ) : (
          <img
            src={FRAME_SAMPLE_PHOTO}
            alt=""
            draggable={false}
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover"
          />
        )}
      </span>
      <FrameAssetImage
        key={`${asset.imageUrl}-${variant}`}
        asset={asset}
        variant={variant}
        eager
        className="z-10 object-cover"
        onLoad={() => setLoadedUrl(asset.imageUrl)}
        onError={() => setLoadedUrl(asset.imageUrl)}
      />
      {ready && showCutouts && asset.cutouts.length > 0 ? (
        <FlipbookCutouts
          asset={asset}
          photo={FRAME_SAMPLE_PHOTO}
          className="z-20"
          showGuides={false}
        />
      ) : null}
    </>
  )
}

/**
 * Thumbnail cover frame flipbook dengan contoh foto di belakangnya.
 *
 * Saat kursor masuk, seluruh lembar flipbook (cover + 20 foto = 21 lembar)
 * dimuat malas lewat varian kecil optimizer dengan antrean terbatas, lalu
 * dibalik satu per satu seperti flipbook mini. Overlay halaman dipetakan ke 20
 * foto lewat `pageAssetAt`, jadi hanya 10 overlay unik yang diunduh. Tidak ada
 * pemuatan seluruh overlay 4K saat halaman dibuka, sehingga kartu tetap cepat
 * tampil dan optimizer tidak kebanjiran permintaan yang berujung 504.
 */
export function FramePickerThumb({ frame }: { frame: FlipbookFrame }) {
  const [isHovered, setIsHovered] = useState(false)
  const [readyOverlays, setReadyOverlays] = useState<
    Record<number, FrameAssetImageVariant>
  >({})
  const aliveRef = useRef(true)
  const hoverRef = useRef(false)
  const readyRef = useRef(new Map<number, FrameAssetImageVariant>())
  const requestedRef = useRef(new Set<number>())
  const hoverTimerRef = useRef<number | null>(null)

  const cover = frame.cover ?? frame.pages[0] ?? null
  /* 20 foto memakai 10 overlay unik (2 foto per overlay). */
  const overlayAssets = frame.pages.filter(
    (asset): asset is FlipbookAsset => Boolean(asset),
  )
  const uniqueOverlayAssets = overlayAssets.filter(
    (asset, index, list) =>
      list.findIndex((candidate) => candidate.id === asset.id) === index,
  )
  const photoLeaves = Array.from({ length: FLIPBOOK_PAGE_COUNT }, (_, index) => {
    const asset = pageAssetAt(frame.pages, index)
    return asset ? { index, asset } : null
  }).filter(
    (leaf): leaf is { index: number; asset: FlipbookAsset } => Boolean(leaf),
  )
  const readyLeaves = photoLeaves.flatMap(({ index, asset }) => {
    const variant = readyOverlays[asset.id]
    return variant ? [{ index, asset, variant }] : []
  })
  /* Siklus tetap (tidak berubah saat lembar baru siap) supaya animasi yang
   * sedang berjalan tidak melompat. */
  const cycle = Math.max(1.8, TOTAL_LEAVES * 0.22 + 1.2)

  const clearHoverTimer = () => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current)
      hoverTimerRef.current = null
    }
  }

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
      if (hoverTimerRef.current !== null) {
        window.clearTimeout(hoverTimerRef.current)
      }
    }
  }, [])

  if (!cover) {
    return (
      <span className="flex h-full w-full items-center justify-center text-[9px] font-bold uppercase tracking-[0.12em] text-[#BF3131]/55">
        Belum ada aset
      </span>
    )
  }

  const width = cover.width > 0 ? cover.width : FLIPBOOK_FRAME_WIDTH
  const height = cover.height > 0 ? cover.height : FLIPBOOK_FRAME_HEIGHT

  const queuePages = () => {
    uniqueOverlayAssets.forEach((asset) => {
      if (
        readyRef.current.has(asset.id) ||
        requestedRef.current.has(asset.id)
      ) {
        return
      }
      requestedRef.current.add(asset.id)
      void schedulePreload(
        () => !hoverRef.current || !aliveRef.current,
        () => prepareThumb(asset.imageUrl),
      ).then((variant) => {
        if (!variant) {
          requestedRef.current.delete(asset.id)
          return
        }
        if (!aliveRef.current) {
          return
        }
        readyRef.current.set(asset.id, variant)
        setReadyOverlays(Object.fromEntries(readyRef.current))
      })
    })
  }

  const handlePointerEnter = (pointerType: string) => {
    if (pointerType === "touch") {
      return
    }
    hoverRef.current = true
    setIsHovered(true)
    if (readyRef.current.size >= uniqueOverlayAssets.length) {
      return
    }
    clearHoverTimer()
    hoverTimerRef.current = window.setTimeout(() => {
      hoverTimerRef.current = null
      if (hoverRef.current) {
        queuePages()
      }
    }, HOVER_INTENT_MS)
  }

  const handlePointerLeave = () => {
    hoverRef.current = false
    setIsHovered(false)
    clearHoverTimer()
  }

  const live = isHovered && readyLeaves.length > 0

  return (
    <span
      className={`relative flex h-full w-full items-center justify-center ${
        live ? "thumb-live" : ""
      }`}
      onPointerEnter={(event) => handlePointerEnter(event.pointerType)}
      onPointerLeave={handlePointerLeave}
      onPointerCancel={handlePointerLeave}
    >
      <span className="flex h-full w-full items-center justify-center transition-transform duration-200 ease-out hover:-translate-y-0.5 hover:scale-[1.03]">
        <AspectFit ratio={width / height} boxClassName="bg-[#FFFBF3]">
          {/* Cover statis di dasar: saat semua lembar selesai terbalik, kartu
           * menampilkan cover lagi tanpa kotak kosong sebelum siklus berulang. */}
          <span className="absolute inset-0 z-0 block overflow-hidden rounded-[1px] bg-[#FFFBF3]">
            <ThumbLayer asset={cover} showCutouts />
          </span>
          {readyLeaves.length > 0 ? (
            <span
              aria-hidden="true"
              className={`absolute inset-0 block transition-opacity duration-150 ${
                isHovered ? "opacity-100" : "opacity-0"
              }`}
            >
              {readyLeaves.map(({ index, asset, variant }) => (
                <span
                  key={`photo-leaf-${index}-${asset.id}`}
                  className="thumb-leaf absolute inset-0 block overflow-hidden rounded-[1px]"
                  style={
                    {
                      zIndex: FLIPBOOK_PAGE_COUNT - index,
                      "--thumb-index": index + 1,
                      "--thumb-cycle": `${cycle}s`,
                    } as CSSProperties
                  }
                >
                  <ThumbLayer asset={asset} variant={variant} preloaded />
                </span>
              ))}
            </span>
          ) : null}
          <span
            className="thumb-leaf absolute inset-0 block overflow-hidden rounded-[1px]"
            style={
              {
                zIndex: TOTAL_LEAVES,
                "--thumb-index": 0,
                "--thumb-cycle": `${cycle}s`,
              } as CSSProperties
            }
          >
            <ThumbLayer asset={cover} showCutouts />
          </span>
        </AspectFit>
      </span>
    </span>
  )
}
