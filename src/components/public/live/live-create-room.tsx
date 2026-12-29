"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFBF3]";

export function LiveCreateRoom({
  disabled,
  disabledReason,
}: {
  disabled: boolean;
  disabledReason?: string | null;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const createRoom = async () => {
    if (loading || disabled) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/live/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = (await response.json().catch(() => null)) as {
        success?: boolean;
        code?: string;
        hostToken?: string;
        message?: string;
      } | null;
      if (!response.ok || !data?.success || !data.code || !data.hostToken) {
        throw new Error(data?.message ?? "Gagal membuat room live. Coba lagi.");
      }
      router.push(
        `/live/${data.code}#host=${encodeURIComponent(data.hostToken)}`,
      );
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Gagal membuat room live. Coba lagi.",
      );
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col items-start gap-2.5">
      <button
        type="button"
        onClick={() => void createRoom()}
        disabled={disabled || loading}
        className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-[#BF3131] px-6 py-3 text-sm font-bold text-[#FEF3E2] shadow-[3px_3px_0_#7A1C1C] transition hover:-translate-y-0.5 hover:bg-[#A02828] active:translate-y-0 disabled:pointer-events-none disabled:opacity-55 disabled:shadow-none ${FOCUS_RING}`}
      >
        {loading ? (
          <>
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#FEF3E2]/35 border-t-[#FEF3E2]" />
            Menyiapkan room…
          </>
        ) : (
          <>
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.2l1-1.5h6.6l1 1.5h1.2A2.5 2.5 0 0 1 20 8.5v8A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5z" />
              <circle cx="12" cy="12.5" r="3.2" />
            </svg>
            Buat room live
          </>
        )}
      </button>
      {disabled && disabledReason ? (
        <p className="max-w-md text-xs leading-relaxed text-[#8A5A00]">
          {disabledReason}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="max-w-md text-xs leading-relaxed text-[#BF3131]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
