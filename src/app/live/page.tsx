import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";

import { LiveCreateRoom } from "@/components/public/live/live-create-room";
import { LiveFrameThumb } from "@/components/public/live/live-frame-thumb";
import { isLiveFeatureConfigured } from "@/lib/live/config";
import { listLiveFrames } from "@/lib/live/queries";
import { LIVE_BTN_SECONDARY, LIVE_CARD } from "@/lib/live/styles";
import type { LiveFrame } from "@/lib/live/types";

export const metadata: Metadata = {
  title: "Live Photobooth Jarak Jauh",
  description:
    "Buat room live, bagikan link ke pasanganmu, lalu jalani video call sambil photobox berdua. Jepretan sinkron, hasil photostrip bisa diunduh dan dibagikan 7 hari.",
};

export const instant = false;

export default async function LiveLandingPage() {
  await connection();

  const configured = isLiveFeatureConfigured();
  let frames: LiveFrame[] = [];
  let loadError = false;
  if (configured) {
    try {
      frames = await listLiveFrames();
    } catch {
      loadError = true;
    }
  }

  const featured = frames[0] ?? null;
  const moreFrames = frames.slice(1, 4);
  const disabledReason = !configured
    ? "Fitur live belum aktif. Isi kredensial Supabase admin dan LiveKit di environment server."
    : loadError
      ? "Katalog frame gagal dimuat. Coba muat ulang sebentar lagi."
      : frames.length === 0
        ? "Belum ada frame photostrip dengan slot foto."
        : null;

  return (
    <div className="relative overflow-hidden">
      <div
        aria-hidden="true"
        className="lab-paper pointer-events-none absolute inset-0 opacity-40"
      />

      <section className="relative mx-auto max-w-5xl px-4 pb-14 pt-10 sm:px-6 sm:pb-20 sm:pt-16">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] lg:items-center lg:gap-12">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#BF3131]">
              Live Photobooth
            </p>
            <h1 className="mt-2 text-balance text-[2.5rem] font-extrabold leading-[0.98] tracking-[-0.045em] text-[#2A0A0A] sm:text-5xl lg:text-[3.4rem]">
              Photobox berdua,
              <br />
              <span className="text-[#BF3131]">beda kota pun bisa.</span>
            </h1>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-[#5B3A32] sm:text-base">
              Video call, jepret bersamaan, langsung jadi photostrip.
            </p>

            <div className="mt-6 flex flex-col items-stretch gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
              <LiveCreateRoom
                disabled={Boolean(disabledReason)}
                disabledReason={disabledReason}
              />
              <Link
                href="/live/masuk"
                className={`${LIVE_BTN_SECONDARY} min-h-12 px-5 text-sm font-bold`}
              >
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
              </Link>
            </div>

            {!configured ? (
              <p className="mt-4 max-w-md text-xs leading-relaxed text-[#8A5A00]">
                Isi <code className="rounded bg-[#FBF0DC] px-1">LIVEKIT_URL</code>,{" "}
                <code className="rounded bg-[#FBF0DC] px-1">LIVEKIT_API_KEY</code>,{" "}
                <code className="rounded bg-[#FBF0DC] px-1">LIVEKIT_API_SECRET</code>{" "}
                dan kredensial Supabase admin di .env.local.
              </p>
            ) : null}
          </div>

          <div className={LIVE_CARD}>
            <div className="flex items-center justify-between gap-3 border-b border-[#BF3131]/12 px-4 py-3">
              <p className="text-sm font-extrabold tracking-[-0.01em] text-[#2A0A0A]">
                {configured && !loadError
                  ? `${frames.length} frame siap dipakai`
                  : "Frame belum tersedia"}
              </p>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#FEF3E2] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.1em] text-[#7A5A50]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#3E8E63]" />
                Pilih di room
              </span>
            </div>

            {featured ? (
              <>
                <div className="flex h-60 items-center justify-center bg-[#FEF3E2]/55 p-5">
                  <LiveFrameThumb frame={featured} className="h-52" />
                </div>
                {moreFrames.length > 0 ? (
                  <ul className="grid grid-cols-3 gap-2 border-t border-[#BF3131]/10 p-3">
                    {moreFrames.map((frame) => (
                      <li
                        key={frame.id}
                        className="flex h-20 items-center justify-center rounded-lg bg-[#FEF3E2]/55 px-2"
                        title={frame.name}
                      >
                        <LiveFrameThumb frame={frame} className="h-16" />
                      </li>
                    ))}
                  </ul>
                ) : null}
              </>
            ) : (
              <div className="flex h-60 items-center justify-center px-5 text-center text-xs text-[#7A5A50]">
                {loadError
                  ? "Gagal memuat frame. Coba muat ulang."
                  : "Belum ada frame photostrip."}
              </div>
            )}
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-3 border-t border-[#BF3131]/15 pt-5 text-[11px] text-[#7A5A50] sm:flex-row">
          <p>Hasil PNG · link &amp; QR aktif 7 hari</p>
          <Link
            href="/frame"
            className="font-semibold text-[#BF3131] underline-offset-4 transition hover:underline"
          >
            Photobooth biasa tanpa video call →
          </Link>
        </div>
      </section>
    </div>
  );
}
