import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Live Photobooth",
  description:
    "Photobooth jarak jauh untuk berdua: video call, jepret bersamaan, lalu dapatkan photostrip yang bisa diunduh dan dibagikan.",
};

export default function LiveLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-[#FEF3E2] font-['Poppins'] text-[#2A0A0A]">
      <header className="sticky top-0 z-40 border-b border-[#BF3131]/15 bg-[#FFFBF3]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            aria-label="PanoriCam - kembali ke beranda"
            className="flex shrink-0 items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131]/40 focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFBF3]"
          >
            <Image
              src="/logo.png"
              alt="PanoriCam"
              width={666}
              height={375}
              priority
              className="h-9 w-auto"
            />
          </Link>
          <nav aria-label="Navigasi live" className="flex items-center gap-2">
            <Link
              href="/live/masuk"
              className="inline-flex min-h-11 items-center rounded-lg border border-[#BF3131]/25 bg-[#FFFBF3] px-3 text-xs font-semibold text-[#BF3131] transition hover:border-[#BF3131] hover:bg-[#FEF3E2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFBF3] sm:min-h-10"
            >
              Masuk tamu
            </Link>
            <Link
              href="/live"
              className="inline-flex min-h-11 items-center rounded-lg bg-[#BF3131] px-3.5 text-xs font-bold text-[#FFFBF3] transition hover:bg-[#A02828] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFBF3] sm:min-h-10"
            >
              Buat room
            </Link>
          </nav>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-[#BF3131]/15 px-4 py-5 text-center text-[11px] text-[#7A5A50]">
        PanoriCam Live Photobooth · Photostrip dan link berlaku 7 hari
      </footer>
    </div>
  );
}
