"use client";

import { useEffect, useRef, useState } from "react";

import type {
  AiFillField,
  AiFillResource,
  AiFillResult,
} from "@/lib/admin/ai-fill";
import { blobToAiImageDataUrl } from "@/lib/admin/ai-fill-client";

type AiFillContext = Record<
  string,
  string | number | boolean | null | undefined | string[]
>;

type StatusState = {
  text: string;
  tone: "ok" | "warn" | "error";
};

function SparkleIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`h-3.5 w-3.5 shrink-0 ${className}`}
    >
      <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" />
      <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z" />
    </svg>
  );
}

/**
 * Tombol "Isi dengan AI" yang dipakai ulang di seluruh form CRUD admin.
 * Memanggil route `/api/admin/ai-fill`; hasilnya langsung diterapkan lewat
 * callback `onFill` sehingga admin tetap bisa mengedit manual.
 */
export function AiFillButton({
  resource,
  fields,
  context,
  image = null,
  imageName = null,
  imagePath = null,
  label = "Isi dengan AI",
  onFill,
  disabled = false,
  className = "",
}: {
  resource: AiFillResource;
  fields: AiFillField[];
  context: AiFillContext | (() => AiFillContext);
  image?: Blob | null;
  imageName?: string | null;
  /** Path gambar lama di storage untuk mode edit (bila tidak ada file baru). */
  imagePath?: string | null;
  label?: string;
  onFill: (
    values: Record<string, string>,
    meta: { source: "ai" | "local"; provider?: string; note?: string },
  ) => void;
  disabled?: boolean;
  className?: string;
}) {
  const [pending, setPending] = useState(false);
  const [status, setStatus] = useState<StatusState | null>(null);
  const variantRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const showStatus = (next: StatusState) => {
    setStatus(next);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setStatus(null), 5000);
  };

  const handleClick = async () => {
    if (pending || disabled) return;
    setPending(true);
    setStatus(null);
    try {
      const rawContext = typeof context === "function" ? context() : context;
      const imageDataUrl = image ? await blobToAiImageDataUrl(image) : null;
      const response = await fetch("/api/admin/ai-fill", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resource,
          fields,
          context: rawContext,
          imageName:
            imageName ?? (image instanceof File ? image.name : null),
          imageDataUrl,
          imagePath: image ? null : imagePath,
          variant: variantRef.current,
        }),
      });

      if (response.status === 401) {
        throw new Error("Sesi admin berakhir. Silakan masuk lagi.");
      }

      const payload = (await response.json().catch(() => null)) as
        | (AiFillResult & { error?: string })
        | null;
      if (!response.ok) {
        throw new Error(payload?.error || "Gagal mengisi otomatis.");
      }
      if (!payload?.fields || Object.keys(payload.fields).length === 0) {
        throw new Error("Tidak ada isian yang dihasilkan.");
      }

      onFill(payload.fields, {
        source: payload.source,
        provider: payload.provider,
        note: payload.note,
      });
      variantRef.current += 1;

      if (payload.source === "ai") {
        showStatus({
          text: `Terisi dengan AI${payload.provider ? ` · ${payload.provider}` : ""}`,
          tone: "ok",
        });
      } else if (payload.note && payload.note.includes("belum bisa")) {
        showStatus({ text: "AI sibuk · memakai mode lokal", tone: "warn" });
      } else if (
        payload.note &&
        (payload.note.includes("tidak mengembalikan") ||
          payload.note.includes("tidak mengisi"))
      ) {
        showStatus({ text: "AI tidak lengkap · mode lokal", tone: "warn" });
      } else {
        showStatus({ text: "Terisi otomatis · mode lokal", tone: "ok" });
      }
    } catch (error) {
      showStatus({
        text: error instanceof Error ? error.message : "Gagal mengisi otomatis.",
        tone: "error",
      });
    } finally {
      setPending(false);
    }
  };

  return (
    <span className={`inline-flex flex-col items-start gap-0.5 ${className}`}>
      <button
        type="button"
        onClick={() => void handleClick()}
        disabled={disabled || pending}
        title="Isi otomatis dengan AI berdasarkan gambar dan isian form"
        className="inline-flex min-h-7 items-center gap-1.5 rounded-full border border-[#BF3131]/35 bg-[#FEF3E2] px-2.5 py-1 text-[11px] font-semibold text-[#BF3131] shadow-[0_2px_0_rgba(191,49,49,0.10)] transition hover:border-[#BF3131] hover:bg-[#FBE5CC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131]/35 focus-visible:ring-offset-1 disabled:cursor-wait disabled:opacity-60"
      >
        <SparkleIcon className={pending ? "animate-pulse" : ""} />
        {pending ? "Mengisi dengan AI…" : label}
      </button>
      {status ? (
        <span
          role="status"
          className={`max-w-[240px] text-[10px] font-medium leading-tight ${
            status.tone === "error"
              ? "text-red-600"
              : status.tone === "warn"
                ? "text-amber-700"
                : "text-neutral-500"
          }`}
        >
          {status.text}
        </span>
      ) : null}
    </span>
  );
}
