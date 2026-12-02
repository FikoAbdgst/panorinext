"use client"

/* eslint-disable @next/next/no-img-element */

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react"

import { AspectFit } from "@/components/public/flipbook/aspect-fit"
import { FlipbookCutouts } from "@/components/public/flipbook/flipbook-cutouts"
import { FrameAssetImage } from "@/components/public/flipbook/frame-asset-image"
import {
  FLIPBOOK_FRAME_HEIGHT,
  FLIPBOOK_FRAME_WIDTH,
} from "@/lib/flipbook/constants"
import type { FlipbookAsset, FlipbookFrame } from "@/lib/flipbook/types"
import { getSlotTransform } from "@/lib/frames/rotation"

const FRAME_SAMPLE_PHOTO = "/images/m1.jpeg"

/** Satu lembar contoh: foto sampel di slot frame, overlay PNG di atasnya. */
function ThumbLayer({
  asset,
  showCutouts = false,
}: {
  asset: FlipbookAsset
  showCutouts?: boolean
}) {
  const width = asset.width > 0 ? asset.width : FLIPBOOK_FRAME_WIDTH
  const height = asset.height > 0 ? asset.height : FLIPBOOK_FRAME_HEIGHT

  return (
    <>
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
      <FrameAssetImage
        key={asset.imageUrl}
        asset={asset}
        sizes="(min-width: 640px) 220px, 44vw"
        quality={60}
        eager
        className="z-10 object-cover"
      />
      {showCutouts ? (
        <FlipbookCutouts
          asset={asset}
          photo={FRAME_SAMPLE_PHOTO}
          className="z-20"
        />
      ) : null}
    </>
  )
}

/**
 * Thumbnail overlay cover frame flipbook dengan contoh foto di belakangnya.
 *
 * Saat kursor masuk, seluruh halaman frame ikut dipasang lalu dibalik satu per
 * satu seperti flipbook mini, jadi pengguna bisa melihat isi semua halaman
 * tanpa membuka frame itu. Halaman-halaman itu sudah dipasang dan di-decode
 * lebih dulu (saat thumbnail mendekati layar dan perangkat mendukung hover)
 * dengan `loading="eager"`, jadi animasinya tidak lagi menunggu gambar selesai
 * dimuat dan lembarnya tidak pernah tampil kosong.
 */
export function FramePickerThumb({ frame }: { frame: FlipbookFrame }) {
  const [isHovered, setIsHovered] = useState(false)
  /* Sekali halaman tambahan dipasang, tumpukan itu tidak pernah dilepas lagi.
   * Melepas-masang elemen gambar setiap kali kursor keluar-masuk adalah sumber
   * lembar kosong sesaat: elemen baru harus meminta ulang dan men-decode
   * gambarnya sebelum bisa dilukis. */
  const [isMounted, setIsMounted] = useState(false)
  const rootRef = useRef<HTMLSpanElement | null>(null)

  const cover = frame.cover ?? frame.pages[0] ?? null
  const pageCount = frame.pages.length

  useEffect(() => {
    if (isMounted) {
      return
    }
    const element = rootRef.current
    if (!element) {
      return
    }
    /* Animasi hover hanya ada di perangkat berpointer; di layar sentuh tidak
     * perlu memuat halaman tambahan. */
    if (
      typeof window.matchMedia === "function" &&
      !window.matchMedia("(hover: hover)").matches
    ) {
      return
    }
    let timer: number | null = null
    const prime = () => {
      timer = window.setTimeout(() => setIsMounted(true), 120)
    }
    if (typeof IntersectionObserver === "undefined") {
      prime()
      return () => {
        if (timer !== null) {
          window.clearTimeout(timer)
        }
      }
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect()
          prime()
        }
      },
      { rootMargin: "240px" },
    )
    observer.observe(element)
    return () => {
      observer.disconnect()
      if (timer !== null) {
        window.clearTimeout(timer)
      }
    }
  }, [isMounted])

  if (!cover) {
    return (
      <span className="flex h-full w-full items-center justify-center text-[9px] font-bold uppercase tracking-[0.12em] text-[#BF3131]/55">
        Belum ada aset
      </span>
    )
  }

  const width = cover.width > 0 ? cover.width : FLIPBOOK_FRAME_WIDTH
  const height = cover.height > 0 ? cover.height : FLIPBOOK_FRAME_HEIGHT

  const extraLayers = frame.pages.filter(
    (asset): asset is FlipbookAsset => Boolean(asset),
  )
  /* Siklus dihitung dari jumlah halaman asli supaya jeda antar lembar tidak
   * berubah saat lembar tambahan baru dipasang. */
  const cycle = Math.max(2.4, (pageCount + 1) * 0.22 + 0.8)
  const total = extraLayers.length + 1

  return (
    <span
      ref={rootRef}
      className={`relative flex h-full w-full items-center justify-center ${
        isHovered ? "thumb-live" : ""
      }`}
      onPointerEnter={() => {
        setIsMounted(true)
        setIsHovered(true)
      }}
      onPointerLeave={() => setIsHovered(false)}
      onPointerCancel={() => setIsHovered(false)}
    >
      <AspectFit ratio={width / height} boxClassName="bg-[#FFFBF3]">
        {/* Halaman 1..N sudah terpasang tapi disembunyikan. Saat hover, tumpukan
         * ini tinggal ditampilkan; tidak ada gambar yang perlu diunduh atau
         * di-decode lagi di tengah animasi. */}
        <span
          aria-hidden="true"
          className={`absolute inset-0 block ${
            isHovered ? "opacity-100" : "opacity-0"
          }`}
        >
          {isMounted
            ? extraLayers.map((asset, index) => (
                <span
                  key={asset.id}
                  className="thumb-leaf absolute inset-0 block overflow-hidden rounded-[1px]"
                  style={
                    {
                      zIndex: extraLayers.length - index,
                      "--thumb-index": index + 1,
                      "--thumb-cycle": `${cycle}s`,
                    } as CSSProperties
                  }
                >
                  <ThumbLayer asset={asset} />
                </span>
              ))
            : null}
        </span>
        <span
          className="thumb-leaf absolute inset-0 block overflow-hidden rounded-[1px]"
          style={
            {
              zIndex: total,
              "--thumb-index": 0,
              "--thumb-cycle": `${cycle}s`,
            } as CSSProperties
          }
        >
          <ThumbLayer asset={cover} showCutouts />
        </span>
      </AspectFit>
    </span>
  )
}
