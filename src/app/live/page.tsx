import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";

import { LiveCreateRoom } from "@/components/public/live/live-create-room";
import { LiveFrameThumb } from "@/components/public/live/live-frame-thumb";
import { isLiveFeatureConfigured } from "@/lib/live/config";
import { listLiveFrames } from "@/lib/live/queries";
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
    title: "Host buat room",
    body: "Kamu mendapat kode room dan link undangan. Bagikan link itu ke pasanganmu.",
  },
  {
    number: "02",
    title: "Tamu langsung masuk",
    body: "Begitu link dibuka, video call dan suara langsung tersambung tanpa ruang tunggu.",
  },
  {
    number: "03",
    title: "Jepret bersamaan",
    body: "Host memilih frame, menekan tombol jepret, dan kalian berpose di hitung mundur yang sama.",
  },
  {
    number: "04",
    title: "Photostrip jadi",
    body: "Unduh photostrip PNG atau bagikan lewat link/QR. Hasil tersimpan selama 7 hari.",
  },
];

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

  const disabledReason = !configured
    ? "Fitur live belum aktif. Isi kredensial Supabase admin dan LiveKit di environment server (lihat .env.example)."
    : loadError
      ? "Katalog frame gagal dimuat. Coba muat ulang halaman sebentar lagi."
      : frames.length === 0
        ? "Belum ada frame gratis dengan jumlah slot genap (2, 4, 6, …). Tambahkan dulu dari panel admin."
        : null;

  return (
    <div className="relative overflow-hidden">
      <div aria-hidden="true" className="lab-paper pointer-events-none absolute inset-0 opacity-50" />

      <section className="relative mx-auto max-w-7xl px-4 pb-10 pt-10 sm:px-6 sm:pb-14 sm:pt-14 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-center lg:gap-14">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-[#BF3131]/20 bg-[#FFFBF3] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#BF3131]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#BF3131]" />
              Live Photobooth · Jarak Jauh
            </p>
            <h1 className="mt-5 text-balance text-[2.75rem] font-extrabold leading-[0.92] tracking-[-0.055em] text-[#2A0A0A] sm:text-6xl lg:text-[4.25rem]">
              Photobox berdua,
              <br />
              <span className="text-[#BF3131]">beda kota pun bisa.</span>
            </h1>
            <p className="mt-5 max-w-xl text-pretty text-sm leading-relaxed text-[#5B3A32] sm:text-base">
              Video call langsung, jepretan sinkron di hitung mundur yang sama,
              lalu photostrip kalian tersusun otomatis. Host cukup bagikan satu
              link — tamu langsung masuk ke panggilan.
            </p>

            <div className="mt-7">
              <LiveCreateRoom disabled={Boolean(disabledReason)} disabledReason={disabledReason} />
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] font-semibold text-[#7A5A50]">
              <span>2 orang per room</span>
              <span aria-hidden="true" className="h-1 w-1 rounded-full bg-[#BF3131]/50" />
              <span>Frame gratis slot genap</span>
              <span aria-hidden="true" className="h-1 w-1 rounded-full bg-[#BF3131]/50" />
              <span>Link hasil aktif 7 hari</span>
            </div>
          </div>

          <div className="relative">
            <div className="rounded-2xl border border-[#BF3131]/20 bg-[#FFFBF3] p-4 shadow-[0_28px_60px_-38px_rgba(42,10,10,0.65)] sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#BF3131]">
                    Frame live tersedia
                  </p>
                  <p className="mt-1 text-sm font-bold text-[#2A0A0A]">
                    {configured && !loadError
                      ? `${frames.length} frame siap dipakai`
                      : "Belum bisa dimuat"}
                  </p>
                </div>
                <span className="rounded-full bg-[#FEF3E2] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A5A50]">
                  Gratis
                </span>
              </div>

              {frames.length > 0 ? (
                <ul className="mt-4 grid grid-cols-2 gap-3">
                  {frames.slice(0, 4).map((frame) => (
                    <li
                      key={frame.id}
                      className="flex flex-col items-center rounded-xl border border-[#BF3131]/12 bg-[#FEF3E2]/55 p-3"
                    >
                      <LiveFrameThumb frame={frame} className="h-28" />
                      <p className="mt-2 w-full truncate text-center text-xs font-semibold text-[#2A0A0A]">
                        {frame.name}
                      </p>
                      <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#7A5A50]">
                        {frame.slots.length} slot · {frame.pairCount}× jepret
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="mt-4 flex min-h-56 flex-col items-center justify-center rounded-xl border border-dashed border-[#BF3131]/25 bg-[#FEF3E2]/60 px-5 text-center">
                  <div className="flex items-center gap-2">
                    <span className="h-14 w-20 rounded-lg border-2 border-[#BF3131]/35 bg-[#BF3131]/10" />
                    <span className="h-14 w-20 rounded-lg border-2 border-[#2A0A0A]/25 bg-[#2A0A0A]/10" />
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-[#7A5A50]">
                    Tiap putaran mengisi 2 slot: foto host lalu foto tamu.
                    Frame 4 slot = 2 putaran jepret.
                  </p>
                </div>
              )}

              <div className="mt-4 rounded-xl border border-[#BF3131]/12 bg-[#FEF3E2]/70 px-3.5 py-3 text-[11px] leading-relaxed text-[#5B3A32]">
                <span className="font-bold text-[#2A0A0A]">Cara pakai:</span> host
                buat room → salin link undangan → tamu buka link → host pilih
                frame dan tekan jepret. Tamu tidak perlu menekan tombol apa pun
                saat sesi berjalan.
              </div>
            </div>
          </div>
        </div>
      </section>

      {!configured ? (
        <section className="relative mx-auto max-w-7xl px-4 pb-6 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-[#C98A2B]/35 bg-[#FBF0DC] p-4 text-sm leading-relaxed text-[#7A4A00] sm:p-5">
            <p className="font-bold">Live photobooth belum dikonfigurasi</p>
            <p className="mt-1 text-xs sm:text-sm">
              Isi variabel server berikut di <code className="rounded bg-[#FFFBF3] px-1.5 py-0.5">.env.local</code>{" "}
              lalu jalankan ulang server: <code className="rounded bg-[#FFFBF3] px-1.5 py-0.5">LIVEKIT_URL</code>,{" "}
              <code className="rounded bg-[#FFFBF3] px-1.5 py-0.5">LIVEKIT_API_KEY</code>,{" "}
              <code className="rounded bg-[#FFFBF3] px-1.5 py-0.5">LIVEKIT_API_SECRET</code>, serta kredensial
              Supabase admin. Jangan lupa jalankan migrasi terbaru di Supabase.
            </p>
          </div>
        </section>
      ) : null}

      <section className="relative mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6 sm:pb-20 lg:px-8">
        <div className="border-b border-[#BF3131]/25 pb-4">
          <h2 className="text-2xl font-extrabold tracking-[-0.035em] text-[#2A0A0A] sm:text-3xl">
            Empat langkah, satu photostrip.
          </h2>
        </div>
        <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step) => (
            <li
              key={step.number}
              className="rounded-2xl border border-[#BF3131]/15 bg-[#FFFBF3] p-4 shadow-[0_16px_36px_-32px_rgba(42,10,10,0.6)]"
            >
              <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#BF3131]">
                Langkah {step.number}
              </span>
              <h3 className="mt-2 text-base font-extrabold tracking-[-0.02em] text-[#2A0A0A]">
                {step.title}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#5B3A32]">
                {step.body}
              </p>
            </li>
          ))}
        </ol>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-[#BF3131]/25 bg-[#FFFBF3]/60 px-4 py-4 text-xs text-[#5B3A32] sm:px-5">
          <p>
            Ingin photobooth biasa di perangkat yang sama?{" "}
            <Link href="/frame" className="font-semibold text-[#BF3131] underline decoration-[#BF3131]/35 underline-offset-2 hover:decoration-[#BF3131]">
              Pilih frame di katalog
            </Link>
            .
          </p>
          <p className="text-[11px] text-[#7A5A50]">
            Hasil live berupa photostrip PNG. Link & QR hasil kedaluwarsa setelah 7 hari.
          </p>
        </div>
      </section>
    </div>
  );
}
