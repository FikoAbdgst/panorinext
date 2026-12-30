"use client";

import { usePathname, useRouter } from "next/navigation";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFBF3]";

/** Tombol keluar di header hanya muncul saat berada di dalam room live. */
export function LiveHeaderNav() {
  const pathname = usePathname();
  const router = useRouter();
  const isRoom = /^\/live\/[A-Za-z0-9]{6}$/.test(pathname ?? "");

  if (!isRoom) return null;

  return (
    <nav aria-label="Navigasi live" className="flex items-center">
      <button
        type="button"
        onClick={() => {
          const handled = !window.dispatchEvent(
            new CustomEvent("panoricam:live-leave", { cancelable: true }),
          );
          if (!handled) router.replace("/live");
        }}
        aria-label="Keluar dari room live"
        className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[#BF3131]/30 bg-[#FFFBF3] px-3.5 text-xs font-bold text-[#BF3131] transition hover:border-[#BF3131] hover:bg-[#FBEAE7] sm:min-h-10 ${FOCUS_RING}`}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="h-3.5 w-3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M10 4H6.5A1.5 1.5 0 0 0 5 5.5v13A1.5 1.5 0 0 0 6.5 20H10" />
          <path d="M14.5 8.5 19 12l-4.5 3.5M9.5 12H18.5" />
        </svg>
        Keluar
      </button>
    </nav>
  );
}
