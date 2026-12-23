"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

import { FrameImageEditor } from "@/components/admin/frames/FrameImageEditor";
import {
  imageBlobHasTransparency,
  removeImageBackgroundWithAi,
  removeImageDataBackgroundWithAi,
} from "@/lib/images/remove-background-ai";
import { createClient } from "@/lib/supabase/client";

type UploadTarget = { path: string; token: string } | { error: string };

const MAX_BYTES = 5 * 1024 * 1024;

/** Papan catur agar hasil PNG transparan terlihat jelas di pratinjau. */
const TRANSPARENCY_STYLE: CSSProperties = {
  backgroundColor: "#ffffff",
  backgroundImage:
    "linear-gradient(45deg, #e5e5e5 25%, transparent 25%), linear-gradient(-45deg, #e5e5e5 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e5e5e5 75%), linear-gradient(-45deg, transparent 75%, #e5e5e5 75%)",
  backgroundSize: "10px 10px",
  backgroundPosition: "0 0, 0 5px, 5px -5px, -5px 0",
};

/**
 * Unggah gambar lewat signed upload URL (server action) lalu simpan path-nya
 * pada hidden input, sehingga tetap bisa dipakai di dalam form server action.
 */
export function ImageUploadField({
  name,
  label,
  hint,
  bucket,
  initialPath = null,
  initialUrl = null,
  requestUpload,
  removeBackground = false,
  onFileChange,
}: {
  name: string;
  label: string;
  hint?: string;
  bucket: string;
  initialPath?: string | null;
  initialUrl?: string | null;
  requestUpload: () => Promise<UploadTarget>;
  /** Buka editor transparansi gambar (khusus sticker). */
  removeBackground?: boolean;
  /** Beri tahu parent file yang dipilih/dihapus untuk konteks isi otomatis AI. */
  onFileChange?: (file: File | null) => void;
}) {
  const [path, setPath] = useState(initialPath ?? "");
  const [previewUrl, setPreviewUrl] = useState<string | null>(initialUrl);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isAiProcessing, setIsAiProcessing] = useState(false);
  const [isAiSlow, setIsAiSlow] = useState(false);
  const [aiProgress, setAiProgress] = useState<{ percent: number; message: string } | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editorImageUrl, setEditorImageUrl] = useState<string | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const editorObjectUrlRef = useRef<string | null>(null);

  const releasePreview = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  };

  const releaseEditorImage = () => {
    if (editorObjectUrlRef.current) {
      URL.revokeObjectURL(editorObjectUrlRef.current);
      editorObjectUrlRef.current = null;
    }
    setEditorImageUrl(null);
  };

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      if (editorObjectUrlRef.current) {
        URL.revokeObjectURL(editorObjectUrlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isAiProcessing) return;
    const timer = window.setTimeout(() => setIsAiSlow(true), 6000);
    return () => window.clearTimeout(timer);
  }, [isAiProcessing]);

  const uploadImage = async (upload: Blob, contentType: string) => {
    setIsUploading(true);
    try {
      const target = await requestUpload();
      if ("error" in target) {
        throw new Error(target.error);
      }

      const supabase = createClient();
      const { error: uploadError } = await supabase.storage
        .from(bucket)
        .uploadToSignedUrl(target.path, target.token, upload, {
          contentType,
        });

      if (uploadError) {
        throw new Error(`Gagal mengunggah gambar: ${uploadError.message}`);
      }

      releasePreview();
      const objectUrl = URL.createObjectURL(upload);
      objectUrlRef.current = objectUrl;
      setPreviewUrl(objectUrl);
      setPath(target.path);
      setError(null);
      setInfo(removeBackground ? "Gambar sticker berhasil diunggah." : "Gambar berhasil diunggah.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleFile = async (file: File | null) => {
    if (!file) return;
    setError(null);
    setInfo(null);

    if (!file.type.startsWith("image/")) {
      setError("File harus berupa gambar.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("Ukuran gambar maksimal 5 MB.");
      return;
    }

    onFileChange?.(file);

    if (removeBackground) {
      let aiBlob: Blob | null = null;
      if (await imageBlobHasTransparency(file)) {
        setInfo("PNG sudah transparan. Rapikan bila perlu, lalu simpan.");
      } else {
        setIsAiSlow(false);
        setIsAiProcessing(true);
        setAiProgress({ percent: 0, message: "Menyiapkan model AI…" });
        try {
          aiBlob = await removeImageBackgroundWithAi(file, (percent, message) => {
            setAiProgress({ percent, message });
          });
          setInfo("Latar belakang dihapus otomatis oleh AI. Rapikan bila perlu, lalu simpan.");
        } catch (aiError) {
          setError(
            `Hapus latar AI gagal: ${
              aiError instanceof Error ? aiError.message : "kesalahan tidak dikenal"
            }. Gambar asli dibuka agar bisa dirapikan manual.`,
          );
        } finally {
          setIsAiProcessing(false);
          setAiProgress(null);
        }
      }

      releaseEditorImage();
      const objectUrl = URL.createObjectURL(aiBlob ?? file);
      editorObjectUrlRef.current = objectUrl;
      setEditorImageUrl(objectUrl);
      setIsEditorOpen(true);
      return;
    }

    try {
      await uploadImage(file, file.type || "image/png");
    } catch (uploadError) {
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : "Gagal mengunggah gambar.",
      );
    }
  };

  const closeEditor = () => {
    if (isUploading || isAiProcessing) return;
    setIsEditorOpen(false);
    releaseEditorImage();
  };

  const applyEditedImage = async ({ blob }: { blob: Blob }) => {
    try {
      await uploadImage(blob, "image/png");
    } catch (uploadError) {
      const message =
        uploadError instanceof Error
          ? uploadError.message
          : "Gagal mengunggah gambar.";
      setError(message);
      throw new Error(message);
    }
  };

  return (
    <div className="flex flex-col gap-1 text-sm">
      <span className="font-medium text-neutral-700">{label}</span>
      <input type="hidden" name={name} value={path} />
      <div className="flex items-start gap-3">
        <span
          className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dashed border-neutral-300 bg-neutral-50"
          style={removeBackground ? TRANSPARENCY_STYLE : undefined}
        >
          {previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt="Pratinjau gambar"
              className="h-full w-full object-contain"
            />
          ) : (
            <span className="px-2 text-center text-[10px] leading-tight text-neutral-400">
              Belum ada gambar
            </span>
          )}
        </span>

        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={isUploading || isAiProcessing}
            onChange={(event) => {
              const file = event.target.files?.[0] ?? null;
              event.target.value = "";
              void handleFile(file);
            }}
            className="block w-full text-xs text-neutral-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#BF3131] file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-white hover:file:bg-[#a52929]"
          />

          {previewUrl ? (
            <button
              type="button"
              onClick={() => {
                releasePreview();
                setPreviewUrl(null);
                setPath("");
                setError(null);
                setInfo(null);
                onFileChange?.(null);
              }}
              className="self-start text-[11px] font-semibold text-red-700 hover:underline"
            >
              Hapus gambar
            </button>
          ) : null}

          {isAiProcessing && aiProgress ? (
            <span className="text-[11px] font-medium text-[#BF3131]">
              {aiProgress.message} {aiProgress.percent}%
            </span>
          ) : null}
          {isAiProcessing && isAiSlow ? (
            <span
              role="alert"
              className="rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] leading-relaxed text-amber-900"
            >
              Masih memproses di perangkat. Proses pertama bisa lebih lama
              karena memuat model AI — bukan masalah jaringan.
            </span>
          ) : null}
          {isUploading ? (
            <span className="text-[11px] text-neutral-500">
              Mengunggah…
            </span>
          ) : null}
          {info ? (
            <span className="text-[11px] text-neutral-500">{info}</span>
          ) : null}
          {error ? (
            <span className="text-[11px] text-red-700">{error}</span>
          ) : null}
          {hint ? (
            <span className="text-[11px] text-neutral-500">{hint}</span>
          ) : null}
        </div>
      </div>
      {removeBackground ? (
        <FrameImageEditor
          open={isEditorOpen}
          imageUrl={editorImageUrl}
          autoRemoveBackground={removeImageDataBackgroundWithAi}
          applyLabel="Simpan sticker"
          onClose={closeEditor}
          onApply={applyEditedImage}
        />
      ) : null}
    </div>
  );
}
