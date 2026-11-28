/**
 * Menghitung area sumber (crop) untuk menampilkan gambar dengan mode "cover"
 * ke dalam kotak tujuan berukuran dstW x dstH. Rasio gambar tetap terjaga,
 * kelebihan dipotong dari tengah.
 */
export function getCoverSourceRect(
  imgW: number,
  imgH: number,
  dstW: number,
  dstH: number,
  /** Geser fokus foto, -1 (kiri/atas) sampai 1 (kanan/bawah). 0 = tengah. */
  panX = 0,
  panY = 0,
): { sx: number; sy: number; sw: number; sh: number } {
  if (imgW <= 0 || imgH <= 0 || dstW <= 0 || dstH <= 0) {
    return { sx: 0, sy: 0, sw: imgW, sh: imgH }
  }

  const imgAspect = imgW / imgH
  const dstAspect = dstW / dstH

  if (imgAspect > dstAspect) {
    const sw = imgH * dstAspect
    const overflow = imgW - sw
    const shift = Math.min(1, Math.max(-1, panX)) * (overflow / 2)
    return { sx: overflow / 2 + shift, sy: 0, sw, sh: imgH }
  }

  const sh = imgW / dstAspect
  const overflow = imgH - sh
  const shift = Math.min(1, Math.max(-1, panY)) * (overflow / 2)
  return { sx: 0, sy: overflow / 2 + shift, sw: imgW, sh }
}

/** `object-position` CSS yang setara dengan pan foto pada mode cover. */
export function getCoverObjectPosition(panX = 0, panY = 0): string {
  const x = Math.round((50 + Math.min(1, Math.max(-1, panX)) * 50) * 100) / 100
  const y = Math.round((50 + Math.min(1, Math.max(-1, panY)) * 50) * 100) / 100
  return `${x}% ${y}%`
}
