"use client";

import { useRef, useState } from "react";

import { createClient } from "@/lib/supabase/client";

type UploadTarget = { path: string; token: string } | { error: string };

const MAX_BYTES = 5 * 1024 * 1024;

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
}: {
  name: string;
  label: string;
  hint?: string;
  bucket: string;
  initialPath?: string | null;
  initialUrl?: string | null;
  requestUpload: () => Promise<UploadTarget>;
}) {
  const [path, setPath] = useState(initialPath ?? "");
  const [previewUrl, setPreviewUrl] = useState<string | null>(initialUrl);
  const [error, setError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const objectUrlRef = useRef<string | null>(null);

  const releasePreview = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  };

  const handleFile = async (file: File | null) => {
    if (!file) return;
    setError(null);

    if (!file.type.startsWith("image/")) {
      setError("File harus berupa gambar.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("Ukuran gambar maksimal 5 MB.");
      return;
    }

    setIsUploading(true);
    try {
      const target = await requestUpload();
      if ("error" in target) {
        setError(target.error);
        return;
      }

      const supabase = createClient();
      const { error: uploadError } = await supabase.storage
        .from(bucket)
        .uploadToSignedUrl(target.path, target.token, file, {
          contentType: file.type,
        });

      if (uploadError) {
        setError(`Gagal mengunggah gambar: ${uploadError.message}`);
        return;
      }

      releasePreview();
      const objectUrl = URL.createObjectURL(file);
      objectUrlRef.current = objectUrl;
      setPreviewUrl(objectUrl);
      setPath(target.path);
    } catch {
      setError("Gagal mengunggah gambar. Coba lagi.");
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="flex flex-col gap-1 text-sm">
      <span className="font-medium text-neutral-700">{label}</span>
      <input type="hidden" name={name} value={path} />
      <div className="flex items-start gap-3">
        <span className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dashed border-neutral-300 bg-neutral-50">
          {previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt="Pratinjau gambar"
              className="h-full w-full object-cover"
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
            disabled={isUploading}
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
              }}
              className="self-start text-[11px] font-semibold text-red-700 hover:underline"
            >
              Hapus gambar
            </button>
          ) : null}

          {isUploading ? (
            <span className="text-[11px] text-neutral-500">Mengunggah…</span>
          ) : null}
          {error ? (
            <span className="text-[11px] text-red-700">{error}</span>
          ) : null}
          {hint ? (
            <span className="text-[11px] text-neutral-500">{hint}</span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
