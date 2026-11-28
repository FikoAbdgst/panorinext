import { eraseColorRegion } from "@/lib/frames/edit-image"

/* Batas dimensi agar pemrosesan tetap cepat di browser admin. */
const MAX_PROCESS_DIMENSION = 1400

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve(image)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error("Gambar tidak bisa dibaca"))
    }
    image.src = url
  })
}

function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob)
        return
      }
      reject(new Error("Gagal membuat PNG transparan"))
    }, "image/png")
  })
}

/**
 * Menghapus latar polos (putih atau satu warna rata) yang menempel di tepi
 * gambar sticker dengan flood fill dari keempat sudut, lalu menyimpan hasilnya
 * sebagai PNG transparan. Objek di tengah yang warnanya mirip latar tetap aman
 * karena pewarnaan hanya menjalar dari tepi (contiguous).
 */
export async function removeStickerBackground(file: File): Promise<Blob> {
  const image = await loadImageElement(file)
  const sourceWidth = image.naturalWidth || image.width
  const sourceHeight = image.naturalHeight || image.height
  if (sourceWidth <= 0 || sourceHeight <= 0) {
    throw new Error("Ukuran gambar tidak valid")
  }

  const scale = Math.min(
    1,
    MAX_PROCESS_DIMENSION / Math.max(sourceWidth, sourceHeight),
  )
  const width = Math.max(1, Math.round(sourceWidth * scale))
  const height = Math.max(1, Math.round(sourceHeight * scale))

  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext("2d", { willReadFrequently: true })
  if (!ctx) {
    throw new Error("Canvas tidak tersedia")
  }

  ctx.drawImage(image, 0, 0, width, height)
  const imageData = ctx.getImageData(0, 0, width, height)

  const corners: Array<[number, number]> = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1],
  ]

  for (const [x, y] of corners) {
    eraseColorRegion(imageData, x, y, {
      autoTolerance: true,
      contiguous: true,
      cleanup: 2,
      expand: 1,
      feather: 1,
    })
  }

  ctx.putImageData(imageData, 0, 0)
  return canvasToPng(canvas)
}
