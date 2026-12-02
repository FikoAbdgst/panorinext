import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"

import { FlipbookClient } from "@/components/public/flipbook/flipbook-client"
import {
  FlipbookHeroGate,
  FlipbookStageProvider,
} from "@/components/public/flipbook/flipbook-stage"
import { listFlipbookFrames } from "@/lib/flipbook/queries"
import type { FlipbookFrame } from "@/lib/flipbook/types"
import { listActiveStickers } from "@/lib/stickers/queries"
import type { BoothSticker } from "@/lib/stickers/types"

export const metadata: Metadata = {
  title: "Flipbook Photo Booth",
  description:
    "Rekam 20 frame berurutan, pilih frame PNG khusus flipbook, lalu putar hasilnya sebagai flipbook 3D. Simpan halaman atau GIF flipbook dari PanoriCam.",
}

async function loadFlipbookFrames(): Promise<FlipbookFrame[]> {
  try {
    return await listFlipbookFrames()
  } catch {
    /* Katalog frame tidak boleh menggagalkan sesi flipbook. */
    return []
  }
}

async function loadStickers(): Promise<BoothSticker[]> {
  try {
    return await listActiveStickers()
  } catch {
    /* Tanpa katalog sticker, editor cover tetap berjalan tanpa tab sticker. */
    return []
  }
}

async function FlipbookStudio() {
  const [frames, stickers] = await Promise.all([
    loadFlipbookFrames(),
    loadStickers(),
  ])
  return <FlipbookClient frames={frames} stickers={stickers} />
}

function StudioFallback() {
  return (
    <div
      aria-busy="true"
      className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]"
    >
      <div className="h-[320px] animate-pulse border border-[#BF3131]/15 bg-[#FFFBF3] sm:h-[420px] lg:h-[520px]" />
      <div className="h-[320px] animate-pulse border border-[#BF3131]/15 bg-[#FFFBF3] sm:h-[420px] lg:h-[520px]" />
    </div>
  )
}

export default function FlipbookPage() {
  return (
    <div className="page-flipbook min-h-screen bg-[#FEF3E2] font-['Poppins']">
      <FlipbookStageProvider>
        <FlipbookHeroGate>
          <section className="relative overflow-hidden pb-9 pt-28 sm:pb-12 sm:pt-32">
            <div
              aria-hidden="true"
              className="lab-paper absolute inset-0 opacity-60"
            />

            <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div className="border-b border-[#BF3131]/25 pb-8 sm:pb-10">
                <div className="max-w-3xl">
                  <h1 className="text-balance text-[2.8rem] font-extrabold leading-[0.92] tracking-[-0.055em] text-[#2A0A0A] sm:text-6xl lg:text-[4.4rem]">
                    Rekam berurutan.
                    <br />
                    <span className="text-[#BF3131]">Jadi flipbook.</span>
                  </h1>
                </div>

                <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between sm:gap-8">
                  <p className="max-w-xl text-pretty text-sm leading-relaxed text-[#5B3A32] sm:text-base">
                    Pilih frame, rekam 20 frame berurutan, lalu putar hasilnya
                    seperti buku sungguhan.
                  </p>
                  <Link
                    href="/frame"
                    className="inline-flex min-h-10 shrink-0 items-center self-start border border-[#BF3131]/30 px-2.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#BF3131] transition hover:border-[#BF3131] hover:bg-[#BF3131] hover:text-[#FEF3E2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FEF3E2] sm:self-end"
                  >
                    Mau photostrip? Pilih frame
                  </Link>
                </div>
              </div>
            </div>
          </section>
        </FlipbookHeroGate>

        <section
          id="flipbook-studio"
          className="relative mx-auto max-w-7xl scroll-mt-28 px-4 pb-20 sm:px-6 sm:pb-24 lg:px-8"
        >
          <Suspense fallback={<StudioFallback />}>
            <FlipbookStudio />
          </Suspense>
        </section>
      </FlipbookStageProvider>
    </div>
  )
}
