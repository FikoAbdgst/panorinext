"use client"

import { useEffect, useState } from "react"

import { composeFramedPhotos } from "@/lib/flipbook/export"
import type { FlipbookFrame } from "@/lib/flipbook/types"

type PreviewState = {
  photos: string[]
  frameId: number | null
  images: string[]
}

/**
 * Menyiapkan versi datar (foto + overlay frame sudah menyatu) untuk semua
 * halaman flipbook. Dipakai pratinjau dan viewer supaya frame tidak dirender
 * ulang sebagai layer DOM terpisah saat halaman berganti cepat.
 */
export function useFramedPhotos(
  photos: string[],
  frame: FlipbookFrame | null,
  enabled: boolean,
): string[] | null {
  const [preview, setPreview] = useState<PreviewState | null>(null)
  const frameId = frame?.id ?? null

  useEffect(() => {
    if (!enabled) {
      return
    }
    let cancelled = false
    void composeFramedPhotos(photos, frame)
      .then((images) => {
        if (!cancelled) {
          setPreview({ photos, frameId, images })
        }
      })
      .catch(() => {
        /* Bila komposisi gagal, tampilkan foto asli agar alur tetap berjalan. */
        if (!cancelled) {
          setPreview({ photos, frameId, images: photos })
        }
      })
    return () => {
      cancelled = true
    }
  }, [enabled, frame, frameId, photos])

  if (
    !enabled ||
    !preview ||
    preview.photos !== photos ||
    preview.frameId !== frameId
  ) {
    return null
  }
  return preview.images
}
