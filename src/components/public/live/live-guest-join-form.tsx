"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { LIVE_FOCUS_RING as FOCUS_RING } from "@/lib/live/styles";

const ROOM_CODE_PATTERN = /^[A-HJ-NP-Z2-9]{6}$/;

export function extractLiveRoomCode(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const compact = trimmed.toUpperCase().replace(/\s+/g, "");
  if (ROOM_CODE_PATTERN.test(compact)) return compact;

  try {
    const url = new URL(
      trimmed.includes("://") ? trimmed : `https://${trimmed}`,
    );
    const fromQuery = url.searchParams.get("code")?.trim().toUpperCase();
    if (fromQuery && ROOM_CODE_PATTERN.test(fromQuery)) return fromQuery;

    const segments = url.pathname.split("/").filter(Boolean);
    const liveIndex = segments.findIndex(
      (segment) => segment.toLowerCase() === "live",
    );
    if (liveIndex >= 0) {
      const candidate = segments[liveIndex + 1]?.toUpperCase();
      if (
        candidate &&
        candidate !== "MASUK" &&
        candidate !== "HASIL" &&
        ROOM_CODE_PATTERN.test(candidate)
      ) {
        return candidate;
      }
    }
  } catch {
    // Bukan URL; lanjut coba pola kode di teks bebas.
  }

  const labeled = compact.match(/(?:KODE|CODE)[:=\/-]?([A-HJ-NP-Z2-9]{6})/);
  if (labeled) return labeled[1];
  return null;
}

export function LiveGuestJoinForm({
  initialCode = "",
}: {
  initialCode?: string;
}) {
  const router = useRouter();
  const [value, setValue] = useState(initialCode);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    const code = extractLiveRoomCode(value);
    if (!code) {
      setError(
        "Kode room tidak valid. Masukkan 6 huruf/angka dari host atau tempel link undangannya.",
      );
      return;
    }
    setError(null);
    setLoading(true);
    router.push(`/live/${code}`);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <label htmlFor="liveGuestRoomCode" className="block">
        <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#7A5A50]">
            Kode room atau link undangan
          </span>
          <span className="text-[10px] font-medium text-[#8A665C]">
            Bisa tempel link lengkap
          </span>
        </span>
        <div className="relative mt-2">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg bg-[#FEF3E2] text-[#BF3131]"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M10 13a5 5 0 0 0 7.1 0l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1M14 11a5 5 0 0 0-7.1 0l-2 2A5 5 0 0 0 12 20.1l1.1-1.1" />
            </svg>
          </span>
          <input
            id="liveGuestRoomCode"
            name="room"
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              if (error) setError(null);
            }}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="ABC234 atau tempel link undangan"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "liveGuestRoomCodeError" : undefined}
            className={`min-h-13 w-full rounded-xl border-2 bg-[#FFFBF3] py-3 pl-12 pr-4 text-sm font-bold tracking-[0.05em] text-[#2A0A0A] outline-none transition placeholder:font-normal placeholder:tracking-normal placeholder:text-[#9A7568] focus:border-[#BF3131] focus:ring-4 focus:ring-[#BF3131]/10 ${
              error ? "border-[#BF3131]" : "border-[#BF3131]/18"
            }`}
          />
        </div>
      </label>
      {error ? (
        <p
          id="liveGuestRoomCodeError"
          role="alert"
          className="rounded-lg bg-[#BF3131]/8 px-3 py-2 text-xs leading-relaxed text-[#A02828]"
        >
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={loading}
        className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#BF3131] px-6 py-3 text-sm font-bold text-[#FFFBF3] shadow-[3px_3px_0_#7A1C1C] transition hover:-translate-y-0.5 hover:bg-[#A02828] active:translate-y-0 disabled:pointer-events-none disabled:opacity-55 disabled:shadow-none sm:w-auto ${FOCUS_RING}`}
      >
        {loading ? (
          <>
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#FFFBF3]/35 border-t-[#FFFBF3]" />
            Membuka room…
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
              <path d="M14 5h4a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-4M10 8l4 4-4 4M14 12H4" />
            </svg>
            Masuk sebagai tamu
          </>
        )}
      </button>
    </form>
  );
}
