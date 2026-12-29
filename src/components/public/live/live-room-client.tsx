"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { BoothToast, type ToastType } from "@/components/public/booth/booth-toast";
import {
  COUNTDOWN_MS,
  HOST_TOKEN_PREFIX,
  ROUND_TIMEOUT_MS,
  combinePhotoChunks,
  loadStoredPhoto,
  publishControlMessage,
  saveLiveResult,
  uint8ToBlob,
  type StoredPhoto,
} from "@/lib/live/client-helpers";
import { captureVideoFrame, composeLiveStrip } from "@/lib/live/compose";
import { formatLiveDateTime, formatLiveSlots } from "@/lib/live/links";
import {
  LIVE_CONTROL_TOPIC,
  LIVE_PHOTO_TOPIC,
  type LiveControlMessage,
  type LiveFrame,
  type LiveResultInfo,
  type LiveTokenResponse,
} from "@/lib/live/types";

import { LiveFramePickerModal } from "./live-frame-picker-modal";
import { LiveResultOverlay } from "./live-result-overlay";
import { LiveStripPreview } from "./live-strip-preview";
import {
  useLiveConnection,
  type PhotoStreamReader,
} from "./use-live-connection";
import { useLiveOrigin, useLiveQr } from "./use-live-qr";

type SessionPhase =
  | "idle"
  | "countdown"
  | "capturing"
  | "waiting"
  | "composing"
  | "saving";

type ToastState = {
  id: number;
  message: string;
  type: ToastType;
  duration: number;
};

type ActiveHostRound = {
  round: number;
  frameId: number;
  hostImage?: StoredPhoto;
  guestImage?: StoredPhoto;
  completed: boolean;
};

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFBF3]";
const BTN_PRIMARY = `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#BF3131] px-4 py-2.5 text-sm font-semibold text-[#FEF3E2] shadow-[2px_2px_0_#7A1C1C] transition hover:-translate-y-0.5 hover:bg-[#A02828] active:translate-y-0 disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none ${FOCUS_RING}`;
const BTN_SECONDARY = `inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-[#BF3131]/30 bg-[#FFFBF3] px-3.5 py-2 text-xs font-semibold text-[#BF3131] transition hover:border-[#BF3131] hover:bg-[#FEF3E2] disabled:pointer-events-none disabled:opacity-50 ${FOCUS_RING}`;

const STATUS_LABEL: Record<string, { text: string; dot: string }> = {
  loading: { text: "Menyiapkan…", dot: "bg-[#C98A2B]" },
  connecting: { text: "Menyambungkan…", dot: "bg-[#C98A2B]" },
  connected: { text: "Terhubung", dot: "bg-[#3E8E63]" },
  reconnecting: { text: "Menyambung ulang…", dot: "bg-[#C98A2B]" },
  disconnected: { text: "Terputus", dot: "bg-[#BF3131]" },
  error: { text: "Gagal tersambung", dot: "bg-[#BF3131]" },
};

export function LiveRoomClient({
  code,
  initialFrameId,
  expiresAt,
  frames,
}: {
  code: string;
  initialFrameId: number | null;
  expiresAt: string;
  frames: LiveFrame[];
}) {
  const router = useRouter();
  const [frameId, setFrameId] = useState<number | null>(initialFrameId);
  const [phase, setPhase] = useState<SessionPhase>("idle");
  const [countdown, setCountdown] = useState<number | null>(null);
  const [completedRounds, setCompletedRounds] = useState(0);
  const [slotPhotos, setSlotPhotos] = useState<Array<StoredPhoto | null>>([]);
  const [result, setResult] = useState<LiveResultInfo | null>(null);
  const [resultOpen, setResultOpen] = useState(false);
  const [resultPreviewUrl, setResultPreviewUrl] = useState<string | null>(null);
  const [resultSaveError, setResultSaveError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [savingFrame, setSavingFrame] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [captureClickBusy, setCaptureClickBusy] = useState(false);

  const frameIdRef = useRef<number | null>(initialFrameId);
  const framesRef = useRef(frames);
  const completedRoundsRef = useRef(0);
  const phaseRef = useRef<SessionPhase>("idle");
  const photosRef = useRef<Array<StoredPhoto | null>>([]);
  const resultRef = useRef<LiveResultInfo | null>(null);
  const resultPreviewUrlRef = useRef<string | null>(null);
  const hostTokenRef = useRef<string | null>(null);
  const activeRoundRef = useRef<ActiveHostRound | null>(null);
  const guestRoundRef = useRef<number | null>(null);
  const hostTimeoutRef = useRef<number | null>(null);
  const countdownIntervalRef = useRef<number | null>(null);
  const countdownTimeoutRef = useRef<number | null>(null);
  const countdownResolveRef = useRef<((finished: boolean) => void) | null>(null);
  const toastIdRef = useRef(0);

  const tokenHandlerRef = useRef<(data: LiveTokenResponse) => void>(() => {});
  const controlHandlerRef = useRef<
    (message: LiveControlMessage, senderIdentity: string) => void
  >(() => {});
  const guestPhotoHandlerRef = useRef<
    (reader: PhotoStreamReader, senderIdentity: string) => void
  >(() => {});
  const partnerLeftHandlerRef = useRef<() => void>(() => {});
  const partnerActiveHandlerRef = useRef<() => void>(() => {});
  const connectedHandlerRef = useRef<() => void>(() => {});

  const connection = useLiveConnection(code, {
    onToken: (data) => tokenHandlerRef.current(data),
    onControlMessage: (message, sender) =>
      controlHandlerRef.current(message, sender),
    onGuestPhoto: (reader, sender) =>
      guestPhotoHandlerRef.current(reader, sender),
    onPartnerLeft: () => partnerLeftHandlerRef.current(),
    onPartnerActive: () => partnerActiveHandlerRef.current(),
    onConnected: () => connectedHandlerRef.current(),
  });
  const {
    roomRef,
    roleRef,
    status,
    statusDetail,
    role,
    partnerPresent,
    partnerName,
    remoteHasVideo,
    camOn,
    micOn,
    cameraError,
    micError,
    audioBlocked,
    busyMedia,
    localVideoRef,
    remoteVideoRef,
    remoteAudioRef,
    toggleCamera,
    toggleMic,
    enableAudio,
    retry,
  } = connection;

  const origin = useLiveOrigin();
  const inviteUrl = origin ? `${origin}/live/${code}` : "";
  const currentFrame = frames.find((frame) => frame.id === frameId) ?? null;
  const inviteQr = useLiveQr(role === "host" && inviteUrl ? inviteUrl : null);
  const isHost = role === "host";
  const isGuest = role === "guest";
  const busy = phase !== "idle";
  const mediaNotice = cameraError ?? micError;
  const statusMeta = STATUS_LABEL[status] ?? STATUS_LABEL.loading;
  const maxRounds = currentFrame?.pairCount ?? 0;

  // ---------------------------------------------------------------------------
  // Helper sinkronisasi state <-> ref
  // ---------------------------------------------------------------------------
  function showToast(message: string, type: ToastType = "info", duration = 3400) {
    toastIdRef.current += 1;
    setToast({ id: toastIdRef.current, message, type, duration });
  }

  function updatePhase(next: SessionPhase) {
    phaseRef.current = next;
    setPhase(next);
  }

  function updateFrameId(next: number | null) {
    frameIdRef.current = next;
    setFrameId(next);
  }

  function updateCompletedRounds(next: number) {
    completedRoundsRef.current = next;
    setCompletedRounds(next);
  }

  function updateResult(next: LiveResultInfo | null) {
    resultRef.current = next;
    setResult(next);
  }

  function findFrame(id: number | null): LiveFrame | null {
    if (id === null) return null;
    return framesRef.current.find((frame) => frame.id === id) ?? null;
  }

  function setSlotPhoto(index: number, photo: StoredPhoto) {
    const existing = photosRef.current[index];
    if (existing) URL.revokeObjectURL(existing.objectUrl);
    const next = [...photosRef.current];
    while (next.length <= index) next.push(null);
    next[index] = photo;
    photosRef.current = next;
    setSlotPhotos(next);
  }

  function removeSlotPhoto(index: number) {
    const existing = photosRef.current[index];
    if (!existing) return;
    URL.revokeObjectURL(existing.objectUrl);
    const next = [...photosRef.current];
    next[index] = null;
    photosRef.current = next;
    setSlotPhotos(next);
  }

  function clearAllPhotos() {
    for (const photo of photosRef.current) {
      if (photo) URL.revokeObjectURL(photo.objectUrl);
    }
    photosRef.current = [];
    setSlotPhotos([]);
  }

  function setResultPreview(url: string | null) {
    if (resultPreviewUrlRef.current && resultPreviewUrlRef.current !== url) {
      URL.revokeObjectURL(resultPreviewUrlRef.current);
    }
    resultPreviewUrlRef.current = url;
    setResultPreviewUrl(url);
  }

  // ---------------------------------------------------------------------------
  // Countdown & timeout
  // ---------------------------------------------------------------------------
  function clearCountdownTimers() {
    if (countdownIntervalRef.current !== null) {
      window.clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    if (countdownTimeoutRef.current !== null) {
      window.clearTimeout(countdownTimeoutRef.current);
      countdownTimeoutRef.current = null;
    }
  }

  function cancelCountdown() {
    clearCountdownTimers();
    const resolve = countdownResolveRef.current;
    countdownResolveRef.current = null;
    if (resolve) resolve(false);
    setCountdown(null);
  }

  function runCountdown(durationMs: number): Promise<boolean> {
    cancelCountdown();
    return new Promise<boolean>((resolve) => {
      countdownResolveRef.current = resolve;
      const endAt = Date.now() + durationMs;
      updatePhase("countdown");
      setCountdown(Math.max(1, Math.ceil(durationMs / 1000)));
      countdownIntervalRef.current = window.setInterval(() => {
        const remaining = Math.max(0, endAt - Date.now());
        setCountdown(Math.ceil(remaining / 1000));
      }, 80);
      countdownTimeoutRef.current = window.setTimeout(() => {
        if (countdownIntervalRef.current !== null) {
          window.clearInterval(countdownIntervalRef.current);
          countdownIntervalRef.current = null;
        }
        countdownTimeoutRef.current = null;
        countdownResolveRef.current = null;
        setCountdown(0);
        resolve(true);
      }, durationMs);
    });
  }

  function clearHostTimeout() {
    if (hostTimeoutRef.current !== null) {
      window.clearTimeout(hostTimeoutRef.current);
      hostTimeoutRef.current = null;
    }
  }

  // ---------------------------------------------------------------------------
  // Sinyal kontrol LiveKit
  // ---------------------------------------------------------------------------
  async function publishControl(message: LiveControlMessage): Promise<boolean> {
    return publishControlMessage(roomRef.current, LIVE_CONTROL_TOPIC, message);
  }

  function broadcastState() {
    void publishControl({
      type: "state",
      frameId: frameIdRef.current,
      completedRounds: completedRoundsRef.current,
      result: resultRef.current,
    });
  }

  // ---------------------------------------------------------------------------
  // Finalisasi hasil (host)
  // ---------------------------------------------------------------------------
  async function finalizeStrip(frame: LiveFrame) {
    if (phaseRef.current === "composing" || phaseRef.current === "saving") return;
    updatePhase("composing");
    setCountdown(null);
    let previewUrl: string | null = null;
    try {
      const photos = frame.slots.map(
        (_, index) => photosRef.current[index]?.image ?? null,
      );
      const composed = await composeLiveStrip(frame, photos);
      previewUrl = URL.createObjectURL(composed.blob);
      updatePhase("saving");
      const saved = await saveLiveResult({
        code,
        hostToken: hostTokenRef.current ?? "",
        frame,
        width: composed.width,
        height: composed.height,
        blob: composed.blob,
      });
      setResultPreview(previewUrl);
      previewUrl = null;
      updateResult(saved);
      setResultSaveError(null);
      updatePhase("idle");
      setResultOpen(true);
      void publishControl({ type: "result", result: saved });
    } catch (error) {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      updatePhase("idle");
      const message =
        error instanceof Error ? error.message : "Gagal menyimpan hasil live.";
      setResultSaveError(message);
      showToast(
        `Hasil gagal disimpan: ${message} Tekan "Coba simpan hasil".`,
        "error",
        4600,
      );
    }
  }

  // ---------------------------------------------------------------------------
  // Putaran host
  // ---------------------------------------------------------------------------
  function cancelHostRound(
    round: number,
    message: string | null,
    options?: { broadcast?: boolean },
  ) {
    const active = activeRoundRef.current;
    if (!active || active.round !== round) return;
    activeRoundRef.current = null;
    clearHostTimeout();
    cancelCountdown();
    setCountdown(null);
    const base = (round - 1) * 2;
    removeSlotPhoto(base);
    removeSlotPhoto(base + 1);
    updatePhase("idle");
    if (options?.broadcast !== false) {
      void publishControl({
        type: "capture_cancel",
        round,
        message: message ?? "Putaran dibatalkan host.",
      });
    }
    if (message) showToast(message, "error", 4400);
  }

  function completeHostRound(active: ActiveHostRound) {
    if (
      active.completed ||
      activeRoundRef.current !== active ||
      !active.hostImage ||
      !active.guestImage
    ) {
      return;
    }
    const frame = findFrame(active.frameId);
    if (!frame) {
      cancelHostRound(active.round, "Frame tidak ditemukan. Pilih frame lagi.");
      return;
    }
    active.completed = true;
    activeRoundRef.current = null;
    clearHostTimeout();
    updateCompletedRounds(active.round);
    updatePhase("idle");
    setCountdown(null);
    void publishControl({ type: "round_complete", round: active.round });
    if (active.round >= frame.pairCount) {
      void finalizeStrip(frame);
    } else {
      showToast(
        `Putaran ${active.round} selesai. Siap untuk putaran ${active.round + 1}.`,
        "success",
        2600,
      );
    }
  }

  async function startHostRound() {
    if (roleRef.current !== "host" || captureClickBusy) return;
    if (activeRoundRef.current || phaseRef.current !== "idle") return;
    const frame = findFrame(frameIdRef.current);
    if (!frame) {
      showToast("Pilih frame live terlebih dahulu.", "warning");
      return;
    }
    if (!partnerPresent) {
      showToast("Tunggu tamu bergabung sebelum menjepret.", "warning");
      return;
    }
    if (!camOn) {
      showToast("Nyalakan kamera dulu sebelum menjepret.", "warning");
      return;
    }
    if (!remoteHasVideo) {
      showToast(
        "Kamera tamu belum menyala. Tunggu tamu menyalakan kameranya.",
        "warning",
      );
      return;
    }
    if (resultRef.current) {
      showToast("Sesi ini sudah punya hasil. Mulai sesi baru untuk foto lagi.", "info");
      return;
    }
    const round = completedRoundsRef.current + 1;
    if (round > frame.pairCount) {
      showToast("Semua slot frame sudah terisi.", "info");
      return;
    }

    setCaptureClickBusy(true);
    try {
      const active: ActiveHostRound = {
        round,
        frameId: frame.id,
        completed: false,
      };
      activeRoundRef.current = active;
      updatePhase("countdown");
      const sent = await publishControl({
        type: "capture_start",
        round,
        frameId: frame.id,
        countdownMs: COUNTDOWN_MS,
      });
      if (activeRoundRef.current !== active) return;
      if (!sent) {
        activeRoundRef.current = null;
        updatePhase("idle");
        showToast("Gagal mengirim sinyal jepret ke tamu. Coba lagi.", "error");
        return;
      }
      hostTimeoutRef.current = window.setTimeout(() => {
        if (activeRoundRef.current?.round === round) {
          cancelHostRound(
            round,
            "Tamu tidak mengirim foto tepat waktu. Putaran diulang.",
          );
        }
      }, ROUND_TIMEOUT_MS);

      const finished = await runCountdown(COUNTDOWN_MS);
      if (!finished || activeRoundRef.current !== active) return;
      updatePhase("capturing");

      let blob: Blob;
      try {
        const video = localVideoRef.current;
        if (!video) throw new Error("Pratinjau kamera belum siap.");
        blob = await captureVideoFrame(video);
      } catch (error) {
        if (activeRoundRef.current === active) {
          cancelHostRound(
            round,
            error instanceof Error
              ? error.message
              : "Kamera gagal mengambil foto.",
          );
        }
        return;
      }
      if (activeRoundRef.current !== active) return;

      let stored: StoredPhoto;
      try {
        stored = await loadStoredPhoto(blob);
      } catch {
        if (activeRoundRef.current === active) {
          cancelHostRound(round, "Foto host tidak bisa diproses. Coba lagi.");
        }
        return;
      }
      if (activeRoundRef.current !== active) {
        URL.revokeObjectURL(stored.objectUrl);
        return;
      }
      active.hostImage = stored;
      setSlotPhoto(2 * (round - 1), stored);
      setCountdown(null);
      if (active.guestImage) {
        completeHostRound(active);
      } else {
        updatePhase("waiting");
      }
    } finally {
      setCaptureClickBusy(false);
    }
  }

  async function handleGuestPhoto(
    reader: PhotoStreamReader,
    senderIdentity: string,
  ) {
    if (roleRef.current !== "host" || senderIdentity !== `guest-${code}`) return;
    const active = activeRoundRef.current;
    if (!active) return;
    const attrRound = Number(reader.info.attributes?.round);
    if (Number.isInteger(attrRound) && attrRound > 0 && attrRound !== active.round) {
      return;
    }

    let stored: StoredPhoto;
    try {
      const bytes = combinePhotoChunks(await reader.readAll());
      stored = await loadStoredPhoto(
        uint8ToBlob(bytes, "image/jpeg"),
      );
    } catch {
      if (activeRoundRef.current === active) {
        cancelHostRound(
          active.round,
          "Foto dari tamu gagal diterima. Putaran diulang.",
        );
      }
      return;
    }
    if (
      activeRoundRef.current !== active ||
      active.completed ||
      active.guestImage
    ) {
      URL.revokeObjectURL(stored.objectUrl);
      return;
    }
    active.guestImage = stored;
    setSlotPhoto(2 * (active.round - 1) + 1, stored);
    if (active.hostImage) completeHostRound(active);
  }

  // ---------------------------------------------------------------------------
  // Putaran tamu
  // ---------------------------------------------------------------------------
  async function startGuestRound(
    round: number,
    frameIdFromMessage: number,
    countdownMs: number,
  ) {
    const room = roomRef.current;
    if (!room || roleRef.current !== "guest") return;
    if (guestRoundRef.current !== null) {
      if (guestRoundRef.current !== round) {
        void publishControl({
          type: "capture_failed",
          round,
          message: "Tamu masih memproses putaran sebelumnya.",
        });
      }
      return;
    }
    const frame = findFrame(frameIdFromMessage);
    if (!frame) {
      void publishControl({
        type: "capture_failed",
        round,
        message: "Frame belum tersinkron di perangkat tamu.",
      });
      return;
    }
    if (frameIdRef.current !== frame.id) updateFrameId(frame.id);
    guestRoundRef.current = round;

    const finished = await runCountdown(
      countdownMs > 0 ? countdownMs : COUNTDOWN_MS,
    );
    if (!finished || guestRoundRef.current !== round) return;
    updatePhase("capturing");

    let blob: Blob;
    try {
      const video = localVideoRef.current;
      if (!video) throw new Error("Pratinjau kamera belum siap.");
      if (!camOn) throw new Error("Kamera sedang dimatikan.");
      blob = await captureVideoFrame(video);
    } catch (error) {
      if (guestRoundRef.current !== round) return;
      guestRoundRef.current = null;
      setCountdown(null);
      updatePhase("idle");
      const message =
        error instanceof Error ? error.message : "Kamera gagal mengambil foto.";
      showToast(`Gagal mengambil foto: ${message}`, "error", 4400);
      void publishControl({ type: "capture_failed", round, message });
      return;
    }
    if (guestRoundRef.current !== round) return;
    setCountdown(null);
    updatePhase("waiting");

    try {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      await room.localParticipant.sendBytes(bytes, {
        topic: LIVE_PHOTO_TOPIC,
        attributes: { round: String(round), frameId: String(frame.id) },
        mimeType: "image/jpeg",
        compress: false,
      });
    } catch {
      if (guestRoundRef.current !== round) return;
      guestRoundRef.current = null;
      updatePhase("idle");
      showToast("Foto gagal dikirim ke host. Coba lagi.", "error", 4400);
      void publishControl({
        type: "capture_failed",
        round,
        message: "Foto gagal dikirim ke host.",
      });
    }
  }

  async function handleControlMessage(
    message: LiveControlMessage,
    senderIdentity: string,
  ) {
    const currentRole = roleRef.current;
    if (!currentRole) return;
    const expectedSender =
      currentRole === "host" ? `guest-${code}` : `host-${code}`;
    if (senderIdentity !== expectedSender) return;

    if (currentRole === "host") {
      if (message.type === "capture_failed") {
        const active = activeRoundRef.current;
        if (active && active.round === message.round) {
          cancelHostRound(
            active.round,
            `Tamu gagal mengambil foto: ${message.message}`,
            { broadcast: false },
          );
        }
      }
      return;
    }

    switch (message.type) {
      case "state": {
        // `state` adalah resync penuh dari host (saat host tersambung atau
        // tamu baru aktif), jadi hentikan putaran tamu yang mungkin masih
        // berjalan karena host sudah memulai dari state bersih.
        guestRoundRef.current = null;
        cancelCountdown();
        updatePhase("idle");
        setCountdown(null);
        if (typeof message.frameId === "number" && findFrame(message.frameId)) {
          updateFrameId(message.frameId);
        }
        if (typeof message.completedRounds === "number") {
          updateCompletedRounds(
            Math.max(0, Math.floor(message.completedRounds)),
          );
        }
        const syncedResult = message.result ?? null;
        updateResult(syncedResult);
        setResultOpen(Boolean(syncedResult));
        break;
      }
      case "frame": {
        if (typeof message.frameId === "number" && findFrame(message.frameId)) {
          updateFrameId(message.frameId);
        }
        break;
      }
      case "capture_start": {
        if (
          typeof message.round !== "number" ||
          typeof message.frameId !== "number"
        ) {
          return;
        }
        if (
          message.frameId !== frameIdRef.current &&
          findFrame(message.frameId)
        ) {
          updateFrameId(message.frameId);
        }
        void startGuestRound(
          message.round,
          message.frameId,
          typeof message.countdownMs === "number"
            ? message.countdownMs
            : COUNTDOWN_MS,
        );
        break;
      }
      case "capture_cancel": {
        if (guestRoundRef.current === message.round) {
          guestRoundRef.current = null;
          cancelCountdown();
          updatePhase("idle");
          setCountdown(null);
          showToast(
            message.message || "Putaran dibatalkan host.",
            "warning",
            4200,
          );
        }
        break;
      }
      case "round_complete": {
        if (
          guestRoundRef.current === message.round ||
          message.round === completedRoundsRef.current + 1
        ) {
          if (message.round > completedRoundsRef.current) {
            updateCompletedRounds(message.round);
          }
          if (guestRoundRef.current === message.round) {
            guestRoundRef.current = null;
          }
          cancelCountdown();
          updatePhase("idle");
          setCountdown(null);
          showToast(`Putaran ${message.round} selesai!`, "success", 2400);
        }
        break;
      }
      case "result": {
        guestRoundRef.current = null;
        cancelCountdown();
        updatePhase("idle");
        setCountdown(null);
        updateResult(message.result);
        setResultOpen(true);
        break;
      }
      case "reset": {
        guestRoundRef.current = null;
        cancelCountdown();
        updatePhase("idle");
        setCountdown(null);
        updateCompletedRounds(0);
        updateResult(null);
        setResultOpen(false);
        showToast("Host memulai sesi baru.", "info", 2800);
        break;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Aksi host & util
  // ---------------------------------------------------------------------------
  async function handleSelectFrame(frame: LiveFrame) {
    if (roleRef.current !== "host" || savingFrame) return;
    if (activeRoundRef.current || phaseRef.current !== "idle") {
      setPickerOpen(false);
      showToast("Tunggu proses jepretan selesai sebelum mengganti frame.", "warning");
      return;
    }
    if (completedRoundsRef.current > 0) {
      setPickerOpen(false);
      showToast(
        'Frame hanya bisa diganti sebelum jepretan pertama. Tekan "Reset sesi" dulu.',
        "warning",
        4200,
      );
      return;
    }
    if (frame.id === frameIdRef.current) {
      setPickerOpen(false);
      return;
    }
    setSavingFrame(true);
    try {
      const response = await fetch(`/api/live/rooms/${encodeURIComponent(code)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hostToken: hostTokenRef.current, frameId: frame.id }),
      });
      const data = (await response.json().catch(() => null)) as {
        success?: boolean;
        message?: string;
      } | null;
      if (!response.ok || !data?.success) {
        throw new Error(data?.message ?? "Gagal menyimpan pilihan frame.");
      }
      updateFrameId(frame.id);
      const delivered = await publishControl({ type: "frame", frameId: frame.id });
      setPickerOpen(false);
      showToast(
        delivered
          ? `Frame "${frame.name}" dipilih.`
          : `Frame "${frame.name}" tersimpan, tapi tamu belum menerima pembaruan.`,
        delivered ? "success" : "warning",
        3200,
      );
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Gagal menyimpan pilihan frame.",
        "error",
        4200,
      );
    } finally {
      setSavingFrame(false);
    }
  }

  function handleResetSession(confirmFirst = true) {
    if (roleRef.current !== "host") return;
    if (resultRef.current) {
      showToast(
        "Kode room ini sudah dipakai untuk satu sesi. Buat room baru untuk sesi berikutnya.",
        "info",
        4200,
      );
      return;
    }
    if (
      activeRoundRef.current ||
      phaseRef.current === "composing" ||
      phaseRef.current === "saving"
    ) {
      showToast("Tunggu proses selesai sebelum memulai sesi baru.", "warning");
      return;
    }
    if (
      confirmFirst &&
      !window.confirm(
        "Mulai sesi baru? Semua foto di sesi ini akan dihapus dan tamu ikut direset.",
      )
    ) {
      return;
    }
    activeRoundRef.current = null;
    guestRoundRef.current = null;
    clearHostTimeout();
    cancelCountdown();
    setCountdown(null);
    clearAllPhotos();
    updateCompletedRounds(0);
    updatePhase("idle");
    setResultPreview(null);
    updateResult(null);
    setResultOpen(false);
    setResultSaveError(null);
    void publishControl({ type: "reset" });
  }

  function handleStartNewRoom() {
    // Kode room sudah terkunci setelah hasil tersimpan; sesi berikutnya
    // harus memakai kode baru.
    try {
      window.localStorage.removeItem(`${HOST_TOKEN_PREFIX}${code}`);
    } catch {
      // localStorage bisa diblokir; abaikan.
    }
    router.push("/live");
  }

  function handleRetryConnection() {
    const active = activeRoundRef.current;
    if (active) {
      const base = (active.round - 1) * 2;
      removeSlotPhoto(base);
      removeSlotPhoto(base + 1);
    }
    activeRoundRef.current = null;
    guestRoundRef.current = null;
    clearHostTimeout();
    cancelCountdown();
    setCountdown(null);
    updatePhase("idle");
    retry();
  }

  async function copyInviteLink() {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setInviteCopied(true);
      window.setTimeout(() => setInviteCopied(false), 2200);
    } catch {
      showToast("Gagal menyalin link. Salin manual dari kolom link.", "warning");
    }
  }

  // ---------------------------------------------------------------------------
  // Efek & sinkronisasi handler ke hook
  // ---------------------------------------------------------------------------
  useEffect(() => {
    try {
      hostTokenRef.current = window.localStorage.getItem(
        `${HOST_TOKEN_PREFIX}${code}`,
      );
    } catch {
      hostTokenRef.current = null;
    }
  }, [code]);

  useEffect(() => {
    return () => {
      clearCountdownTimers();
      if (hostTimeoutRef.current !== null) {
        window.clearTimeout(hostTimeoutRef.current);
        hostTimeoutRef.current = null;
      }
      const resolve = countdownResolveRef.current;
      countdownResolveRef.current = null;
      if (resolve) resolve(false);
      for (const photo of photosRef.current) {
        if (photo) URL.revokeObjectURL(photo.objectUrl);
      }
      photosRef.current = [];
      if (resultPreviewUrlRef.current) {
        URL.revokeObjectURL(resultPreviewUrlRef.current);
        resultPreviewUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    tokenHandlerRef.current = (data) => {
      if (data.room.frameId !== frameIdRef.current) {
        updateFrameId(data.room.frameId);
      }
    };
    controlHandlerRef.current = handleControlMessage;
    guestPhotoHandlerRef.current = handleGuestPhoto;
    partnerActiveHandlerRef.current = () => {
      if (roleRef.current !== "host") return;
      const active = activeRoundRef.current;
      if (active) {
        cancelHostRound(
          active.round,
          "Koneksi tamu tersambung ulang. Putaran diulang.",
          { broadcast: false },
        );
      }
      broadcastState();
    };
    connectedHandlerRef.current = () => {
      if (roleRef.current === "host") broadcastState();
    };
    partnerLeftHandlerRef.current = () => {
      if (roleRef.current === "host") {
        const active = activeRoundRef.current;
        if (active) {
          cancelHostRound(
            active.round,
            "Tamu terputus. Putaran diulang setelah tamu kembali.",
            { broadcast: false },
          );
        }
      } else if (
        roleRef.current === "guest" &&
        (guestRoundRef.current !== null || phaseRef.current !== "idle")
      ) {
        guestRoundRef.current = null;
        cancelCountdown();
        updatePhase("idle");
        setCountdown(null);
        showToast("Host terputus. Menunggu host kembali…", "warning", 4200);
      }
    };
  });

  // ---------------------------------------------------------------------------
  // Render: belum ada role (loading / error awal)
  // ---------------------------------------------------------------------------
  if (!role) {
    return (
      <div className="mx-auto flex min-h-[70vh] max-w-xl flex-col items-center justify-center px-4 py-12 text-center">
        <div className="w-full rounded-2xl border border-[#BF3131]/15 bg-[#FFFBF3] p-6 shadow-[0_24px_60px_-40px_rgba(42,10,10,0.55)] sm:p-8">
          {status === "error" ? (
            <>
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FBEAE7] text-[#BF3131]">
                <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 8v5M12 16.2v.2" />
                </svg>
              </span>
              <h1 className="mt-4 text-xl font-extrabold tracking-[-0.03em] text-[#2A0A0A]">
                Belum bisa masuk ke room
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[#5B3A32]">
                {statusDetail}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <button type="button" onClick={handleRetryConnection} className={BTN_PRIMARY}>
                  Coba lagi
                </button>
                <Link href="/live" className={BTN_SECONDARY}>
                  Kembali
                </Link>
              </div>
            </>
          ) : (
            <>
              <div className="mx-auto h-10 w-10 animate-spin rounded-full border-[3px] border-[#BF3131]/20 border-t-[#BF3131]" />
              <h1 className="mt-4 text-lg font-bold text-[#2A0A0A]">
                Menyiapkan live photobooth…
              </h1>
              <p className="mt-2 text-sm text-[#7A5A50]">{statusDetail}</p>
              <p className="mt-4 text-xs text-[#7A5A50]">
                Room <span className="font-bold tracking-[0.12em] text-[#BF3131]">{code}</span>
              </p>
            </>
          )}
        </div>
      </div>
    );
  }

  const connectionBlocked =
    status === "error" || status === "disconnected" || status === "connecting";
  const canStartCapture =
    isHost &&
    status === "connected" &&
    partnerPresent &&
    camOn &&
    remoteHasVideo &&
    !busy &&
    !captureClickBusy &&
    Boolean(currentFrame) &&
    completedRounds < maxRounds &&
    !result;
  const captureLabel = result
    ? "Sesi selesai — lihat hasil"
    : !currentFrame
      ? "Frame belum tersedia"
      : completedRounds >= maxRounds
        ? phase === "composing" || phase === "saving"
          ? "Menyusun photostrip…"
          : "Semua slot sudah terisi"
        : phase === "countdown"
          ? "Hitung mundur…"
          : phase === "capturing"
            ? "Mengambil foto…"
            : phase === "waiting"
              ? "Menunggu foto tamu…"
              : !partnerPresent
                ? "Menunggu tamu bergabung"
                : !camOn
                  ? "Nyalakan kamera dulu"
                  : !remoteHasVideo
                    ? "Menunggu kamera tamu menyala"
                    : `Jepret putaran ${completedRounds + 1} dari ${maxRounds}`;
  const showRetrySave =
    isHost &&
    Boolean(currentFrame) &&
    completedRounds >= maxRounds &&
    maxRounds > 0 &&
    !result &&
    phase === "idle" &&
    Boolean(resultSaveError);
  const roundForOverlay = Math.min(completedRounds + 1, Math.max(maxRounds, 1));

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 pt-5 sm:px-6 sm:pt-7 lg:px-8">
      {toast ? (
        <BoothToast
          key={toast.id}
          message={toast.message}
          type={toast.type}
          duration={toast.duration}
          onDone={() => setToast(null)}
        />
      ) : null}

      {/* Header room */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#BF3131]/20 pb-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#BF3131]">
            Live Photobooth
          </p>
          <h1 className="mt-1 flex flex-wrap items-center gap-2 text-2xl font-extrabold tracking-[-0.03em] text-[#2A0A0A] sm:text-3xl">
            Room <span className="tracking-[0.12em] text-[#BF3131]">{code}</span>
            <span className="rounded-full border border-[#BF3131]/20 bg-[#FFFBF3] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A5A50]">
              {isHost ? "Kamu host" : "Kamu tamu"}
            </span>
          </h1>
          <p className="mt-1.5 text-xs text-[#7A5A50]">
            Berlaku sampai {formatLiveDateTime(expiresAt)} ·{" "}
            {isHost
              ? "Kamu yang memilih frame dan memulai jepretan."
              : "Host yang memilih frame dan memulai jepretan. Ikuti hitung mundurnya, ya!"}
          </p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BF3131]/15 bg-[#FFFBF3] px-3 py-1.5 text-[11px] font-semibold text-[#5B3A32]">
            <span className={`h-2 w-2 rounded-full ${statusMeta.dot}`} />
            {statusMeta.text}
          </span>
          {audioBlocked && status === "connected" ? (
            <button type="button" onClick={() => void enableAudio()} className={BTN_SECONDARY}>
              Aktifkan suara
            </button>
          ) : null}
        </div>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        {/* Kolom panggilan video & kontrol */}
        <section className="min-w-0 space-y-4" aria-label="Panggilan video live">
          <div className="relative overflow-hidden rounded-2xl border border-[#2A0A0A]/15 bg-[#1B0D0B] p-2 shadow-[0_24px_48px_-34px_rgba(42,10,10,0.9)] sm:p-3">
            <div className="grid gap-2 sm:grid-cols-2">
              {/* Video lokal */}
              <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-[#0F0706]">
                <video
                  ref={localVideoRef}
                  autoPlay
                  playsInline
                  muted
                  aria-label="Video kamera kamu"
                  className={`h-full w-full object-cover transition-opacity ${camOn ? "opacity-100" : "opacity-0"}`}
                  style={{ transform: "scaleX(-1)" }}
                />
                {!camOn ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-[#140908] px-4 text-center">
                    <span className="text-xs font-semibold text-[#FEF3E2]/90">
                      Kamera kamu mati
                    </span>
                    <span className="text-[11px] leading-relaxed text-[#FEF3E2]/55">
                      Nyalakan lewat tombol Kamera di bawah.
                    </span>
                  </div>
                ) : null}
                <span className="absolute left-2.5 top-2.5 rounded-full bg-[#2A0A0A]/75 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#FEF3E2] backdrop-blur-sm">
                  {isHost ? "Kamu · Host" : "Kamu · Tamu"}
                </span>
              </div>

              {/* Video partner */}
              <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-[#0F0706]">
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  muted
                  aria-label={`Video ${partnerName}`}
                  className={`h-full w-full object-cover ${remoteHasVideo ? "opacity-100" : "opacity-0"}`}
                />
                {!partnerPresent || !remoteHasVideo ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-[#140908] px-4 text-center">
                    <span className="text-xs font-semibold text-[#FEF3E2]/90">
                      {partnerPresent
                        ? `Kamera ${partnerName} mati`
                        : isHost
                          ? "Menunggu tamu bergabung…"
                          : "Menunggu host bergabung…"}
                    </span>
                    <span className="text-[11px] leading-relaxed text-[#FEF3E2]/55">
                      {partnerPresent
                        ? "Video akan muncul otomatis begitu dinyalakan."
                        : isHost
                          ? "Bagikan kode room atau link undangan ke pasanganmu."
                          : "Halaman akan tersambung otomatis saat host masuk."}
                    </span>
                  </div>
                ) : null}
                <span className="absolute left-2.5 top-2.5 rounded-full bg-[#2A0A0A]/75 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#FEF3E2] backdrop-blur-sm">
                  {partnerName}
                </span>
              </div>
            </div>
            <audio ref={remoteAudioRef} autoPlay className="hidden" />

            {/* Overlay hitung mundur */}
            {countdown !== null ? (
              <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#2A0A0A]/55 backdrop-blur-[1.5px]">
                <div className="flex flex-col items-center text-center">
                  <span className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#FEF3E2]/75">
                    Putaran {roundForOverlay} dari {Math.max(maxRounds, 1)}
                  </span>
                  <span className="mt-1 text-7xl font-extrabold leading-none tracking-[-0.05em] text-[#FEF3E2] drop-shadow-[0_6px_0_rgba(191,49,49,0.75)] sm:text-8xl">
                    {countdown > 0 ? countdown : "Jepret!"}
                  </span>
                  <span className="mt-3 text-xs text-[#FEF3E2]/75">
                    Senyum ke kamera — foto diambil bersamaan.
                  </span>
                </div>
              </div>
            ) : null}

            {/* Overlay koneksi */}
            {connectionBlocked ? (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#1B0D0B]/85 p-4 text-center backdrop-blur-sm">
                <div className="max-w-sm">
                  {status === "connecting" ? (
                    <div className="mx-auto h-9 w-9 animate-spin rounded-full border-[3px] border-[#FEF3E2]/20 border-t-[#FEF3E2]" />
                  ) : null}
                  <p className="mt-3 text-sm font-semibold text-[#FEF3E2]">
                    {status === "connecting"
                      ? "Menyambungkan video…"
                      : "Koneksi live terputus"}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#FEF3E2]/65">
                    {status === "connecting"
                      ? "Menyiapkan kamera dan saluran suara."
                      : statusDetail}
                  </p>
                  {status !== "connecting" ? (
                    <button
                      type="button"
                      onClick={handleRetryConnection}
                      className={`${BTN_PRIMARY} mt-4`}
                    >
                      Sambungkan ulang
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>

          {/* Peringatan media */}
          {mediaNotice ? (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-[#C98A2B]/30 bg-[#FBF0DC] px-3.5 py-2.5 text-xs leading-relaxed text-[#7A4A00]"
            >
              <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-[#C98A2B]" />
              <span>{mediaNotice}</span>
            </div>
          ) : null}

          {/* Kontrol media + aksi host */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void toggleCamera()}
              disabled={status !== "connected" || busyMedia !== null || busy}
              className={BTN_SECONDARY}
              aria-pressed={camOn}
            >
              {busyMedia === "cam" ? "Memproses…" : camOn ? "Kamera: Nyala" : "Kamera: Mati"}
            </button>
            <button
              type="button"
              onClick={() => void toggleMic()}
              disabled={status !== "connected" || busyMedia !== null || busy}
              className={BTN_SECONDARY}
              aria-pressed={micOn}
            >
              {busyMedia === "mic" ? "Memproses…" : micOn ? "Mikrofon: Nyala" : "Mikrofon: Mati"}
            </button>
            <span className="ml-auto hidden text-[11px] text-[#7A5A50] sm:inline">
              Video & suara lewat LiveKit
            </span>
          </div>

          {isHost ? (
            <div className="rounded-2xl border border-[#BF3131]/15 bg-[#FFFBF3] p-4 shadow-[0_18px_42px_-36px_rgba(42,10,10,0.6)] sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-extrabold tracking-[-0.02em] text-[#2A0A0A]">
                    Panel host
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#7A5A50]">
                    {!currentFrame
                      ? "Belum ada frame live yang bisa dipakai."
                      : completedRounds >= maxRounds
                        ? "Semua putaran selesai."
                        : `Putaran ${Math.min(completedRounds + 1, maxRounds)} dari ${maxRounds} · tiap putaran mengisi 2 slot (host lalu tamu).`}
                  </p>
                </div>
                {currentFrame ? (
                  <span className="rounded-full bg-[#FEF3E2] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A5A50]">
                    {formatLiveSlots(currentFrame.slots.length)}
                  </span>
                ) : null}
              </div>

              <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                <button
                  type="button"
                  onClick={() => void startHostRound()}
                  disabled={!canStartCapture}
                  className={`${BTN_PRIMARY} sm:min-w-[230px]`}
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.2l1-1.5h6.6l1 1.5h1.2A2.5 2.5 0 0 1 20 8.5v8A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5z" />
                    <circle cx="12" cy="12.5" r="3.2" />
                  </svg>
                  {captureLabel}
                </button>
                {showRetrySave ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (currentFrame) void finalizeStrip(currentFrame);
                    }}
                    className={BTN_PRIMARY}
                  >
                    Coba simpan hasil
                  </button>
                ) : null}
                {result ? (
                  <button type="button" onClick={() => setResultOpen(true)} className={BTN_SECONDARY}>
                    Lihat hasil
                  </button>
                ) : null}
                {!result && (completedRounds > 0 || phase !== "idle") ? (
                  <button
                    type="button"
                    onClick={() => handleResetSession(true)}
                    disabled={phase === "composing" || phase === "saving"}
                    className={BTN_SECONDARY}
                  >
                    Reset sesi
                  </button>
                ) : null}
              </div>
              {resultSaveError ? (
                <p className="mt-2.5 text-xs leading-relaxed text-[#BF3131]">
                  {resultSaveError}
                </p>
              ) : null}
              {!currentFrame ? (
                <p className="mt-3 rounded-lg border border-dashed border-[#BF3131]/25 bg-[#FEF3E2]/60 px-3 py-2.5 text-xs leading-relaxed text-[#7A5A50]">
                  Tambahkan frame gratis dengan jumlah slot genap (2, 4, 6, …) di
                  panel admin agar bisa dipakai live.
                </p>
              ) : null}
            </div>
          ) : (
            <div className="rounded-2xl border border-[#BF3131]/15 bg-[#FFFBF3] p-4 shadow-[0_18px_42px_-36px_rgba(42,10,10,0.6)] sm:p-5">
              <h2 className="text-base font-extrabold tracking-[-0.02em] text-[#2A0A0A]">
                Status tamu
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#5B3A32]">
                {result
                  ? "Photostrip kalian sudah jadi! Buka hasilnya untuk mengunduh atau membagikan link/QR."
                  : phase === "countdown"
                    ? "Bersiap! Foto akan diambil tepat saat hitung mundur selesai."
                    : phase === "capturing"
                      ? "Mengambil foto…"
                      : phase === "waiting"
                        ? "Foto sudah terkirim. Menunggu host menyelesaikan putaran ini…"
                        : maxRounds > 0 && completedRounds >= maxRounds
                          ? "Semua putaran selesai. Menunggu host menyusun photostrip…"
                          : partnerPresent
                            ? "Kamu sudah terhubung dengan host. Tunggu host memulai jepretan berikutnya."
                            : "Menunggu host bergabung ke room…"}
              </p>
              {result ? (
                <button
                  type="button"
                  onClick={() => setResultOpen(true)}
                  className={`${BTN_PRIMARY} mt-4`}
                >
                  Lihat hasil
                </button>
              ) : null}
              <div className="mt-3 grid gap-1.5 text-xs text-[#7A5A50]">
                <p>• Kamu tidak perlu menekan tombol jepret — cukup ikuti hitung mundur.</p>
                <p>• Pastikan kamera & mikrofon menyala dan izin browser sudah diberikan.</p>
                <p>• Hasil photostrip bisa diunduh dan dibagikan selama 7 hari.</p>
              </div>
            </div>
          )}
        </section>

        {/* Sidebar: frame & undangan */}
        <aside className="space-y-4 lg:sticky lg:top-4">
          <div className="rounded-2xl border border-[#BF3131]/15 bg-[#FFFBF3] p-4 shadow-[0_18px_42px_-36px_rgba(42,10,10,0.6)]">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#BF3131]">
                  Frame live
                </p>
                <h2 className="mt-0.5 text-base font-extrabold tracking-[-0.02em] text-[#2A0A0A]">
                  {currentFrame ? currentFrame.name : "Belum dipilih"}
                </h2>
                {currentFrame ? (
                  <p className="mt-0.5 text-[11px] text-[#7A5A50]">
                    {formatLiveSlots(currentFrame.slots.length)} ·{" "}
                    {completedRounds}/{currentFrame.pairCount} putaran selesai
                  </p>
                ) : null}
              </div>
              {isHost ? (
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  disabled={!frames.length || busy || savingFrame}
                  className={BTN_SECONDARY}
                >
                  {currentFrame ? "Ganti frame" : "Pilih frame"}
                </button>
              ) : null}
            </div>

            <div className="mt-3">
              {currentFrame ? (
                <LiveStripPreview
                  frame={currentFrame}
                  photos={isHost ? slotPhotos : []}
                  className="max-h-[46vh]"
                />
              ) : (
                <div className="flex aspect-[3/4] items-center justify-center rounded-lg border border-dashed border-[#BF3131]/25 bg-[#FEF3E2]/60 px-4 text-center text-xs leading-relaxed text-[#7A5A50]">
                  {isHost
                    ? "Pilih frame gratis dengan slot genap untuk memulai."
                    : "Host belum memilih frame. Tunggu sebentar, ya."}
                </div>
              )}
            </div>
            {isHost && currentFrame ? (
              <p className="mt-2.5 text-[11px] leading-relaxed text-[#7A5A50]">
                Slot merah = foto host (kamu), slot gelap = foto tamu. Frame
                hanya bisa diganti sebelum jepretan pertama.
              </p>
            ) : null}
            {isGuest ? (
              <p className="mt-2.5 text-[11px] leading-relaxed text-[#7A5A50]">
                Frame dipilih oleh host. Kamu akan otomatis mengikuti frame yang
                sama saat host menggantinya.
              </p>
            ) : null}
          </div>

          {isHost ? (
            <div className="rounded-2xl border border-[#BF3131]/15 bg-[#FFFBF3] p-4 shadow-[0_18px_42px_-36px_rgba(42,10,10,0.6)]">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#BF3131]">
                Undang tamu
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#7A5A50]">
                Bagikan kode <span className="font-bold tracking-[0.12em] text-[#2A0A0A]">{code}</span> atau link
                berikut. Tamu langsung masuk ke panggilan video tanpa ruang tunggu.
              </p>
              <div className="mt-3 flex items-center gap-2">
                <input
                  readOnly
                  value={inviteUrl}
                  onFocus={(event) => event.currentTarget.select()}
                  aria-label="Link undangan tamu"
                  className="min-h-10 min-w-0 flex-1 rounded-lg border border-[#BF3131]/20 bg-[#FFFBF3] px-3 text-xs text-[#2A0A0A] outline-none focus:border-[#BF3131]"
                />
                <button
                  type="button"
                  onClick={() => void copyInviteLink()}
                  className={`inline-flex min-h-10 shrink-0 items-center rounded-lg bg-[#2A0A0A] px-3 text-xs font-semibold text-[#FEF3E2] transition hover:bg-[#4A1A1A] ${FOCUS_RING}`}
                >
                  {inviteCopied ? "Tersalin!" : "Salin"}
                </button>
              </div>
              {inviteQr ? (
                <div className="mt-3 flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={inviteQr}
                    alt="QR Code link undangan live"
                    className="h-24 w-24 shrink-0 rounded-lg border border-[#BF3131]/15 bg-[#FFFBF3] p-1"
                  />
                  <p className="text-[11px] leading-relaxed text-[#7A5A50]">
                    Scan QR dari HP untuk membuka room live di perangkat kedua.
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}

          {result?.expiresAt ? (
            <div className="rounded-2xl border border-[#BF3131]/15 bg-[#FEF3E2]/70 p-4 text-xs leading-relaxed text-[#5B3A32]">
              Hasil sesi ini bisa dibuka sampai{" "}
              <span className="font-semibold text-[#2A0A0A]">
                {formatLiveDateTime(result.expiresAt)}
              </span>
              .
            </div>
          ) : null}
        </aside>
      </div>

      {pickerOpen && isHost ? (
        <LiveFramePickerModal
          frames={frames}
          currentFrameId={frameId}
          saving={savingFrame}
          onSelect={(frame) => void handleSelectFrame(frame)}
          onClose={() => {
            if (!savingFrame) setPickerOpen(false);
          }}
        />
      ) : null}

      {result && resultOpen && role ? (
        <LiveResultOverlay
          result={result}
          previewUrl={isHost ? resultPreviewUrl : null}
          isHost={isHost}
          onClose={() => setResultOpen(false)}
          onNewSession={isHost ? handleStartNewRoom : undefined}
        />
      ) : null}
    </div>
  );
}
