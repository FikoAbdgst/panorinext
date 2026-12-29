"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/**
 * Overlay loading transparan. Dipakai saat sistem sedang membaca atau
 * menyiapkan data, supaya halaman di belakangnya tetap terlihat.
 */
export function BusyOverlay({
  show,
  label = "Memuat…",
  tone = "light",
}: {
  show: boolean;
  label?: string;
  /** Warna kartu status mengikuti latar terang atau gelap. */
  tone?: "light" | "dark";
}) {
  if (!show) return null;
  const isDark = tone === "dark";
  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-[#2A0A0A]/20 px-6 backdrop-blur-[2px]"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div
        className={`inline-flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-semibold shadow-[0_18px_40px_-22px_rgba(42,10,10,0.55)] ${
          isDark
            ? "border-[#FEF3E2]/25 bg-[#1B0D0B]/80 text-[#FEF3E2]"
            : "border-[#BF3131]/20 bg-[#FFFBF3]/90 text-[#2A0A0A]"
        }`}
      >
        <span
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 animate-spin rounded-full border-2 motion-reduce:animate-none ${
            isDark
              ? "border-[#FEF3E2]/30 border-t-[#FEF3E2]"
              : "border-[#BF3131]/25 border-t-[#BF3131]"
          }`}
        />
        {label}
      </div>
    </div>
  );
}

/**
 * Memberi umpan balik instan saat pengguna mengetuk link internal
 * (mis. "Pakai frame ini"): overlay transparan tampil selama halaman
 * tujuan dibaca, lalu hilang saat rute berganti.
 */
export function RouteLoadingOverlay() {
  const pathname = usePathname();
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  const stop = () => {
    busyRef.current = false;
    setBusy(false);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    const id = window.setTimeout(() => stop(), 0);
    return () => window.clearTimeout(id);
  }, [pathname]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented) return;
      if (event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      const target = event.target as Element | null;
      const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      if (
        anchor.target === "_blank" ||
        anchor.hasAttribute("download") ||
        anchor.dataset.noRouteLoading === "true"
      ) {
        return;
      }
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("mailto:")) return;
      let url: URL;
      try {
        url = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      if (
        url.pathname === window.location.pathname &&
        url.search === window.location.search
      ) {
        return;
      }
      busyRef.current = true;
      setBusy(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      // Jaring pengaman bila navigasi batal atau lambat luar biasa.
      timerRef.current = window.setTimeout(stop, 12000);
    };
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  return <BusyOverlay show={busy} label="Memuat halaman…" />;
}
