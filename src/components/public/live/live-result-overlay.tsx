"use client";

/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";

import { formatLiveDateTime } from "@/lib/live/links";
import type { LiveResultInfo } from "@/lib/live/types";

import { useLiveOrigin, useLiveQr } from "./use-live-qr";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFBF3]";

const BTN_PRIMARY = `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#BF3131] px-4 py-2.5 text-sm font-semibold text-[#FEF3E2] shadow-[2px_2px_0_#7A1C1C] transition hover:-translate-y-0.5 hover:bg-[#A02828] active:translate-y-0 disabled:pointer-events-none disabled:opacity-50 ${FOCUS_RING}`;
const BTN_SECONDARY = `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[#BF3131]/35 bg-[#FFFBF3] px-4 py-2.5 text-sm font-semibold text-[#BF3131] transition hover:border-[#BF3131] hover:bg-[#FEF3E2] disabled:pointer-events-none disabled:opacity-50 ${FOCUS_RING}`;

export function LiveResultOverlay({
  result,
  previewUrl,
  isHost,
  onClose,
  onNewSession,
}: {
  result: LiveResultInfo;
  /** Object URL lokal milik host (instan); tamu memakai endpoint gambar. */
  previewUrl: string | null;
  isHost: boolean;
  onClose: () => void;
  onNewSession?: () => void;
}) {
  const [shareOpen, setShareOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const origin = useLiveOrigin();
  const shareUrl = origin ? `${origin}${result.url}` : "";
  const qrDataUrl = useLiveQr(shareOpen && shareUrl ? shareUrl : null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copyShareUrl = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const imageSrc = previewUrl ?? `${result.imageUrl}?v=${encodeURIComponent(result.token)}`;

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center overflow-y-auto bg-[#2A0A0A]/75 p-0 backdrop-blur-[3px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="liveResultTitle"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="relative my-0 flex min-h-full w-full max-w-5xl flex-col overflow-hidden bg-[#FFFBF3] shadow-[0_30px_80px_-36px_rgba(0,0,0,0.7)] sm:my-4 sm:min-h-0 sm:rounded-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#BF3131]/15 px-4 py-4 sm:px-6">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#BF3131]">
              Live Photobooth
            </p>
            <h2
              id="liveResultTitle"
              className="mt-1 text-xl font-extrabold tracking-[-0.03em] text-[#2A0A0A] sm:text-2xl"
            >
              Photostrip kalian sudah jadi!
            </h2>
          </div>
          <button
            type="button"
            aria-label="Tutup hasil"
            onClick={onClose}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[#7A5A50] transition hover:bg-[#BF3131]/8 hover:text-[#2A0A0A] sm:h-10 sm:w-10 ${FOCUS_RING}`}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <div className="grid gap-5 p-4 sm:p-6 md:grid-cols-[minmax(0,300px)_minmax(0,1fr)] md:gap-8">
          <div className="flex items-start justify-center rounded-2xl border border-[#BF3131]/12 bg-[#FEF3E2] p-4">
            <img
              src={imageSrc}
              alt="Hasil photostrip live"
              className="max-h-[38vh] w-auto max-w-full rounded-md object-contain shadow-[0_18px_40px_-24px_rgba(42,10,10,0.55)] sm:max-h-[56vh] md:max-h-[62vh]"
            />
          </div>

          <div className="flex min-w-0 flex-col">
            <p className="text-sm leading-relaxed text-[#5B3A32]">
              {isHost
                ? "Bagikan hasil ini ke tamu atau simpan photostrip-nya. Link dan QR berlaku 7 hari."
                : "Photostrip sudah tersimpan. Unduh sekarang atau bagikan link/QR ke pasanganmu. Link berlaku 7 hari."}
            </p>
            <p className="mt-2 text-[11px] font-semibold text-[#7A5A50]">
              Berlaku sampai {formatLiveDateTime(result.expiresAt)}
            </p>

            <div className="mt-4 flex flex-col gap-2">
              <a href={result.downloadUrl} className={BTN_PRIMARY}>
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
                  <path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19h14" />
                </svg>
                Unduh Photostrip PNG
              </a>
              <button
                type="button"
                onClick={() => setShareOpen((open) => !open)}
                aria-expanded={shareOpen}
                className={BTN_SECONDARY}
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="18" cy="5" r="2.5" />
                  <circle cx="6" cy="12" r="2.5" />
                  <circle cx="18" cy="19" r="2.5" />
                  <path d="M8.2 10.8l7.6-4.5M8.2 13.2l7.6 4.5" />
                </svg>
                {shareOpen ? "Tutup link / QR" : "Bagikan link / QR"}
              </button>
              <a
                href={result.url}
                target="_blank"
                rel="noreferrer"
                className={BTN_SECONDARY}
              >
                Buka halaman hasil
              </a>
            </div>

            {shareOpen ? (
              <div className="mt-4 rounded-xl border border-[#BF3131]/15 bg-[#FEF3E2]/70 p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#7A5A50]">
                  Link hasil
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    readOnly
                    value={shareUrl}
                    onFocus={(event) => event.currentTarget.select()}
                    aria-label="Link hasil live"
                    className="min-h-11 min-w-0 flex-1 rounded-lg border border-[#BF3131]/20 bg-[#FFFBF3] px-3 text-base text-[#2A0A0A] outline-none focus:border-[#BF3131] sm:min-h-10 sm:text-xs"
                  />
                  <button
                    type="button"
                    onClick={copyShareUrl}
                    className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg bg-[#2A0A0A] px-4 text-xs font-semibold text-[#FEF3E2] transition hover:bg-[#4A1A1A] sm:min-h-10 sm:px-3 ${FOCUS_RING}`}
                  >
                    {copied ? "Tersalin!" : "Salin"}
                  </button>
                </div>
                {qrDataUrl ? (
                  <div className="mt-3 flex items-center gap-3">
                    <img
                      src={qrDataUrl}
                      alt="QR Code link hasil live"
                      className="h-28 w-28 rounded-lg border border-[#BF3131]/15 bg-[#FFFBF3] p-1"
                    />
                    <p className="text-xs leading-relaxed text-[#7A5A50]">
                      Scan QR untuk membuka hasil di HP. Aktif sampai{" "}
                      {formatLiveDateTime(result.expiresAt)}.
                    </p>
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="mt-auto flex flex-wrap items-center gap-2 pt-5">
              {isHost && onNewSession ? (
                <button
                  type="button"
                  onClick={onNewSession}
                  className={BTN_SECONDARY}
                >
                  Buat room baru
                </button>
              ) : null}
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-11 items-center justify-center rounded-lg px-4 py-2.5 text-sm font-semibold text-[#7A5A50] transition hover:bg-[#BF3131]/8 hover:text-[#2A0A0A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131]"
              >
                {isHost ? "Tutup, lihat lagi nanti" : "Tutup"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
