"use client";

import { useEffect, useState } from "react";

import { useLiveOrigin, useLiveQr } from "./use-live-qr";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFBF3]";

const BTN_PRIMARY = `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#BF3131] px-4 py-2.5 text-sm font-semibold text-[#FEF3E2] shadow-[2px_2px_0_#7A1C1C] transition hover:-translate-y-0.5 hover:bg-[#A02828] active:translate-y-0 ${FOCUS_RING}`;
const BTN_SECONDARY = `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[#BF3131]/35 bg-[#FFFBF3] px-4 py-2.5 text-sm font-semibold text-[#BF3131] transition hover:border-[#BF3131] hover:bg-[#FEF3E2] ${FOCUS_RING}`;

export function LiveResultActions({
  downloadUrl,
  sharePath,
}: {
  downloadUrl: string;
  sharePath: string;
}) {
  const origin = useLiveOrigin();
  const shareUrl = origin ? `${origin}${sharePath}` : "";
  const [copied, setCopied] = useState(false);
  const qrDataUrl = useLiveQr(shareUrl || null);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const nativeShare = async () => {
    if (!shareUrl) return;
    if (typeof navigator.share !== "function") return;
    try {
      await navigator.share({
        title: "Photostrip Live PanoriCam",
        text: "Lihat hasil photostrip live kita di PanoriCam!",
        url: shareUrl,
      });
    } catch {
      // Pengguna menutup lembar share; abaikan.
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <a href={downloadUrl} className={BTN_PRIMARY}>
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
        <button type="button" onClick={copyLink} className={BTN_SECONDARY}>
          {copied ? "Link tersalin!" : "Salin link"}
        </button>
        <button
          type="button"
          onClick={nativeShare}
          className={`${BTN_SECONDARY} sm:hidden`}
        >
          Bagikan
        </button>
      </div>

      <div className="flex flex-col gap-4 rounded-xl border border-[#BF3131]/15 bg-[#FEF3E2]/70 p-4 sm:flex-row sm:items-center">
        {qrDataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={qrDataUrl}
            alt="QR Code link hasil live"
            className="h-32 w-32 shrink-0 self-center rounded-lg border border-[#BF3131]/15 bg-[#FFFBF3] p-1.5 sm:self-start"
          />
        ) : (
          <div className="h-32 w-32 shrink-0 animate-pulse self-center rounded-lg bg-[#BF3131]/10 sm:self-start" />
        )}
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#7A5A50]">
            Link & QR hasil
          </p>
          <input
            readOnly
            value={shareUrl}
            onFocus={(event) => event.currentTarget.select()}
            aria-label="Link hasil live"
            className="mt-2 min-h-10 w-full rounded-lg border border-[#BF3131]/20 bg-[#FFFBF3] px-3 text-xs text-[#2A0A0A] outline-none focus:border-[#BF3131]"
          />
          <p className="mt-2 text-xs leading-relaxed text-[#7A5A50]">
            Scan QR atau bagikan link ini. Siapa pun yang punya link bisa
            membuka dan mengunduh photostrip selama masa berlaku.
          </p>
        </div>
      </div>
    </div>
  );
}
