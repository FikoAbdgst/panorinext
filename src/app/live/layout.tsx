import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { LiveHeaderNav } from "@/components/public/live/live-header-nav";

export const metadata: Metadata = {
  title: "Live Photobooth",
  description:
    "Photobooth jarak jauh untuk berdua: video call, jepret bersamaan, lalu dapatkan photostrip yang bisa diunduh dan dibagikan.",
};

export default function LiveLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-[#FEF3E2] font-['Poppins'] text-[#2A0A0A]">
      <header className="sticky top-0 z-40 border-b border-[#BF3131]/15 bg-[#FFFBF3]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:h-16 sm:px-6 lg:px-8">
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
              className="h-8 w-auto sm:h-9"
            />
          </Link>
          <LiveHeaderNav />
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-[#BF3131]/15 px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 text-center text-[11px] text-[#7A5A50]">
        PanoriCam Live Photobooth · Photostrip dan link berlaku 7 hari
      </footer>
    </div>
  );
}
