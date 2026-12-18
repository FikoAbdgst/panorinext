"use client"

import { useEffect, useId, useRef, useState } from "react"

import { cutoutPathData } from "@/lib/flipbook/cutout-mask"
import type { FlipbookAsset } from "@/lib/flipbook/types"

/** Jarak garis arsir di layar dalam piksel CSS, sama untuk thumbnail dan layar besar. */
const HATCH_STEP_PX = 7
/** Tebal garis tepi area bolong di layar, dalam piksel CSS. */
const OUTLINE_PX = 1.4

/**
 * Menampilkan area bolong cover di layar sebagai area tembus pandang: foto di
 * belakangnya masih terlihat samar, ditandai garis miring tipis dan tepi
 * putus-putus supaya jelas bahwa bagian itu akan dilubangi saat dicetak.
 * Ekspor PNG tetap memakai bentuk yang sama dan benar-benar transparan.
 *
 * Untuk pratinjau/hasil, set `showGuides={false}`: hanya foto yang tampil
 * melalui bentuk cutout, tanpa arsir dan tepi putus-putus yang membuat foto
 * terlihat seperti kotak terpotong. Panduan tetap dipakai saat mengedit cover.
 *
 * Pola arsir dihitung dari lebar tampil elemen ini, bukan dari ukuran PNG
 * asli. PNG cover bisa 2880 px, jadi pola berukuran tetap dalam koordinat PNG
 * (seperti sebelumnya) menyusut jadi garis di bawah 1 piksel saat thumbnail
 * hanya 220 px dan tidak terlihat sama sekali. Dengan skala terukur, jarak
 * garis selalu ~7 px di layar mana pun.
 */
export function FlipbookCutouts({
  asset,
  photo = null,
  className = "",
  showGuides = true,
}: {
  asset: FlipbookAsset;
  /**
   * Foto halaman 1 yang digambar khusus di dalam area bolong. Sebagian PNG
   * cover punya lubang yang masih berwarna krem (belum benar-benar transparan
   * di dalam berkasnya), jadi foto itu dilukis di atasnya agar terlihat bersih
   * melalui bentuk cutout. Bila `null`, foto yang sudah ada di belakang cover
   * yang tampil (cover datar hasil edit memang sudah transparan).
   */
  photo?: string | null;
  className?: string;
  /**
   * Tampilkan garis arsir dan tepi putus-putus penanda area bolong. Matikan
   * pada pratinjau/hasil supaya foto terlihat bersih tanpa kotak "terpotong";
   * panduan hanya diperlukan saat mengedit cover.
   */
  showGuides?: boolean;
}) {
  const boxRef = useRef<HTMLDivElement | null>(null)
  const [boxWidth, setBoxWidth] = useState(0)
  /* Id unik per instance: cover yang sama bisa tampil di dua tempat sekaligus
   * (mis. lembar yang sedang dibalik) dengan skala arsir berbeda. */
  const instanceId = useId().replace(/[^a-zA-Z0-9_-]/g, "")

  useEffect(() => {
    const element = boxRef.current
    if (!element) {
      return
    }
    const measure = () => {
      setBoxWidth(element.getBoundingClientRect().width)
    }
    measure()
    if (typeof ResizeObserver === "undefined") {
      return
    }
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  if (asset.cutouts.length === 0 || asset.width <= 0 || asset.height <= 0) {
    return null
  }
  if (!showGuides && !photo) {
    return null
  }

  const hatchId = `flipbook-cutout-hatch-${asset.id}-${instanceId}`
  const clipId = `flipbook-cutout-clip-${asset.id}-${instanceId}`
  /* Piksel layar per piksel PNG. Sebelum pengukuran pertama, pola memakai
   * ukuran proporsional supaya tetap terlihat. */
  const scale = boxWidth > 0 ? boxWidth / asset.width : 0
  const step = scale > 0 ? HATCH_STEP_PX / scale : asset.width / 90
  const strokeWidth = scale > 0 ? OUTLINE_PX / scale : asset.width / 260

  return (
    <div
      ref={boxRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 ${className}`}
    >
      <svg
        viewBox={`0 0 ${asset.width} ${asset.height}`}
        preserveAspectRatio="none"
        className="h-full w-full"
      >
        <defs>
          {showGuides ? (
            <pattern
              id={hatchId}
              width={step}
              height={step}
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              {/* Setengah transparan: foto di belakang tetap terlihat, tapi
               * areanya cukup berbeda dari overlay di sekitarnya. */}
              <rect width={step} height={step} fill="rgba(254, 243, 226, 0.46)" />
              <line
                x1="0"
                y1="0"
                x2="0"
                y2={step}
                stroke="rgba(191, 49, 49, 0.28)"
                strokeWidth={step * 0.32}
              />
            </pattern>
          ) : null}
          <clipPath id={clipId}>
            {asset.cutouts.map((cutout, index) => (
              <path
                key={`${asset.id}-cutout-clip-${index}`}
                d={cutoutPathData(cutout)}
              />
            ))}
          </clipPath>
        </defs>
        {photo ? (
          <image
            href={photo}
            x="0"
            y="0"
            width={asset.width}
            height={asset.height}
            preserveAspectRatio="xMidYMid slice"
            clipPath={`url(#${clipId})`}
          />
        ) : null}
        {showGuides
          ? asset.cutouts.map((cutout, index) => (
              <path
                key={`${asset.id}-cutout-${index}`}
                d={cutoutPathData(cutout)}
                fill={`url(#${hatchId})`}
                stroke="rgba(191, 49, 49, 0.6)"
                strokeWidth={strokeWidth}
                strokeDasharray={`${strokeWidth * 2.5} ${strokeWidth * 1.8}`}
                strokeLinejoin="round"
              />
            ))
          : null}
      </svg>
    </div>
  )
}
