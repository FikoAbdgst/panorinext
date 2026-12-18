import type { FrameSlot } from "@/lib/frames/types"

/** Slot dalam koordinat ternormalisasi terhadap ukuran frame. */
export type NormalizedSlot = {
  x: number
  y: number
  w: number
  h: number
  rotation: number
}

export type PoseTransform = {
  /** Pusat pose, 0–1 terhadap lebar/tinggi strip. */
  x: number
  y: number
  /** Ukuran relatif terhadap lebar strip. */
  size: number
  /** Rotasi derajat, searah jarum jam. */
  rotation: number
}

export type PoseContext = {
  frameWidth: number
  frameHeight: number
  slots: FrameSlot[]
}

function toRad(degree: number): number {
  return (degree * Math.PI) / 180
}

export function normalizeSlot(
  slot: FrameSlot,
  frameWidth: number,
  frameHeight: number,
): NormalizedSlot | null {
  if (frameWidth <= 0 || frameHeight <= 0) return null
  if (slot.w <= 0 || slot.h <= 0) return null
  return {
    x: slot.x / frameWidth,
    y: slot.y / frameHeight,
    w: slot.w / frameWidth,
    h: slot.h / frameHeight,
    rotation: slot.rotation ?? 0,
  }
}

/**
 * Batasi pose agar seluruh bagiannya (termasuk setelah rotasi) tetap berada
 * di dalam area slot. Semua hitungan memakai satuan lebar strip supaya
 * rotasi tidak terdistorsi oleh perbedaan rasio.
 */
export function constrainPoseToSlot(
  pose: PoseTransform,
  aspect: number,
  slot: NormalizedSlot,
  stripAspect: number,
): PoseTransform {
  if (!(aspect > 0) || !(stripAspect > 0)) return pose

  const MIN_SIZE = 0.004
  const MAX_SIZE = 0.6
  const slotW = slot.w
  const slotH = slot.h * stripAspect
  if (slotW <= 0 || slotH <= 0) return pose

  const slotCx = slot.x + slot.w / 2
  const slotCy = (slot.y + slot.h / 2) * stripAspect
  const slotRot = toRad(slot.rotation)
  const poseRot = toRad(pose.rotation)
  const theta = poseRot - slotRot
  const cos = Math.abs(Math.cos(theta))
  const sin = Math.abs(Math.sin(theta))

  /* Setengah lebar/tinggi kotak pembatas pose di ruang lokal slot per unit
   * ukuran pose. */
  const halfXPerSize = 0.5 * cos + 0.5 * aspect * sin
  const halfYPerSize = 0.5 * sin + 0.5 * aspect * cos

  let size = Math.min(MAX_SIZE, Math.max(MIN_SIZE, pose.size))
  const maxByWidth = slotW / 2 / halfXPerSize
  const maxByHeight = slotH / 2 / halfYPerSize
  const maxAllowed = Math.min(maxByWidth, maxByHeight)
  if (size > maxAllowed) {
    size = Math.max(MIN_SIZE, maxAllowed)
  }

  const halfX = halfXPerSize * size
  const halfY = halfYPerSize * size

  /* Pusat pose di ruang lokal slot. */
  const dx = pose.x - slotCx
  const dy = pose.y * stripAspect - slotCy
  const cosInv = Math.cos(-slotRot)
  const sinInv = Math.sin(-slotRot)
  let localX = dx * cosInv - dy * sinInv
  let localY = dx * sinInv + dy * cosInv

  const limitX = Math.max(0, slotW / 2 - halfX)
  const limitY = Math.max(0, slotH / 2 - halfY)
  localX = Math.min(limitX, Math.max(-limitX, localX))
  localY = Math.min(limitY, Math.max(-limitY, localY))

  const cosBack = Math.cos(slotRot)
  const sinBack = Math.sin(slotRot)
  const worldX = slotCx + localX * cosBack - localY * sinBack
  const worldY = slotCy + localX * sinBack + localY * cosBack

  return {
    ...pose,
    size,
    x: worldX,
    y: worldY / stripAspect,
  }
}

/** Posisi awal pose baru: di tengah slot dengan ukuran ~60% area slot. */
export function createPosePlacement(
  slot: NormalizedSlot,
  stripAspect: number,
  aspect: number,
): PoseTransform {
  const slotW = slot.w
  const slotH = slot.h * stripAspect
  const size = Math.min(
    slotW * 0.6,
    (slotH * 0.6) / Math.max(aspect, 0.0001),
    0.6,
  )
  const initial: PoseTransform = {
    x: slot.x + slot.w / 2,
    y: slot.y + slot.h / 2,
    size: Math.max(0.01, size),
    rotation: 0,
  }
  return constrainPoseToSlot(initial, aspect, slot, stripAspect)
}

/**
 * Bentuk clip polygon (persen terhadap kotak pose di layar) yang memotong
 * pose tepat mengikuti batas slot. Dipakai untuk pratinjau di meja cetak.
 */
export function getPoseClipPath(
  pose: PoseTransform,
  aspect: number,
  slot: NormalizedSlot,
  stripAspect: number,
): string | undefined {
  if (!(aspect > 0) || !(stripAspect > 0)) return undefined
  const width = pose.size
  const height = pose.size * aspect
  if (width <= 0 || height <= 0) return undefined

  const poseCx = pose.x
  const poseCy = pose.y * stripAspect
  const poseRot = toRad(pose.rotation)
  const slotCx = slot.x + slot.w / 2
  const slotCy = (slot.y + slot.h / 2) * stripAspect
  const slotW = slot.w
  const slotH = slot.h * stripAspect
  const slotRot = toRad(slot.rotation)

  const corners: Array<[number, number]> = [
    [-slotW / 2, -slotH / 2],
    [slotW / 2, -slotH / 2],
    [slotW / 2, slotH / 2],
    [-slotW / 2, slotH / 2],
  ]

  const cosSlot = Math.cos(slotRot)
  const sinSlot = Math.sin(slotRot)
  const cosPoseInv = Math.cos(-poseRot)
  const sinPoseInv = Math.sin(-poseRot)

  const points = corners.map(([lx, ly]) => {
    const worldX = slotCx + lx * cosSlot - ly * sinSlot
    const worldY = slotCy + lx * sinSlot + ly * cosSlot
    const dx = worldX - poseCx
    const dy = worldY - poseCy
    const localX = dx * cosPoseInv - dy * sinPoseInv
    const localY = dx * sinPoseInv + dy * cosPoseInv
    const percentX = (localX / width + 0.5) * 100
    const percentY = (localY / height + 0.5) * 100
    return `${percentX.toFixed(2)}% ${percentY.toFixed(2)}%`
  })

  return `polygon(${points.join(", ")})`
}
