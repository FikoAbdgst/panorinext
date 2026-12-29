"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

const NOOP_SUBSCRIBE = () => () => {};
const SERVER_ORIGIN = "";

/**
 * Origin publik aplikasi dari `NEXT_PUBLIC_APP_URL` (mis.
 * `https://panoricam.vercel.app`). Dipakai untuk link undangan tamu, QR, dan
 * link hasil supaya tidak ikut menjadi `localhost` saat host menguji lokal.
 */
function configuredPublicOrigin(): string {
  const raw = (process.env.NEXT_PUBLIC_APP_URL ?? "").trim();
  if (!raw) return "";
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    return url.origin;
  } catch {
    return "";
  }
}

const PUBLIC_ORIGIN = configuredPublicOrigin();

/** Origin publik untuk link live; fallback ke origin browser saat deploy. */
export function useLiveOrigin(): string {
  return useSyncExternalStore(
    NOOP_SUBSCRIBE,
    () => PUBLIC_ORIGIN || window.location.origin,
    () => PUBLIC_ORIGIN || SERVER_ORIGIN,
  );
}

type QrState = { text: string; dataUrl: string | null };

/** Generate data URL QR Code untuk sebuah teks/URL di browser. */
export function useLiveQr(text: string | null): string | null {
  const [state, setState] = useState<QrState>({ text: "", dataUrl: null });

  useEffect(() => {
    if (!text) return;
    let active = true;
    import("qrcode")
      .then((mod) =>
        mod.default.toDataURL(text, {
          width: 320,
          margin: 1,
          color: { dark: "#2A0A0A", light: "#FFFBF3" },
        }),
      )
      .then((url) => {
        if (active) setState({ text, dataUrl: url });
      })
      .catch(() => {
        if (active) setState({ text, dataUrl: null });
      });
    return () => {
      active = false;
    };
  }, [text]);

  if (!text || state.text !== text) return null;
  return state.dataUrl;
}
