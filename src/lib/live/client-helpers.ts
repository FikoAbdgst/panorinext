import type { Room } from "livekit-client";

import { STORAGE_BUCKETS } from "@/lib/constants";
import { loadImageFromBlob } from "@/lib/frames/image";
import { createClient } from "@/lib/supabase/client";

import type {
  LiveControlMessage,
  LiveFrame,
  LiveResultInfo,
} from "./types";

export const COUNTDOWN_MS = 3000;
export const ROUND_TIMEOUT_MS = COUNTDOWN_MS + 25000;
export const MAX_GUEST_PHOTO_BYTES = 15 * 1024 * 1024;
export const HOST_TOKEN_PREFIX = "panoricam:live:host:";
export const GUEST_TOKEN_PREFIX = "panoricam:live:guest:";

export const CAMERA_OPTIONS = {
  resolution: { width: 1280, height: 720, frameRate: 24 },
} as const;

export type StoredPhoto = {
  image: HTMLImageElement;
  objectUrl: string;
  /** Blob sumber foto; dipakai host untuk mengirim ulang pratinjau slot ke tamu. */
  blob: Blob;
};

/**
 * Ambil host token dari hash URL (`#host=...`) lalu simpan ke localStorage
 * dan bersihkan hash. Kalau tidak ada di URL, coba ambil dari localStorage.
 */
export function resolveHostTokenFromUrl(code: string): string | null {
  if (typeof window === "undefined") return null;
  const storageKey = `${HOST_TOKEN_PREFIX}${code}`;
  try {
    const hash = window.location.hash;
    if (hash.startsWith("#host=")) {
      const parsed = decodeURIComponent(hash.slice("#host=".length));
      if (parsed) {
        try {
          window.localStorage.setItem(storageKey, parsed);
          window.history.replaceState(
            null,
            "",
            `${window.location.pathname}${window.location.search}`,
          );
        } catch {
          // localStorage bisa diblokir; biarkan hash tetap ada agar host
          // masih bisa memakai token setelah reload.
        }
        return parsed;
      }
    }
    return window.localStorage.getItem(storageKey);
  } catch {
    return null;
  }
}

/** Ambil token tamu tersimpan (identitas perangkat tamu pertama). */
export function loadStoredGuestToken(code: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(`${GUEST_TOKEN_PREFIX}${code}`);
  } catch {
    return null;
  }
}

/** Simpan token tamu setelah kursi tamu berhasil diklaim. */
export function storeGuestToken(code: string, token: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${GUEST_TOKEN_PREFIX}${code}`, token);
  } catch {
    // localStorage bisa diblokir; reconnect di tab yang sama tetap jalan.
  }
}

export function clearStoredGuestToken(code: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(`${GUEST_TOKEN_PREFIX}${code}`);
  } catch {
    // abaikan
  }
}

export async function loadStoredPhoto(blob: Blob): Promise<StoredPhoto> {
  const { image, objectUrl } = await loadImageFromBlob(blob);
  return { image, objectUrl, blob };
}

/** Gabungkan potongan byte stream LiveKit menjadi satu Uint8Array. */
export function combinePhotoChunks(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  if (total <= 0) {
    throw new Error("Foto kosong");
  }
  if (total > MAX_GUEST_PHOTO_BYTES) {
    throw new Error("Foto terlalu besar");
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

export function uint8ToBlob(bytes: Uint8Array, type: string): Blob {
  return new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
    type,
  });
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Gagal membaca gambar."));
      }
    };
    reader.onerror = () => reject(new Error("Gagal membaca gambar."));
    reader.readAsDataURL(blob);
  });
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const response = await fetch(dataUrl);
  if (!response.ok) {
    throw new Error("Gagal memproses gambar hasil edit.");
  }
  return response.blob();
}

export async function publishControlMessage(
  room: Room | null,
  topic: string,
  message: LiveControlMessage,
): Promise<boolean> {
  if (!room) return false;
  try {
    const payload = new TextEncoder().encode(JSON.stringify(message));
    await room.localParticipant.publishData(payload, {
      reliable: true,
      topic,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Siapkan hasil live di server (token + signed upload URL), lalu unggah PNG
 * langsung dari browser host ke Supabase Storage.
 */
export async function saveLiveResult(input: {
  code: string;
  hostToken: string;
  frame: LiveFrame;
  width: number;
  height: number;
  blob: Blob;
}): Promise<LiveResultInfo> {
  const response = await fetch(
    `/api/live/rooms/${encodeURIComponent(input.code)}/result`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        hostToken: input.hostToken,
        frameId: input.frame.id,
        width: input.width,
        height: input.height,
      }),
    },
  );
  const data = (await response.json().catch(() => null)) as {
    success?: boolean;
    message?: string;
    alreadyCompleted?: boolean;
    result?: LiveResultInfo;
    upload?: { path: string; token: string };
  } | null;

  if (!response.ok || !data?.success || !data.result) {
    throw new Error(data?.message ?? "Gagal menyiapkan hasil live.");
  }

  // Hasil sudah tersimpan sebelumnya (mis. respons sebelumnya hilang).
  if (data.alreadyCompleted || !data.upload) {
    return data.result;
  }

  const supabase = createClient();
  const { error: uploadError } = await supabase.storage
    .from(STORAGE_BUCKETS.liveResults)
    .uploadToSignedUrl(data.upload.path, data.upload.token, input.blob, {
      contentType: "image/png",
    });
  if (uploadError) {
    throw new Error(`Gagal mengunggah photostrip: ${uploadError.message}`);
  }

  // Kunci room setelah file benar-benar tersimpan di storage. Kode room
  // hanya boleh dipakai untuk satu sesi photostrip.
  const completeResponse = await fetch(
    `/api/live/rooms/${encodeURIComponent(input.code)}/complete`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        hostToken: input.hostToken,
        resultToken: data.result.token,
      }),
    },
  );
  const completeData = (await completeResponse.json().catch(() => null)) as {
    success?: boolean;
    message?: string;
    result?: LiveResultInfo;
  } | null;

  if (
    !completeResponse.ok ||
    !completeData?.success ||
    !completeData.result
  ) {
    throw new Error(
      completeData?.message ?? "Gagal menyelesaikan sesi live. Coba lagi.",
    );
  }

  return completeData.result;
}
