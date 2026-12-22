"use client";

const MAX_SIDE = 768;

/**
 * Kecilkan gambar unggahan admin menjadi data URL JPEG agar aman dikirim ke
 * route AI (bukan file asli berukuran besar). Transparansi diratakan ke warna
 * netral supaya bentuk sticker tetap terbaca model.
 */
export async function blobToAiImageDataUrl(
  blob: Blob,
): Promise<string | null> {
  if (!blob.type.startsWith("image/") || blob.size > 12 * 1024 * 1024) {
    return null;
  }

  try {
    const bitmap = await createImageBitmap(blob);
    const width = Math.max(1, bitmap.width);
    const height = Math.max(1, bitmap.height);
    const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return null;
    }
    ctx.fillStyle = "#f4f1ea";
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
    bitmap.close();
    return canvas.toDataURL("image/jpeg", 0.82);
  } catch {
    if (
      blob.size <= 1_200_000 &&
      ["image/png", "image/jpeg", "image/webp"].includes(blob.type)
    ) {
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () =>
          resolve(typeof reader.result === "string" ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
    }
    return null;
  }
}
