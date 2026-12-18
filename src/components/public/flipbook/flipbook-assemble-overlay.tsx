/* eslint-disable @next/next/no-img-element */

import type { CSSProperties } from "react"

import { FramedPhoto } from "@/components/public/flipbook/framed-photo"
import {
  pageAssetAt,
  type FlipbookFrame,
} from "@/lib/flipbook/types"

/** Jumlah halaman yang ikut ditampilkan di tumpukan pratinjau. */
const PREVIEW_PAGE_COUNT = 4

/**
 * Jeda singkat setelah edit cover: flipbook tipis disusun halaman demi
 * halaman sebelum hasil akhir dibuka di modal putar.
 */
export function FlipbookAssembleOverlay({
  coverImage,
  photos,
  previewPhotos = null,
  frame,
  pageCount,
}: {
  coverImage: string | null
  photos: string[]
  /** Halaman datar (foto + frame sudah menyatu) agar tidak telat tampil. */
  previewPhotos?: string[] | null
  frame: FlipbookFrame | null
  pageCount: number
}) {
  const previewPages = photos.slice(0, PREVIEW_PAGE_COUNT)
  const totalPreview = Math.max(previewPages.length, 1)

  return (
    <div
      className="flipbook-assemble fixed inset-0 z-[86] flex flex-col items-center justify-center gap-7 overflow-y-auto bg-[#2A0A0A]/88 px-6 py-8 backdrop-blur-[3px]"
      role="status"
      aria-live="polite"
    >
      <div className="flipbook-assemble-book" aria-hidden="true">
        <span className="flipbook-assemble-shadow" />

        {previewPages.map((photo, order) => {
          const asset = pageAssetAt(frame?.pages ?? [], order)
          const flatPreview = previewPhotos?.[order] ?? null
          const depth = totalPreview - order
          return (
            <div
              key={`assemble-page-${order}`}
              className="flipbook-assemble-page"
              style={
                {
                  "--from-x": `${-30 - depth * 11}%`,
                  "--from-y": `${24 + depth * 9}%`,
                  "--from-r": `${depth * 5}deg`,
                  "--to-x": `${order * 4}px`,
                  "--to-y": `${order * -3}px`,
                  "--to-r": `${order * -1.4}deg`,
                  zIndex: 10 - order,
                  animationDelay: `${order * 95}ms`,
                } as CSSProperties
              }
            >
              {flatPreview ? (
                <img
                  key={flatPreview}
                  src={flatPreview}
                  alt=""
                  draggable={false}
                  className="h-full w-full object-cover"
                />
              ) : asset ? (
                <FramedPhoto photo={photo} asset={asset} />
              ) : (
                <img key={photo} src={photo} alt="" draggable={false} />
              )}
            </div>
          )
        })}

        <div
          className="flipbook-assemble-cover"
          style={{
            zIndex: 20,
            animationDelay: `${previewPages.length * 95 + 120}ms`,
          }}
        >
          {coverImage ? (
            <img key={coverImage} src={coverImage} alt="" draggable={false} />
          ) : (
            <span className="flex h-full w-full flex-col items-center justify-center gap-1 bg-[#BF3131] text-[#FEF3E2]">
              <span className="text-[8px] font-extrabold tracking-[0.28em]">
                PANORICAM
              </span>
              <span className="text-lg font-extrabold tracking-[-0.03em]">
                FLIPBOOK
              </span>
            </span>
          )}
          <span className="flipbook-assemble-ring" />
        </div>

        <span className="flipbook-assemble-spine" />
      </div>

      <div className="max-w-sm text-center">
        <p className="flipbook-assemble-title">Menyusun flipbook…</p>
        <p className="mt-2 text-sm leading-relaxed text-[#FEF3E2]/75">
          {pageCount} halaman{frame ? ` · ${frame.name}` : ""} sedang dirapikan.
        </p>
        <div className="flipbook-assemble-progress" aria-hidden="true">
          <span />
        </div>
        <div className="flipbook-assemble-dots" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#FEF3E2]/55">
          Sebentar lagi siap diputar
        </p>
      </div>
    </div>
  )
}
