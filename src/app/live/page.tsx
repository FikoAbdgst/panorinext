import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";

import { LiveCreateRoom } from "@/components/public/live/live-create-room";
import { LiveFrameThumb } from "@/components/public/live/live-frame-thumb";
import { isLiveFeatureConfigured } from "@/lib/live/config";
import { formatLiveSlots } from "@/lib/live/links";
import { listLiveFrames } from "@/lib/live/queries";
import { LIVE_BTN_SECONDARY, LIVE_CARD } from "@/lib/live/styles";
import type { LiveFrame } from "@/lib/live/types";

export const metadata: Metadata = {
  title: "Live Photobooth Jarak Jauh",
  description:
    "Buat room live, bagikan link ke pasanganmu, lalu jalani video call sambil photobox berdua. Jepretan sinkron, hasil photostrip bisa diunduh dan dibagikan 7 hari.",
};

export const instant = false;

const STEPS = [
  {
    number: "01",
    title: "Buat room",
    body: "Kamu mendapat kode room dan link undangan. Bagikan link itu ke pasanganmu.",
  },
  {
    number: "02",
    title: "Tamu langsung masuk",
    body: "Link atau kode room langsung menyambungkan video call tanpa ruang tunggu.",
  },
  {
    number: "03",
    title: "Jepret bersamaan",
    body: "Host memilih frame dan menekan jepret. Kalian berpose di hitung mundur yang sama.",
  },
  {
    number: "04",
    title: "Photostrip jadi",
    body: "Unduh PNG atau bagikan lewat link/QR. Hasil tersimpan selama 7 hari.",
  },
];

const FEATURES = [
  "Satu putaran mengisi satu slot berisi foto host + tamu.",
  "Filter dan stiker kamera untuk masing-masing peserta.",
  "Ganti latar foto dengan AI, sebelum atau sesudah dijepret.",
];

function CheckIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#BF3131]"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 12.5l4.5 4.5L20 7" />
    </svg>
  );
}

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
    ? "Fitur live belum aktif. Isi kredensial Supabase admin dan LiveKit di environment server (lihat .env.example)."
    : loadError
      ? "Katalog frame gagal dimuat. Coba muat ulang halaman sebentar lagi."
      : frames.length === 0
        ? "Belum ada frame gratis dengan jumlah slot genap (2, 4, 6, …). Tambahkan dulu dari panel admin."
        : null;

  return (
    <div className="relative overflow-hidden">
      <div aria-hidden="true" className="lab-paper pointer-events-none absolute inset-0 opacity-40" />

      <section className="relative mx-auto max-w-6xl px-4 pb-12 pt-8 sm:px-6 sm:pb-16 sm:pt-12 lg:px-8">
        <div className="grid gap-9 lg:grid-cols-[minmax(0,1.04fr)_minmax(0,0.96fr)] lg:items-center lg:gap-12">
          <div>
            <h1 className="text-balance text-[2.35rem] font-extrabold leading-[0.96] tracking-[-0.045em] text-[#2A0A0A] sm:text-[3.25rem] lg:text-[3.75rem]">
              Photobox berdua,
              <br />
              <span className="text-[#BF3131]">beda kota pun bisa.</span>
            </h1>
            <p className="mt-4 max-w-lg text-pretty text-sm leading-relaxed text-[#5B3A32] sm:text-base">
              Video call langsung, jepretan sinkron di hitung mundur yang sama,
              lalu photostrip kalian tersusun otomatis. Host cukup bagikan satu
              link — tamu langsung masuk ke panggilan.
            </p>

            <div className="mt-6 flex flex-col items-stretch gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
              <LiveCreateRoom disabled={Boolean(disabledReason)} disabledReason={disabledReason} />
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
            <p className="mt-3 text-xs leading-relaxed text-[#7A5A50]">
              Tamu cukup membuka link undangan atau memasukkan kode room 6
              karakter di halaman tamu.
            </p>

            <ul className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#BF3131]/15 pt-4 text-[11px] font-semibold text-[#5B3A32]">
              <li className="flex items-center gap-1.5">
                <CheckIcon />2 orang per room
              </li>
              <li className="flex items-center gap-1.5">
                <CheckIcon />
                Frame gratis slot genap
              </li>
              <li className="flex items-center gap-1.5">
                <CheckIcon />
                Link hasil aktif 7 hari
              </li>
            </ul>
          </div>

          <div className={LIVE_CARD}>
            <div className="flex items-start justify-between gap-3 border-b border-[#BF3131]/12 px-4 py-3.5 sm:px-5">
              <div>
                <h2 className="text-base font-extrabold tracking-[-0.02em] text-[#2A0A0A]">
                  {configured && !loadError
                    ? `${frames.length} frame siap dipakai`
                    : "Frame live belum bisa dimuat"}
                </h2>
                <p className="mt-0.5 text-xs text-[#7A5A50]">
                  Frame dipilih host di dalam room, gratis untuk semua tamu.
                </p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#FEF3E2] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.1em] text-[#7A5A50]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#3E8E63]" />
                Gratis
              </span>
            </div>

            {featured ? (
              <div className="p-4 sm:p-5">
                <div className="grid gap-4 sm:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] sm:items-center">
                  <div className="flex h-56 items-center justify-center rounded-xl border border-[#BF3131]/12 bg-[#FEF3E2]/55 p-3 sm:h-60">
                    <LiveFrameThumb frame={featured} className="h-48 sm:h-52" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#BF3131]">
                      Frame pilihan
                    </p>
                    <p className="mt-1 truncate text-lg font-extrabold tracking-[-0.02em] text-[#2A0A0A]">
                      {featured.name}
                    </p>
                    <p className="mt-0.5 text-[11px] font-semibold text-[#7A5A50]">
                      {formatLiveSlots(featured.slots.length)}
                    </p>
                    <ul className="mt-3.5 space-y-2 text-xs leading-relaxed text-[#5B3A32]">
                      {FEATURES.map((feature) => (
                        <li key={feature} className="flex gap-2">
                          <CheckIcon />
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {moreFrames.length > 0 ? (
                  <div className="mt-4 border-t border-[#BF3131]/10 pt-3.5">
                    <ul className="grid grid-cols-3 gap-2.5">
                      {moreFrames.map((frame) => (
                        <li
                          key={frame.id}
                          className="flex min-w-0 flex-col items-center rounded-xl bg-[#FEF3E2]/55 px-2 pb-2.5 pt-3 text-center"
                        >
                          <div className="flex h-20 w-full items-center justify-center">
                            <LiveFrameThumb frame={frame} className="h-[4.5rem]" />
                          </div>
                          <p className="mt-1.5 w-full truncate text-[11px] font-semibold text-[#2A0A0A]">
                            {frame.name}
                          </p>
                          <p className="text-[9px] font-semibold uppercase tracking-[0.06em] text-[#7A5A50]">
                            {frame.slots.length} slot · {frame.roundCount}× jepret
                          </p>
                        </li>
                      ))}
                    </ul>
                    {frames.length > 4 ? (
                      <p className="mt-2.5 text-center text-[10px] text-[#7A5A50]">
                        +{frames.length - 4} frame lain tersedia di dalam room
                      </p>
                    ) : null}
                  </div>
                ) : null}

                <p className="mt-4 rounded-xl bg-[#FEF3E2]/70 px-3.5 py-3 text-[11px] leading-relaxed text-[#5B3A32]">
                  <span className="font-bold text-[#2A0A0A]">Di dalam room:</span>{" "}
                  host memilih frame dan memulai jepretan; tamu tinggal berpose.
                  Filter, stiker, dan ganti latar AI sudah tersedia.
                </p>
              </div>
            ) : (
              <div className="flex min-h-56 flex-col items-center justify-center px-5 py-8 text-center">
                <p className="text-sm font-bold text-[#2A0A0A]">Belum ada frame live</p>
                <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-[#5B3A32]">
                  Tambahkan frame gratis dengan slot genap. Tiap putaran
                  mengisi satu slot berisi foto host dan tamu berdampingan.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {!configured ? (
        <section className="relative mx-auto max-w-6xl px-4 pb-8 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-[#C98A2B]/35 bg-[#FBF0DC] p-4 text-sm leading-relaxed text-[#7A4A00] sm:p-5">
            <p className="font-bold">Live photobooth belum dikonfigurasi</p>
            <p className="mt-1 text-xs sm:text-sm">
              Isi variabel server berikut di{" "}
              <code className="rounded bg-[#FFFBF3] px-1.5 py-0.5">.env.local</code>{" "}
              lalu jalankan ulang server:{" "}
              <code className="rounded bg-[#FFFBF3] px-1.5 py-0.5">LIVEKIT_URL</code>,{" "}
              <code className="rounded bg-[#FFFBF3] px-1.5 py-0.5">LIVEKIT_API_KEY</code>,{" "}
              <code className="rounded bg-[#FFFBF3] px-1.5 py-0.5">LIVEKIT_API_SECRET</code>,
              serta kredensial Supabase admin. Jangan lupa jalankan migrasi terbaru di Supabase.
            </p>
          </div>
        </section>
      ) : null}

      <section className="relative mx-auto max-w-6xl px-4 pb-16 pt-4 sm:px-6 sm:pb-20 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#BF3131]/15 pb-4">
          <div>
            <h2 className="text-2xl font-extrabold tracking-[-0.03em] text-[#2A0A0A] sm:text-[1.75rem]">
              Empat langkah, satu photostrip.
            </h2>
            <p className="mt-1 max-w-lg text-sm leading-relaxed text-[#5B3A32]">
              Dari buat room sampai unduh hasil, semuanya berjalan di browser.
            </p>
          </div>
          <span className="rounded-full border border-[#BF3131]/20 bg-[#FFFBF3] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.1em] text-[#7A5A50]">
            Tanpa instalasi
          </span>
        </div>

        <ol className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
          {STEPS.map((step) => (
            <li key={step.number} className="rounded-2xl border border-[#BF3131]/12 bg-[#FFFBF3]/75 p-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#BF3131] text-[10px] font-extrabold tabular-nums text-[#FEF3E2]">
                  {step.number}
                </span>
                <h3 className="text-sm font-extrabold tracking-[-0.01em] text-[#2A0A0A]">
                  {step.title}
                </h3>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#5B3A32]">{step.body}</p>
            </li>
          ))}
        </ol>

        <div className="mt-8 flex flex-col gap-4 rounded-2xl border border-dashed border-[#BF3131]/25 bg-[#FFFBF3]/70 px-5 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-bold text-[#2A0A0A]">
              Mau photobooth biasa di perangkat yang sama?
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#5B3A32]">
              Pakai frame favoritmu langsung dari katalog tanpa video call.
            </p>
          </div>
          <Link
            href="/frame"
            className={`${LIVE_BTN_SECONDARY} shrink-0 self-start sm:self-auto`}
          >
            Buka katalog frame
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
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </Link>
        </div>
        <p className="mt-4 text-center text-[11px] leading-relaxed text-[#7A5A50]">
          Hasil live berupa photostrip PNG. Link &amp; QR hasil kedaluwarsa setelah 7 hari.
        </p>
      </section>
    </div>
  );
}
