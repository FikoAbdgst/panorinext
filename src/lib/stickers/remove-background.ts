import { eraseColorRegion } from "@/lib/frames/edit-image"

/**
 * Menghapus latar polos (putih atau satu warna rata) yang menempel di tepi
 * gambar sticker dengan flood fill dari keempat sudut. Objek di tengah yang
 * warnanya mirip latar tetap aman karena pewarnaan hanya menjalar dari tepi.
 */
export function removeStickerBackground(image: ImageData): ImageData {
  const result = new ImageData(
    new Uint8ClampedArray(image.data),
    image.width,
    image.height,
  )
  const corners: Array<[number, number]> = [
    [0, 0],
    [image.width - 1, 0],
    [0, image.height - 1],
    [image.width - 1, image.height - 1],
  ]

  let removedArea = 0;
  for (const [x, y] of corners) {
    removedArea += eraseColorRegion(result, x, y, {
      autoTolerance: true,
      contiguous: true,
      cleanup: 2,
      expand: 1,
      feather: 1,
    }).area;
  }
  if (removedArea === 0) {
    throw new Error("Tidak ditemukan background terhubung di tepi gambar.");
  }

  return result
}
