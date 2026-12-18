"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Entrance animation untuk elemen `[data-aos]`.
 *
 * Versi AOS bawaan menghitung posisi elemen sekali di awal lalu mengandalkan
 * event scroll. Kalau layout bergeser setelah itu (font, gambar, konten
 * `<Suspense>` yang datang belakangan), posisi tersimpan jadi basi: elemen bisa
 * sudah diberi `aos-animate` saat masih di luar layar, lalu tampil tanpa
 * animasi ketika digulir. Sebaliknya, elemen yang baru di-stream bisa langsung
 * mendapat `aos-animate` sebelum frame pertamanya sempat dilukis, sehingga
 * transisinya terlewat.
 *
 * Di sini posisi dihitung ulang langsung dari `getBoundingClientRect()` setiap
 * frame scroll/resize (dan saat layout berubah). `IntersectionObserver` tidak
 * dipakai karena `lab-develop`/`lab-sweep`/`lab-frame` memakai `clip-path`
 * untuk menyembunyikan elemen; di Chromium irisan elemen yang ter-clip jadi
 * nol sehingga observer tidak pernah menganggapnya masuk layar dan elemen
 * (mis. galeri testimoni) tertinggal tak terlihat selamanya.
 *
 * Kelas `aos-animate` baru ditambahkan setelah dua frame kondisi awal
 * (tersembunyi) sempat dilukis supaya transisinya selalu terlihat.
 */
const DEFAULT_OFFSET = 90;

const pending = new Set<Element>();
let scheduled = false;
let listenersAttached = false;

function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function getOffset(element: Element): number {
  const raw = element.getAttribute("data-aos-offset");
  if (raw === null) return DEFAULT_OFFSET;
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) ? value : DEFAULT_OFFSET;
}

function reveal(element: Element): void {
  if (!element.isConnected) return;

  if (prefersReducedMotion()) {
    element.classList.add("aos-animate");
    return;
  }

  /* Tunggu dua frame: frame pertama melukis kondisi awal yang tersembunyi,
   * frame kedua baru memicu transisi. Tanpa jeda ini, elemen yang baru
   * disisipkan (Suspense / navigasi klien) bisa langsung tampil tanpa animasi. */
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      if (element.isConnected) {
        element.classList.add("aos-animate");
      }
    });
  });
}

function checkPending(): void {
  if (typeof window === "undefined") return;

  const viewportHeight = window.innerHeight || 0;
  if (viewportHeight <= 0) return;

  const ready: Element[] = [];
  for (const element of pending) {
    if (!element.isConnected) {
      pending.delete(element);
      continue;
    }

    const rect = element.getBoundingClientRect();
    const triggerLine = viewportHeight - getOffset(element);
    if (rect.top <= triggerLine) {
      pending.delete(element);
      ready.push(element);
    }
  }

  for (const element of ready) {
    reveal(element);
  }
}

function scheduleCheck(): void {
  if (typeof window === "undefined" || scheduled) return;
  scheduled = true;

  window.requestAnimationFrame(() => {
    scheduled = false;
    checkPending();
  });
}

function attachListeners(): void {
  if (listenersAttached || typeof window === "undefined") return;
  listenersAttached = true;

  window.addEventListener("scroll", scheduleCheck, { passive: true });
  window.addEventListener("resize", scheduleCheck, { passive: true });
  window.addEventListener("orientationchange", scheduleCheck, {
    passive: true,
  });
  window.addEventListener("load", scheduleCheck);

  if (typeof ResizeObserver === "function") {
    const resizeObserver = new ResizeObserver(scheduleCheck);
    if (document.body) {
      resizeObserver.observe(document.body);
    }
  }

  if (document.fonts?.ready) {
    document.fonts.ready.then(scheduleCheck).catch(() => undefined);
  }
}

function observeElement(element: Element): void {
  if (element.classList.contains("aos-animate")) return;
  if (pending.has(element)) return;

  if (prefersReducedMotion()) {
    element.classList.add("aos-init", "aos-animate");
    return;
  }

  if (!element.classList.contains("aos-init")) {
    element.classList.add("aos-init");
  }

  pending.add(element);
}

function observeTree(root: ParentNode): void {
  if (root instanceof Element && root.matches("[data-aos]")) {
    observeElement(root);
  }
  root.querySelectorAll("[data-aos]").forEach(observeElement);
}

function cleanStale(): void {
  for (const element of pending) {
    if (!element.isConnected) {
      pending.delete(element);
    }
  }
}

function runScan(): void {
  if (typeof document === "undefined") return;
  attachListeners();
  cleanStale();
  observeTree(document);
  scheduleCheck();
}

function scheduleScan(delay = 0): void {
  if (typeof window === "undefined") return;

  const run = () => {
    runScan();
  };

  if (delay > 0) {
    window.setTimeout(run, delay);
    return;
  }

  /* Satu frame jeda supaya elemen dari streaming/Suspense sempat terpasang. */
  window.requestAnimationFrame(run);
}

export function ensureAosInit(): void {
  scheduleScan();
}

export function refreshAos(): void {
  scheduleScan();
}

export function resetAos(): void {
  if (typeof document === "undefined") return;

  pending.clear();

  document.querySelectorAll<HTMLElement>("[data-aos]").forEach((element) => {
    element.classList.remove("aos-init", "aos-animate");
  });

  scheduleScan();
}

export function AosProvider() {
  const pathname = usePathname();
  const firstRoute = useRef(true);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    ensureAosInit();

    if (typeof MutationObserver === "undefined") return;

    const observer = new MutationObserver((mutations) => {
      let found = false;
      for (const mutation of mutations) {
        if (mutation.type !== "childList") continue;

        for (const node of mutation.addedNodes) {
          if (!(node instanceof Element)) continue;

          if (
            node.matches("[data-aos]") ||
            node.querySelector("[data-aos]")
          ) {
            observeTree(node);
            found = true;
          }
        }
      }
      if (found) {
        scheduleCheck();
      }
    });

    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      mounted.current = false;
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (firstRoute.current) {
      firstRoute.current = false;
      return;
    }

    if (!mounted.current) return;
    resetAos();
  }, [pathname]);

  return null;
}
