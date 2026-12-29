import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";

import { LiveGuestJoinForm } from "@/components/public/live/live-guest-join-form";

export const metadata: Metadata = {
  title: "Masuk sebagai Tamu — Live Photobooth",
  description:
    "Punya kode atau link undangan live photobooth? Masuk sebagai tamu, langsung video call, lalu berpose seru dengan filter dan stiker.",
};

export const instant = false;

const GUEST_PERKS = [
  {
    title: "Video call langsung",
    body: "Begitu masuk room, kamera dan suaramu tersambung otomatis dengan host. Tidak ada ruang tunggu.",
  },
  {
    title: "Filter & stiker kamera",
    body: "Pilih filter warna dan tempel stiker lucu sebelum host menekan jepret. Efeknya ikut tercetak di fotomu.",
  },
  {
    title: "Satu kursi tamu",
    body: "Kursi tamu terkunci ke perangkat pertama yang masuk. Kamu tetap bisa reload atau reconnect; tamu lain ditolak.",
  },
];

const ROOM_TIPS = [
  "Host yang memilih frame dan menekan tombol jepret.",
  "Ikuti hitung mundur — fotomu terkirim otomatis ke host.",
  "Atur filter & stiker kapan saja sebelum jepretan.",
  "Photostrip bisa diunduh dan dibagikan selama 7 hari.",
];

export default async function LiveGuestEntryPage({
  searchParams,
}: PageProps<"/live/masuk">) {
  await connection();
  const params = await searchParams;
  const rawCode = params.code;
  const initialCode = typeof rawCode === "string" ? rawCode : "";

  return (
    <div className="relative overflow-hidden">
      <div
        aria-hidden="true"
        className="lab-paper pointer-events-none absolute inset-0 opacity-50"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 top-12 h-72 w-72 rounded-full bg-[#BF3131]/8 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 top-[26rem] h-72 w-72 rounded-full bg-[#F16767]/10 blur-3xl"
      />

      <section className="relative mx-auto max-w-7xl px-4 pb-16 pt-10 sm:px-6 sm:pb-20 sm:pt-14 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1.04fr)_minmax(0,0.96fr)] lg:items-start lg:gap-12 xl:gap-16">
          <div>
            <h1 className="max-w-2xl text-balance text-[2.35rem] font-extrabold leading-[0.98] tracking-[-0.045em] text-[#2A0A0A] sm:text-[3rem] lg:text-[3.5rem]">
              Masuk sebagai tamu.{" "}
              <span className="text-[#BF3131]">Langsung ngobrol &amp; jepret.</span>
            </h1>
            <p className="mt-5 max-w-xl text-pretty text-sm leading-relaxed text-[#5B3A32] sm:text-base">
              Minta kode room 6 karakter atau link undangan dari host, lalu
              masukkan di bawah. Kamu akan langsung tersambung ke panggilan
              video dan siap berpose di hitung mundur yang sama.
            </p>

            <div className="relative mt-7 max-w-xl">
              <div
                aria-hidden="true"
                className="absolute -inset-2 rotate-[-0.8deg] rounded-[1.5rem] border border-[#BF3131]/12 bg-[#FFFBF3]/45"
              />
              <div className="relative rounded-2xl border border-[#BF3131]/20 bg-[#FFFBF3] p-5 shadow-[0_24px_54px_-40px_rgba(42,10,10,0.6)] sm:p-6">
                <LiveGuestJoinForm initialCode={initialCode} />
                <div className="mt-5 border-t border-dashed border-[#BF3131]/20 pt-4 text-xs leading-relaxed text-[#5B3A32]">
                  Belum punya kode?{" "}
                  <Link
                    href="/live"
                    className="font-bold text-[#BF3131] underline decoration-[#BF3131]/35 underline-offset-2 hover:decoration-[#BF3131]"
                  >
                    Buat room sebagai host
                  </Link>{" "}
                  lalu bagikan link undangannya ke pasanganmu.
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <section className="rounded-2xl border border-[#BF3131]/15 bg-[#FFFBF3] p-5 shadow-[0_22px_48px_-36px_rgba(42,10,10,0.55)] sm:p-6">
              <h2 className="text-lg font-extrabold tracking-[-0.02em] text-[#2A0A0A]">
                Tiga hal yang perlu kamu tahu
              </h2>
              <ol className="mt-5 divide-y divide-dashed divide-[#BF3131]/15">
                {GUEST_PERKS.map((perk, index) => (
                  <li
                    key={perk.title}
                    className="flex gap-4 py-4 first:pt-0 last:pb-0"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#BF3131]/10 text-[11px] font-extrabold tabular-nums text-[#BF3131]">
                      0{index + 1}
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-[#2A0A0A]">
                        {perk.title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-[#5B3A32]">
                        {perk.body}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>

            <section className="rounded-2xl bg-[#2A0A0A] p-5 text-[#FEF3E2] shadow-[0_24px_48px_-32px_rgba(42,10,10,0.8)] sm:p-6">
              <h2 className="text-lg font-extrabold tracking-[-0.02em]">
                Tinggal berpose, sisanya kami urus.
              </h2>
              <ul className="mt-3.5 space-y-2 text-xs leading-relaxed text-[#FEF3E2]/75">
                {ROOM_TIPS.map((tip) => (
                  <li key={tip} className="flex gap-2.5">
                    <span
                      aria-hidden="true"
                      className="mt-[0.42rem] h-1.5 w-1.5 shrink-0 rounded-full bg-[#F16767]"
                    />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </section>
    </div>
  );
}
