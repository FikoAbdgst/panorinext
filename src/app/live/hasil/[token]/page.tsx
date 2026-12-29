import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";

import { LiveResultActions } from "@/components/public/live/live-result-actions";
import { formatLiveDateTime } from "@/lib/live/links";
import { getLiveResultByToken } from "@/lib/live/queries";
import { isValidResultToken } from "@/lib/live/tokens";

export const metadata: Metadata = {
  title: "Hasil Live Photobooth",
  description: "Photostrip hasil live photobooth PanoriCam.",
  robots: { index: false, follow: false },
};

export const instant = false;

function ResultNotice({ title, description }: { title: string; description: string }) {
  return (
    <div className="mx-auto flex min-h-[70vh] max-w-xl flex-col items-center justify-center px-4 py-12 text-center">
      <div className="w-full rounded-2xl border border-[#BF3131]/15 bg-[#FFFBF3] p-6 shadow-[0_24px_60px_-40px_rgba(42,10,10,0.55)] sm:p-8">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FBEAE7] text-[#BF3131]">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-6 w-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v5M12 16.2v.2" />
          </svg>
        </span>
        <h1 className="mt-4 text-xl font-extrabold tracking-[-0.03em] text-[#2A0A0A]">
          {title}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#5B3A32]">{description}</p>
        <Link
          href="/live"
          className="mt-5 inline-flex min-h-11 items-center justify-center rounded-lg bg-[#BF3131] px-5 py-2.5 text-sm font-semibold text-[#FEF3E2] shadow-[2px_2px_0_#7A1C1C] transition hover:-translate-y-0.5 hover:bg-[#A02828] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFBF3]"
        >
          Buat photostrip live baru
        </Link>
      </div>
    </div>
  );
}

export default async function LiveResultPage({
  params,
}: PageProps<"/live/hasil/[token]">) {
  await connection();
  const { token } = await params;

  if (!isValidResultToken(token)) {
    return (
      <ResultNotice
        title="Link hasil tidak valid"
        description="Periksa lagi link yang kamu terima dari host atau tamu."
      />
    );
  }

  let result: Awaited<ReturnType<typeof getLiveResultByToken>> = null;
  try {
    result = await getLiveResultByToken(token);
  } catch {
    return (
      <ResultNotice
        title="Hasil belum bisa dibuka"
        description="Terjadi kendala saat memuat hasil. Coba muat ulang halaman sebentar lagi."
      />
    );
  }

  if (!result) {
    return (
      <ResultNotice
        title="Hasil sudah kedaluwarsa"
        description="Link dan QR hasil live hanya berlaku 7 hari. Minta host membuat sesi baru untuk photostrip berikutnya."
      />
    );
  }

  const imageUrl = `/api/live/results/${encodeURIComponent(token)}/image`;
  const downloadUrl = `${imageUrl}?download=1`;
  const sharePath = `/live/hasil/${token}`;

  return (
    <div className="mx-auto max-w-5xl px-4 pb-16 pt-8 sm:px-6 sm:pt-10 lg:px-8">
      <div className="grid gap-6 md:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] md:items-start md:gap-8">
        <div className="flex items-start justify-center rounded-2xl border border-[#BF3131]/15 bg-[#FFFBF3] p-4 shadow-[0_26px_58px_-38px_rgba(42,10,10,0.6)] sm:p-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageUrl}
            alt={`Photostrip live ${result.frame_name}`}
            className="max-h-[72vh] w-auto max-w-full rounded-md object-contain shadow-[0_18px_40px_-24px_rgba(42,10,10,0.55)]"
          />
        </div>

        <div className="rounded-2xl border border-[#BF3131]/15 bg-[#FFFBF3] p-5 shadow-[0_26px_58px_-38px_rgba(42,10,10,0.6)] sm:p-6">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#BF3131]">
            Live Photobooth · Hasil
          </p>
          <h1 className="mt-2 text-balance text-3xl font-extrabold leading-[0.98] tracking-[-0.04em] text-[#2A0A0A] sm:text-4xl">
            Photostrip kalian sudah jadi.
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#5B3A32]">
            Frame{" "}
            <span className="font-semibold text-[#2A0A0A]">{result.frame_name}</span>{" "}
            · {result.width} × {result.height} px. Unduh photostrip PNG-nya atau
            bagikan link dan QR di bawah.
          </p>

          <dl className="mt-5 grid grid-cols-2 gap-3 rounded-xl border border-[#BF3131]/12 bg-[#FEF3E2]/70 p-3.5 text-xs">
            <div>
              <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A5A50]">
                Dibuat
              </dt>
              <dd className="mt-1 font-semibold text-[#2A0A0A]">
                {formatLiveDateTime(result.created_at)}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A5A50]">
                Berlaku sampai
              </dt>
              <dd className="mt-1 font-semibold text-[#2A0A0A]">
                {formatLiveDateTime(result.expires_at)}
              </dd>
            </div>
          </dl>

          <div className="mt-5">
            <LiveResultActions downloadUrl={downloadUrl} sharePath={sharePath} />
          </div>

          <div className="mt-6 border-t border-dashed border-[#BF3131]/20 pt-4">
            <p className="text-xs leading-relaxed text-[#7A5A50]">
              Mau bikin photostrip live sendiri? Buat room, bagikan link ke
              pasanganmu, lalu jepret berdua lewat video call.
            </p>
            <Link
              href="/live"
              className="mt-2.5 inline-flex min-h-10 items-center justify-center rounded-lg border border-[#BF3131]/30 bg-[#FFFBF3] px-3.5 py-2 text-xs font-semibold text-[#BF3131] transition hover:border-[#BF3131] hover:bg-[#FEF3E2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFBF3]"
            >
              Buat room live baru
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
