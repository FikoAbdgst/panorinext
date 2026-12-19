import { createOverlayId, type StripOverlay } from "@/lib/booth/decorate"
import {
  createPosePlacement,
  normalizeSlot,
} from "@/lib/booth/slot-pose"
import { loadImage } from "@/lib/frames/image"
import type { FrameSlot } from "@/lib/frames/types"
import type { BoothPoseReference } from "@/lib/pose-references/types"

/**
 * Susun overlay pose untuk satu slot frame. Rasio gambar diambil dari file
 * aslinya supaya batas slot, pratinjau, dan hasil ekspor memakai ukuran yang
 * sama. Bila gambar gagal dimuat (mis. CORS), pose tetap dipasang dengan
 * rasio 1:1 dan akan dikoreksi saat gambar tampil di editor.
 */
export async function createPoseOverlay(
  reference: BoothPoseReference,
  slotIndex: number,
  slots: FrameSlot[],
  frameWidth: number,
  frameHeight: number,
): Promise<StripOverlay> {
  const slot = slots[slotIndex]
  if (!slot) throw new Error("Slot pose tidak ditemukan")

  let aspectRatio = 1
  try {
    const image = await loadImage(reference.imageUrl, true)
    const width = image.naturalWidth || image.width
    const height = image.naturalHeight || image.height
    if (width > 0 && height > 0) aspectRatio = height / width
  } catch {
    /* Pakai rasio 1:1 bila gambar tidak bisa diukur. */
  }

  const normalized = normalizeSlot(slot, frameWidth, frameHeight)
  if (!normalized) throw new Error("Ukuran slot pose tidak valid")

  const placement = createPosePlacement(
    normalized,
    frameHeight / frameWidth,
    aspectRatio,
  )

  return {
    id: createOverlayId(),
    type: "pose",
    x: placement.x,
    y: placement.y,
    size: placement.size,
    rotation: placement.rotation,
    poseId: reference.id,
    slotIndex,
    imageUrl: reference.imageUrl,
    label: reference.title,
    aspectRatio,
  }
}
