import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import { LiveRoomClient } from "@/components/public/live/live-room-client";
import { listActiveBackgrounds } from "@/lib/backgrounds/queries";
import type { BoothBackground } from "@/lib/backgrounds/types";
import { isLiveFeatureConfigured } from "@/lib/live/config";
import { formatLiveDateTime } from "@/lib/live/links";
import {
  getLiveRoomByCode,
  isLiveRoomCompleted,
  isLiveRoomExpired,
  listLiveFrames,
} from "@/lib/live/queries";
import { listActiveStickers } from "@/lib/stickers/queries";
import type { BoothSticker } from "@/lib/stickers/types";
import {
  isValidRoomCode,
  normalizeRoomCode,
} from "@/lib/live/tokens";
import type { LiveFrame } from "@/lib/live/types";

export const metadata: Metadata = {
  title: "Live Photobooth",
  robots: { index: false, follow: false },
};

export const instant = false;

function RoomNotice({
  title,
  description,
  actionLabel = "Buat room baru",
}: {
  title: string;
  description: string;
  actionLabel?: string;
}) {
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
          {actionLabel}
        </Link>
      </div>
    </div>
  );
}

export default async function LiveRoomPage({
  params,
}: PageProps<"/live/[code]">) {
  await connection();
  const { code: rawCode } = await params;
  const code = normalizeRoomCode(rawCode);

  if (!isValidRoomCode(code)) {
    return (
      <RoomNotice
        title="Kode room tidak valid"
        description="Periksa lagi link undangan dari host, atau buat room live baru."
      />
    );
  }

  if (!isLiveFeatureConfigured()) {
    return (
      <RoomNotice
        title="Live photobooth belum dikonfigurasi"
        description="Server belum memiliki kredensial Supabase admin dan LiveKit. Isi environment yang dibutuhkan lalu coba lagi."
      />
    );
  }

  let room: Awaited<ReturnType<typeof getLiveRoomByCode>> = null;
  try {
    room = await getLiveRoomByCode(code);
  } catch {
    return (
      <RoomNotice
        title="Room belum bisa dibuka"
        description="Terjadi kendala saat memuat room. Coba muat ulang halaman sebentar lagi."
      />
    );
  }

  if (!room) {
    return (
      <RoomNotice
        title="Room tidak ditemukan"
        description="Room live ini tidak ada atau sudah dihapus. Minta host membuat room baru dan bagikan link terbarunya."
      />
    );
  }

  if (isLiveRoomCompleted(room)) {
    if (room.result_token) {
      redirect(`/live/hasil/${room.result_token}`);
    }
    return (
      <RoomNotice
        title="Kode room sudah terpakai"
        description="Kode room live hanya berlaku untuk satu sesi photostrip. Minta host membuat room baru untuk sesi berikutnya."
      />
    );
  }

  if (isLiveRoomExpired(room.expires_at)) {
    return (
      <RoomNotice
        title="Room sudah kedaluwarsa"
        description={`Room ini berlaku sampai ${formatLiveDateTime(room.expires_at)}. Minta host membuat room baru untuk sesi berikutnya.`}
      />
    );
  }

  let frames: LiveFrame[] = [];
  let stickers: BoothSticker[] = [];
  let backgrounds: BoothBackground[] = [];
  const [framesResult, stickersResult, backgroundsResult] = await Promise.allSettled([
    listLiveFrames(),
    listActiveStickers(),
    listActiveBackgrounds(),
  ]);
  if (framesResult.status === "fulfilled") {
    frames = framesResult.value;
  }
  if (stickersResult.status === "fulfilled") {
    stickers = stickersResult.value;
  }
  if (backgroundsResult.status === "fulfilled") {
    backgrounds = backgroundsResult.value;
  }

  return (
    <LiveRoomClient
      code={code}
      initialFrameId={room.frame_id}
      expiresAt={room.expires_at}
      frames={frames}
      stickers={stickers}
      backgrounds={backgrounds}
    />
  );
}
