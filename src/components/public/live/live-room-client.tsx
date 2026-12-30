"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { BoothToast, type ToastType } from "@/components/public/booth/booth-toast";
import { StripEditor } from "@/components/public/booth/strip-editor";
import { StripFilterOverlay } from "@/components/public/booth/strip-filter-overlay";
import { useFaceAr } from "@/components/public/booth/use-face-ar";
import { BusyOverlay } from "@/components/public/loading-overlay";
import type { BoothBackground } from "@/lib/backgrounds/types";
import {
  ORIGINAL_BACKGROUND_ID,
  backgroundLabel,
  isBackgroundActive,
} from "@/lib/booth/backgrounds";
import {
  stripFilterCss,
  type StripFilterValue,
  type StripOverlay,
} from "@/lib/booth/decorate";
import type { FaceArEffectValue } from "@/lib/booth/face-ar";
import { loadImage } from "@/lib/frames/image";
import {
  COUNTDOWN_MS,
  GUEST_TOKEN_PREFIX,
  HOST_TOKEN_PREFIX,
  ROUND_TIMEOUT_MS,
  blobToDataUrl,
  combinePhotoChunks,
  dataUrlToBlob,
  loadStoredPhoto,
  publishControlMessage,
  saveLiveResult,
  uint8ToBlob,
  type StoredPhoto,
} from "@/lib/live/client-helpers";
import {
  captureVideoFrame,
  composeLiveSlotPhoto,
  composeLiveStrip,
  getDefaultLiveSlotLayout,
  getLiveSlotPersonAspect,
} from "@/lib/live/compose";
import { formatLiveDateTime, formatLiveSlots } from "@/lib/live/links";
import {
  LIVE_BTN_ON_DARK,
  LIVE_BTN_PRIMARY,
  LIVE_BTN_QUIET,
  LIVE_BTN_SECONDARY,
  LIVE_CARD,
  LIVE_EYEBROW,
  LIVE_FOCUS_RING,
} from "@/lib/live/styles";
import {
  LIVE_CONTROL_TOPIC,
  LIVE_PHOTO_TOPIC,
  LIVE_SLOT_TOPIC,
  type LiveControlMessage,
  type LiveFrame,
  type LiveResultInfo,
  type LiveSlotLayoutMode,
  type LiveTokenResponse,
} from "@/lib/live/types";

import { LiveCameraEffectsPanel } from "./live-camera-effects";
import { LiveFramePickerModal } from "./live-frame-picker-modal";
import { LiveResultOverlay } from "./live-result-overlay";
import { LiveStripPreview } from "./live-strip-preview";
import {
  useLiveConnection,
  type PhotoStreamReader,
} from "./use-live-connection";
import { useLiveOutgoingVideo } from "./use-live-outgoing-video";
import { useLiveOrigin, useLiveQr } from "./use-live-qr";
import { useLiveRealtimeBackground } from "./use-live-realtime-background";

type SessionPhase =
  | "idle"
  | "countdown"
  | "capturing"
  | "waiting"
  | "processing"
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
  /** Data URL foto host mentah (sudah filter) sebelum latar & kolase. */
  hostRaw?: string;
  /** Data URL foto tamu mentah (sudah filter) sebelum latar & kolase. */
  guestRaw?: string;
  finalizing?: boolean;
  completed: boolean;
};

/** Foto mentah host + tamu untuk satu slot, dipakai ulang saat ganti latar. */
type RawSlotSources = {
  host: string;
  guest: string;
};

const FOCUS_RING = LIVE_FOCUS_RING;
const BTN_PRIMARY = LIVE_BTN_PRIMARY;
const BTN_SECONDARY = LIVE_BTN_SECONDARY;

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
  backgrounds,
}: {
  code: string;
  initialFrameId: number | null;
  expiresAt: string;
  frames: LiveFrame[];
  backgrounds: BoothBackground[];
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
  const [editorBase, setEditorBase] = useState<{
    dataUrl: string;
    width: number;
    height: number;
  } | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [hasPendingResult, setHasPendingResult] = useState(false);
  const [cameraFilter, setCameraFilter] = useState<StripFilterValue>("none");
  const [faceEffect, setFaceEffect] = useState<FaceArEffectValue>("none");
  const [slotLayout, setSlotLayout] = useState<LiveSlotLayoutMode>(() => {
    const initialFrame = frames.find((frame) => frame.id === initialFrameId);
    return getDefaultLiveSlotLayout(initialFrame?.slots[0]);
  });
  const [pickerOpen, setPickerOpen] = useState(false);
  const [savingFrame, setSavingFrame] = useState(false);
  const [backgroundId, setBackgroundId] = useState<string>(
    ORIGINAL_BACKGROUND_ID,
  );
  const [backgroundBusy, setBackgroundBusy] = useState(false);
  const [backgroundSlow, setBackgroundSlow] = useState(false);
  const [backgroundProgress, setBackgroundProgress] = useState<{
    percent: number;
    text: string;
  } | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [captureClickBusy, setCaptureClickBusy] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [roomClosedByHost, setRoomClosedByHost] = useState(false);

  const frameIdRef = useRef<number | null>(initialFrameId);
  const localCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const localArCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const remoteCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const backgroundIdRef = useRef<string>(ORIGINAL_BACKGROUND_ID);
  const backgroundVersionRef = useRef(0);
  const slotRawSourcesRef = useRef<Array<RawSlotSources | null>>([]);
  const framesRef = useRef(frames);
  const completedRoundsRef = useRef(0);
  const phaseRef = useRef<SessionPhase>("idle");
  const photosRef = useRef<Array<StoredPhoto | null>>([]);
  const resultRef = useRef<LiveResultInfo | null>(null);
  const resultPreviewUrlRef = useRef<string | null>(null);
  const pendingResultRef = useRef<{
    blob: Blob;
    width: number;
    height: number;
    frame: LiveFrame;
  } | null>(null);
  const cameraFilterRef = useRef<StripFilterValue>("none");
  const faceEffectRef = useRef<FaceArEffectValue>("none");
  const slotLayoutRef = useRef<LiveSlotLayoutMode>(slotLayout);
  const hostTokenRef = useRef<string | null>(null);
  const activeRoundRef = useRef<ActiveHostRound | null>(null);
  const guestRoundRef = useRef<number | null>(null);
  const hostTimeoutRef = useRef<number | null>(null);
  const countdownIntervalRef = useRef<number | null>(null);
  const countdownTimeoutRef = useRef<number | null>(null);
  const countdownResolveRef = useRef<((finished: boolean) => void) | null>(null);
  const toastIdRef = useRef(0);
  const leavingRef = useRef(false);
  const roomClosedRef = useRef(false);
  const roomClosedHandlerRef = useRef<() => void>(() => {});
  const roomStatusCheckRef = useRef(false);

  const tokenHandlerRef = useRef<(data: LiveTokenResponse) => void>(() => {});
  const controlHandlerRef = useRef<
    (message: LiveControlMessage, senderIdentity: string) => void
  >(() => {});
  const guestPhotoHandlerRef = useRef<
    (reader: PhotoStreamReader, senderIdentity: string) => void
  >(() => {});
  const slotPhotoHandlerRef = useRef<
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
    onSlotPhoto: (reader, sender) =>
      slotPhotoHandlerRef.current(reader, sender),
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
    remoteMicOn,
    localSpeaking,
    remoteSpeaking,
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
    disconnect,
    retry,
    setOutgoingCameraTrack,
  } = connection;

  const origin = useLiveOrigin();
  const inviteUrl = origin ? `${origin}/live/${code}` : "";
  const currentFrame = frames.find((frame) => frame.id === frameId) ?? null;
  const targetSlotIndex = currentFrame
    ? Math.min(completedRounds, Math.max(currentFrame.slots.length - 1, 0))
    : 0;
  const previewAspect = getLiveSlotPersonAspect(
    currentFrame?.slots[targetSlotIndex],
    slotLayout,
  );
  const inviteQr = useLiveQr(role === "host" && inviteUrl ? inviteUrl : null);
  const isHost = role === "host";
  const isGuest = role === "guest";
  const busy = phase !== "idle";
  const mediaNotice = cameraError ?? micError;
  const statusMeta = STATUS_LABEL[status] ?? STATUS_LABEL.loading;
  const maxRounds = currentFrame?.roundCount ?? 0;
  const realtimeBackground = useLiveRealtimeBackground({
    videoRef: localVideoRef,
    canvasRef: localCanvasRef,
    backgroundId,
    backgrounds,
    enabled: camOn,
    aspect: previewAspect,
  });
  const remoteRealtimeBackground = useLiveRealtimeBackground({
    videoRef: remoteVideoRef,
    canvasRef: remoteCanvasRef,
    backgroundId,
    backgrounds,
    enabled: remoteHasVideo,
    aspect: previewAspect,
  });
  const faceTracking = useFaceAr({
    enabled: camOn,
    effect: faceEffect,
    videoRef: localVideoRef,
    overlayRef: localArCanvasRef,
    mirrored: true,
  });
  const filterCss =
    cameraFilter === "none" ? undefined : stripFilterCss(cameraFilter);
  const showRealtimeBackground =
    camOn && realtimeBackground.active && realtimeBackground.status === "ready";
  const showRemoteRealtimeBackground =
    remoteHasVideo &&
    remoteRealtimeBackground.active &&
    remoteRealtimeBackground.status === "ready";

  // Video yang dikirim ke pasangan diolah di kanvas: filter dan efek wajah
  // AR ikut terlihat di sisi pasangan.
  useLiveOutgoingVideo({
    enabled:
      camOn &&
      role !== null &&
      (status === "connected" || status === "reconnecting"),
    previewAspect,
    filter: cameraFilter,
    faceEffect,
    videoRef: localVideoRef,
    landmarksRef: faceTracking.landmarksRef,
    videoAspectRef: faceTracking.videoAspectRef,
    onTrack: (track) => {
      void setOutgoingCameraTrack(track);
    },
  });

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

  function setSlotRawSource(index: number, pair: RawSlotSources | null) {
    const next = [...slotRawSourcesRef.current];
    while (next.length <= index) next.push(null);
    next[index] = pair;
    slotRawSourcesRef.current = next;
  }

  function clearAllPhotos() {
    for (const photo of photosRef.current) {
      if (photo) URL.revokeObjectURL(photo.objectUrl);
    }
    photosRef.current = [];
    slotRawSourcesRef.current = [];
    setSlotPhotos([]);
  }

  // ---------------------------------------------------------------------------
  // Kirim foto gabungan slot ke tamu supaya pratinjau di tamu sama dengan host
  // ---------------------------------------------------------------------------
  async function sendSlotPhotoToGuest(
    round: number,
    frameId: number,
    blob: Blob,
  ): Promise<boolean> {
    const room = roomRef.current;
    if (!room || roleRef.current !== "host") return false;
    try {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      await room.localParticipant.sendBytes(bytes, {
        topic: LIVE_SLOT_TOPIC,
        attributes: { round: String(round), frameId: String(frameId) },
        mimeType: "image/jpeg",
        compress: false,
      });
      return true;
    } catch {
      return false;
    }
  }

  /** Kirim ulang semua foto slot yang sudah jadi (mis. tamu reconnect). */
  async function resendSlotPhotosToGuest() {
    if (roleRef.current !== "host") return;
    const frame = findFrame(frameIdRef.current);
    if (!frame) return;
    for (let index = 0; index < frame.slots.length; index += 1) {
      const photo = photosRef.current[index];
      if (!photo) continue;
      await sendSlotPhotoToGuest(index + 1, frame.id, photo.blob);
    }
  }

  function setResultPreview(url: string | null) {
    if (resultPreviewUrlRef.current && resultPreviewUrlRef.current !== url) {
      URL.revokeObjectURL(resultPreviewUrlRef.current);
    }
    resultPreviewUrlRef.current = url;
    setResultPreviewUrl(url);
  }

  // ---------------------------------------------------------------------------
  // Efek kamera (filter) & susunan foto milik peserta lokal/host
  // ---------------------------------------------------------------------------
  function updateCameraFilter(next: StripFilterValue) {
    cameraFilterRef.current = next;
    setCameraFilter(next);
  }

  function updateFaceEffect(next: FaceArEffectValue) {
    faceEffectRef.current = next;
    setFaceEffect(next);
  }

  function clearCameraEffects() {
    updateCameraFilter("none");
    updateFaceEffect("none");
  }

  function updateSlotLayout(next: LiveSlotLayoutMode) {
    slotLayoutRef.current = next;
    setSlotLayout(next);
  }

  function handleSelectSlotLayout(next: LiveSlotLayoutMode) {
    if (roleRef.current !== "host") return;
    if (next === slotLayoutRef.current) return;
    if (
      phaseRef.current !== "idle" ||
      activeRoundRef.current ||
      resultRef.current ||
      pendingResultRef.current
    ) {
      showToast(
        "Tunggu proses jepretan selesai sebelum mengubah susunan kamera.",
        "warning",
      );
      return;
    }
    updateSlotLayout(next);
    void publishControl({ type: "layout", layout: next });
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
      backgroundId: backgroundIdRef.current,
      layout: slotLayoutRef.current,
    });
  }

  /** Perbarui latar tanpa memproses ulang foto (dipakai tamu dari host). */
  function updateBackgroundState(nextBackgroundId: string) {
    if (nextBackgroundId === backgroundIdRef.current) return;
    backgroundIdRef.current = nextBackgroundId;
    setBackgroundId(nextBackgroundId);
  }

  // ---------------------------------------------------------------------------
  // Finalisasi hasil (host)
  // ---------------------------------------------------------------------------
  async function savePendingResult() {
    const pending = pendingResultRef.current;
    if (!pending) return;
    if (phaseRef.current === "composing" || phaseRef.current === "saving") {
      return;
    }
    updatePhase("saving");
    let previewUrl: string | null = null;
    try {
      previewUrl = URL.createObjectURL(pending.blob);
      const saved = await saveLiveResult({
        code,
        hostToken: hostTokenRef.current ?? "",
        frame: pending.frame,
        width: pending.width,
        height: pending.height,
        blob: pending.blob,
      });
      pendingResultRef.current = null;
      setHasPendingResult(false);
      setEditorBase(null);
      setEditorOpen(false);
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

  async function finalizeStrip(frame: LiveFrame) {
    if (phaseRef.current === "composing" || phaseRef.current === "saving") {
      return;
    }
    updatePhase("composing");
    setCountdown(null);
    try {
      const photos = frame.slots.map(
        (_, index) => photosRef.current[index]?.image ?? null,
      );
      const composed = await composeLiveStrip(frame, photos);
      pendingResultRef.current = {
        blob: composed.blob,
        width: composed.width,
        height: composed.height,
        frame,
      };
      setHasPendingResult(true);
      setResultSaveError(null);
      const dataUrl = await blobToDataUrl(composed.blob);
      setEditorBase({
        dataUrl,
        width: composed.width,
        height: composed.height,
      });
      updatePhase("idle");
      setEditorOpen(true);
    } catch (error) {
      updatePhase("idle");
      const message =
        error instanceof Error
          ? error.message
          : "Gagal menyiapkan hasil live.";
      setResultSaveError(message);
      showToast(`Hasil gagal disiapkan: ${message}`, "error", 4600);
    }
  }

  async function handleEditorApply(result: {
    image: string;
    overlays: StripOverlay[];
    filter: StripFilterValue;
  }) {
    const pending = pendingResultRef.current;
    if (!pending) {
      setEditorOpen(false);
      return;
    }
    try {
      const blob = await dataUrlToBlob(result.image);
      pendingResultRef.current = { ...pending, blob };
      setEditorBase({
        dataUrl: result.image,
        width: pending.width,
        height: pending.height,
      });
      setEditorOpen(false);
      await savePendingResult();
    } catch (error) {
      setEditorOpen(false);
      const message =
        error instanceof Error
          ? error.message
          : "Gagal memproses hasil edit.";
      setResultSaveError(message);
      showToast(`Gagal memproses hasil edit: ${message}`, "error", 4600);
    }
  }

  async function handleEditorSkip() {
    setEditorOpen(false);
    await savePendingResult();
  }

  // ---------------------------------------------------------------------------
  // Latar foto (AI) & kolase host + tamu per slot
  // ---------------------------------------------------------------------------
  /**
   * Gabungkan foto host + tamu untuk satu slot. Latar sudah dibakar ke tiap
   * foto saat dijepret dari kanvas pratinjau realtime, jadi tidak ada proses
   * AI lagi setelah jepretan.
   */
  async function buildSlotPhoto(input: {
    raw: RawSlotSources;
    frame: LiveFrame;
    slotIndex: number;
  }): Promise<StoredPhoto> {
    const { raw, frame, slotIndex } = input;
    const slot = frame.slots[slotIndex];
    if (!slot) throw new Error("Slot frame tidak ditemukan.");
    const [hostImage, guestImage] = await Promise.all([
      loadImage(raw.host),
      loadImage(raw.guest),
    ]);
    const combined = await composeLiveSlotPhoto(hostImage, guestImage, slot, {
      layout: slotLayoutRef.current,
    });
    return loadStoredPhoto(combined.blob);
  }

  async function handleSelectBackground(nextBackgroundId: string) {
    if (roleRef.current !== "host" || backgroundBusy) return;
    if (resultRef.current) return;
    if (phaseRef.current !== "idle" || activeRoundRef.current) return;
    if (nextBackgroundId === backgroundIdRef.current) return;
    const frame = findFrame(frameIdRef.current);
    if (!frame) {
      showToast("Pilih frame live dulu sebelum mengganti latar.", "warning");
      return;
    }
    if (
      completedRoundsRef.current > 0 ||
      slotRawSourcesRef.current.some(Boolean) ||
      pendingResultRef.current
    ) {
      showToast(
        'Latar hanya bisa diganti sebelum putaran pertama. Tekan "Reset sesi" untuk mengganti latar.',
        "warning",
        3600,
      );
      return;
    }

    backgroundIdRef.current = nextBackgroundId;
    setBackgroundId(nextBackgroundId);
    void publishControl({ type: "background", backgroundId: nextBackgroundId });

    const nextLabel = backgroundLabel(nextBackgroundId, backgrounds);
    showToast(
      isBackgroundActive(nextBackgroundId)
        ? `Latar ${nextLabel} dipilih. Tampil langsung di kamera.`
        : "Latar asli dipilih.",
      "info",
      3000,
    );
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
    setBackgroundBusy(false);
    setBackgroundProgress(null);
    setBackgroundSlow(false);
    const slotIndex = round - 1;
    removeSlotPhoto(slotIndex);
    setSlotRawSource(slotIndex, null);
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

  async function finishHostRound(active: ActiveHostRound) {
    if (
      active.completed ||
      active.finalizing ||
      activeRoundRef.current !== active ||
      !active.hostRaw ||
      !active.guestRaw
    ) {
      return;
    }
    const frame = findFrame(active.frameId);
    if (!frame) {
      cancelHostRound(active.round, "Frame tidak ditemukan. Pilih frame lagi.");
      return;
    }
    const slotIndex = active.round - 1;
    if (!frame.slots[slotIndex]) {
      cancelHostRound(active.round, "Slot frame tidak ditemukan.");
      return;
    }
    active.finalizing = true;
    clearHostTimeout();
    updatePhase("processing");

    const rawPair: RawSlotSources = {
      host: active.hostRaw,
      guest: active.guestRaw,
    };

    let photo: StoredPhoto;
    try {
      photo = await buildSlotPhoto({
        raw: rawPair,
        frame,
        slotIndex,
      });
    } catch (error) {
      if (activeRoundRef.current === active) {
        active.finalizing = false;
        cancelHostRound(
          active.round,
          error instanceof Error
            ? error.message
            : "Foto berdua gagal disusun. Putaran diulang.",
        );
      }
      return;
    }

    if (activeRoundRef.current !== active || active.completed) {
      URL.revokeObjectURL(photo.objectUrl);
      return;
    }

    setSlotRawSource(slotIndex, rawPair);
    setSlotPhoto(slotIndex, photo);
    active.completed = true;
    activeRoundRef.current = null;
    updateCompletedRounds(active.round);
    updatePhase("idle");
    setCountdown(null);
    const slotDelivered = await sendSlotPhotoToGuest(
      active.round,
      frame.id,
      photo.blob,
    );
    if (!slotDelivered && roleRef.current === "host") {
      showToast(
        "Foto tersimpan di host, tapi gagal dikirim ke tamu. Pratinjau tamu mungkin tertunda.",
        "warning",
        3600,
      );
    }
    void publishControl({ type: "round_complete", round: active.round });
    if (active.round >= frame.roundCount) {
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
    if (activeRoundRef.current || phaseRef.current !== "idle" || backgroundBusy) {
      return;
    }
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
    if (round > frame.roundCount) {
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
        layout: slotLayoutRef.current,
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
        const source =
          showRealtimeBackground && localCanvasRef.current
            ? localCanvasRef.current
            : video;
        blob = await captureVideoFrame(source, {
          filter: cameraFilterRef.current,
          faceEffect: faceEffectRef.current,
          faceLandmarks: faceTracking.landmarksRef.current,
          videoAspect:
            video.videoWidth > 0 && video.videoHeight > 0
              ? video.videoWidth / video.videoHeight
              : faceTracking.videoAspectRef.current,
          previewAspect: getLiveSlotPersonAspect(
            frame.slots[round - 1],
            slotLayoutRef.current,
          ),
        });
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

      let rawDataUrl: string;
      try {
        rawDataUrl = await blobToDataUrl(blob);
      } catch {
        if (activeRoundRef.current === active) {
          cancelHostRound(round, "Foto host tidak bisa diproses. Coba lagi.");
        }
        return;
      }
      if (activeRoundRef.current !== active) return;
      active.hostRaw = rawDataUrl;
      setCountdown(null);
      if (active.guestRaw) {
        await finishHostRound(active);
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

    let rawDataUrl: string;
    try {
      const bytes = combinePhotoChunks(await reader.readAll());
      rawDataUrl = await blobToDataUrl(uint8ToBlob(bytes, "image/jpeg"));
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
      active.guestRaw
    ) {
      return;
    }
    active.guestRaw = rawDataUrl;
    if (active.hostRaw) await finishHostRound(active);
  }

  async function handleSlotPhoto(
    reader: PhotoStreamReader,
    senderIdentity: string,
  ) {
    if (roleRef.current !== "guest" || senderIdentity !== `host-${code}`) return;
    const round = Number(reader.info.attributes?.round);
    if (!Number.isInteger(round) || round < 1) return;
    const attrFrameId = Number(reader.info.attributes?.frameId);
    if (
      Number.isInteger(attrFrameId) &&
      attrFrameId !== frameIdRef.current &&
      !findFrame(attrFrameId)
    ) {
      return;
    }
    try {
      const bytes = combinePhotoChunks(await reader.readAll());
      const blob = uint8ToBlob(bytes, "image/jpeg");
      const photo = await loadStoredPhoto(blob);
      if (roleRef.current !== "guest") {
        URL.revokeObjectURL(photo.objectUrl);
        return;
      }
      setSlotPhoto(round - 1, photo);
    } catch {
      // Pratinjau slot gagal diterima: biarkan host mengirim ulang saat resync.
    }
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
      const source =
        showRealtimeBackground && localCanvasRef.current
          ? localCanvasRef.current
          : video;
      const slotIndex = Math.min(
        Math.max(round - 1, 0),
        Math.max(frame.slots.length - 1, 0),
      );
      blob = await captureVideoFrame(source, {
        filter: cameraFilterRef.current,
        faceEffect: faceEffectRef.current,
        faceLandmarks: faceTracking.landmarksRef.current,
        videoAspect:
          video.videoWidth > 0 && video.videoHeight > 0
            ? video.videoWidth / video.videoHeight
            : faceTracking.videoAspectRef.current,
        previewAspect: getLiveSlotPersonAspect(
          frame.slots[slotIndex],
          slotLayoutRef.current,
        ),
      });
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
        if (typeof message.backgroundId === "string") {
          updateBackgroundState(message.backgroundId);
        }
        if (message.layout === "side" || message.layout === "stack") {
          updateSlotLayout(message.layout);
        }
        const syncedResult = message.result ?? null;
        if (
          (!message.completedRounds ||
            Math.floor(message.completedRounds) <= 0) &&
          !syncedResult
        ) {
          clearAllPhotos();
        }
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
      case "background": {
        if (typeof message.backgroundId === "string") {
          updateBackgroundState(message.backgroundId);
        }
        break;
      }
      case "layout": {
        if (message.layout === "side" || message.layout === "stack") {
          updateSlotLayout(message.layout);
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
        if (message.layout === "side" || message.layout === "stack") {
          updateSlotLayout(message.layout);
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
        updateBackgroundState(ORIGINAL_BACKGROUND_ID);
        updateCompletedRounds(0);
        clearAllPhotos();
        updateResult(null);
        setResultOpen(false);
        showToast("Host memulai sesi baru.", "info", 2800);
        break;
      }
      case "room_closed": {
        roomClosedHandlerRef.current();
        break;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Aksi host & util
  // ---------------------------------------------------------------------------
  async function handleSelectFrame(frame: LiveFrame) {
    if (roleRef.current !== "host" || savingFrame) return;
    if (backgroundBusy) {
      setPickerOpen(false);
      showToast("Tunggu proses latar selesai sebelum mengganti frame.", "warning");
      return;
    }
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
      backgroundBusy ||
      phaseRef.current !== "idle"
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
    backgroundVersionRef.current += 1;
    backgroundIdRef.current = ORIGINAL_BACKGROUND_ID;
    setBackgroundId(ORIGINAL_BACKGROUND_ID);
    setBackgroundBusy(false);
    setBackgroundProgress(null);
    setBackgroundSlow(false);
    clearAllPhotos();
    pendingResultRef.current = null;
    setHasPendingResult(false);
    setEditorBase(null);
    setEditorOpen(false);
    clearCameraEffects();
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
    leavingRef.current = true;
    try {
      window.localStorage.removeItem(`${HOST_TOKEN_PREFIX}${code}`);
      window.localStorage.removeItem(`${GUEST_TOKEN_PREFIX}${code}`);
    } catch {
      // localStorage bisa diblokir; abaikan.
    }
    router.replace("/live");
  }

  function checkGuestRoomStatus(showOpenNotice = false) {
    if (roleRef.current !== "guest" || roomClosedRef.current) return;
    if (roomStatusCheckRef.current) return;
    roomStatusCheckRef.current = true;
    void (async () => {
      let roomStillOpen = false;
      try {
        const response = await fetch(
          `/api/live/rooms/${encodeURIComponent(code)}`,
          { cache: "no-store" },
        );
        const data = (await response.json().catch(() => null)) as {
          status?: string;
        } | null;
        if (data?.status === "closed") {
          roomClosedHandlerRef.current();
          return;
        }
        roomStillOpen = data?.status === "open";
      } catch {
        roomStillOpen = true;
      } finally {
        roomStatusCheckRef.current = false;
      }
      if (showOpenNotice && roomStillOpen && !roomClosedRef.current) {
        showToast(
          "Host terputus. Menunggu host kembali…",
          "warning",
          4200,
        );
      }
    })();
  }

  async function handleConfirmLeave() {
    if (leavingRef.current) return;
    const closeRoom = roleRef.current === "host" && !resultRef.current;
    leavingRef.current = true;
    setLeaveConfirmOpen(false);
    setLeaving(true);
    try {
      activeRoundRef.current = null;
      guestRoundRef.current = null;
      clearHostTimeout();
      cancelCountdown();
      setCountdown(null);
      if (closeRoom) {
        const hostToken = hostTokenRef.current;
        await publishControl({ type: "room_closed" });
        if (hostToken) {
          try {
            await fetch(
              `/api/live/rooms/${encodeURIComponent(code)}/close`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ hostToken }),
                keepalive: true,
              },
            );
          } catch {
            // Best-effort: room tetap dibersihkan lewat TTL kedaluwarsa.
          }
        }
        try {
          window.localStorage.removeItem(`${HOST_TOKEN_PREFIX}${code}`);
          window.localStorage.removeItem(`${GUEST_TOKEN_PREFIX}${code}`);
        } catch {
          // abaikan
        }
      }
      disconnect();
      router.replace("/live");
    } finally {
      setLeaving(false);
    }
  }

  function handleConfirmClosedBack() {
    leavingRef.current = true;
    roomClosedRef.current = true;
    router.replace("/live");
  }

  function handleRetryConnection() {
    const active = activeRoundRef.current;
    if (active) {
      const slotIndex = active.round - 1;
      removeSlotPhoto(slotIndex);
      setSlotRawSource(slotIndex, null);
    }
    activeRoundRef.current = null;
    guestRoundRef.current = null;
    clearHostTimeout();
    cancelCountdown();
    setCountdown(null);
    backgroundVersionRef.current += 1;
    setBackgroundBusy(false);
    setBackgroundProgress(null);
    setBackgroundSlow(false);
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
    if (!backgroundBusy) return;
    const timer = window.setTimeout(() => setBackgroundSlow(true), 6000);
    return () => window.clearTimeout(timer);
  }, [backgroundBusy]);

  useEffect(() => {
    return () => {
      backgroundVersionRef.current += 1;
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
      slotRawSourcesRef.current = [];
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
    slotPhotoHandlerRef.current = handleSlotPhoto;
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
      void resendSlotPhotosToGuest();
    };
    connectedHandlerRef.current = () => {
      if (roleRef.current === "host") {
        broadcastState();
        void resendSlotPhotosToGuest();
      }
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
      } else if (roleRef.current === "guest") {
        const hadActiveRound =
          guestRoundRef.current !== null || phaseRef.current !== "idle";
        if (hadActiveRound) {
          guestRoundRef.current = null;
          cancelCountdown();
          updatePhase("idle");
          setCountdown(null);
        }
        // Bisa jadi host hanya terputus sebentar, atau sengaja menutup room.
        checkGuestRoomStatus(hadActiveRound);
      }
    };
    roomClosedHandlerRef.current = () => {
      if (roleRef.current !== "guest" || roomClosedRef.current) return;
      roomClosedRef.current = true;
      guestRoundRef.current = null;
      clearHostTimeout();
      cancelCountdown();
      setCountdown(null);
      updatePhase("idle");
      setLeaveConfirmOpen(false);
      setRoomClosedByHost(true);
      disconnect();
    };
  });

  // Cek status room saat koneksi tamu terputus (mis. room LiveKit dihapus
  // host setelah menutup room).
  useEffect(() => {
    if (status !== "disconnected") return;
    if (roomClosedRef.current) return;
    if (roleRef.current !== "guest") return;
    const timer = window.setTimeout(() => {
      if (roleRef.current === "guest" && !roomClosedRef.current) {
        checkGuestRoomStatus(false);
      }
    }, 250);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  // Tombol "Keluar" di header layout live.
  useEffect(() => {
    const onHeaderLeave = (event: Event) => {
      event.preventDefault();
      if (roomClosedRef.current) return;
      if (!roleRef.current) {
        leavingRef.current = true;
        router.replace("/live");
        return;
      }
      setLeaveConfirmOpen(true);
    };
    window.addEventListener("panoricam:live-leave", onHeaderLeave);
    return () =>
      window.removeEventListener("panoricam:live-leave", onHeaderLeave);
  }, [roomClosedRef, roleRef, router]);

  // Peringatan sebelum menutup tab / reload saat masih di dalam room.
  useEffect(() => {
    if (!role) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (leavingRef.current || roomClosedRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [role]);

  // Kalau host menutup tab dan mengonfirmasi keluar, tutup room lewat
  // beacon agar tamu langsung dikeluarkan. Best-effort.
  useEffect(() => {
    if (role !== "host") return;
    const onPageHide = () => {
      if (leavingRef.current || resultRef.current) return;
      const hostToken = hostTokenRef.current;
      if (!hostToken) return;
      try {
        const payload = new Blob([JSON.stringify({ hostToken })], {
          type: "application/json",
        });
        navigator.sendBeacon(
          `/api/live/rooms/${encodeURIComponent(code)}/close`,
          payload,
        );
      } catch {
        // abaikan; cleanup TTL tetap menutup room.
      }
    };
    window.addEventListener("pagehide", onPageHide);
    return () => window.removeEventListener("pagehide", onPageHide);
  }, [code, role]);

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
    !backgroundBusy &&
    !captureClickBusy &&
    Boolean(currentFrame) &&
    completedRounds < maxRounds &&
    !result;
  const captureLabel = result
    ? "Sesi selesai — lihat hasil"
    : !currentFrame
      ? "Frame belum tersedia"
      : hasPendingResult
        ? phase === "saving"
          ? "Menyimpan photostrip…"
          : "Photostrip siap disimpan"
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
                : phase === "processing"
                  ? "Memproses foto berdua…"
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
    !hasPendingResult &&
    phase === "idle" &&
    Boolean(resultSaveError);
  const roundForOverlay = Math.min(completedRounds + 1, Math.max(maxRounds, 1));
  const hostNeedsInviteFirst = isHost && !partnerPresent && !result;
  const inviteCardOrder = hostNeedsInviteFirst ? "order-4" : "order-7";
  const hostPanelOrder = hostNeedsInviteFirst ? "order-5" : "order-4";
  const frameCardOrder = hostNeedsInviteFirst ? "order-6" : "order-5";
  const effectsOrder = hostNeedsInviteFirst ? "order-7" : "order-6";

  return (
    <div className="mx-auto max-w-7xl px-4 pb-[max(4rem,env(safe-area-inset-bottom))] pt-3 sm:px-6 sm:pt-7 lg:px-8">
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
      <div className="border-b border-[#BF3131]/20 pb-3.5 sm:pb-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="hidden text-[10px] font-bold uppercase tracking-[0.2em] text-[#BF3131] sm:block">
              Live Photobooth
            </p>
            <h1 className="flex flex-wrap items-center gap-1.5 text-xl font-extrabold tracking-[-0.03em] text-[#2A0A0A] sm:mt-1 sm:gap-2 sm:text-3xl">
              Room <span className="tracking-[0.12em] text-[#BF3131]">{code}</span>
              <span className="rounded-full border border-[#BF3131]/20 bg-[#FFFBF3] px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-[#7A5A50] sm:px-2.5 sm:text-[10px] sm:tracking-[0.14em]">
                {isHost ? "Kamu host" : "Kamu tamu"}
              </span>
            </h1>
            <p className="mt-1 text-xs leading-snug text-[#7A5A50] sm:mt-1.5">
              Berlaku sampai {formatLiveDateTime(expiresAt)}
              <span className="hidden sm:inline">
                {" "}·{" "}
                {isHost
                  ? "Kamu yang memilih frame dan memulai jepretan."
                  : "Host yang memilih frame dan memulai jepretan. Ikuti hitung mundurnya, ya!"}
              </span>
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#BF3131]/15 bg-[#FFFBF3] px-2.5 py-1 text-[10px] font-semibold text-[#5B3A32] sm:px-3 sm:py-1.5 sm:text-[11px]">
            <span className={`h-2 w-2 rounded-full ${statusMeta.dot}`} />
            {statusMeta.text}
          </span>
        </div>
        {audioBlocked && status === "connected" ? (
          <div className="mt-3 flex sm:justify-end">
            <button
              type="button"
              onClick={() => void enableAudio()}
              className={`${BTN_SECONDARY} w-full sm:w-auto`}
            >
              Aktifkan suara
            </button>
          </div>
        ) : null}
      </div>

      <BusyOverlay show={savingFrame} label="Memuat frame…" />
      <BusyOverlay
        show={leaving}
        label={
          isHost && !result ? "Menutup room…" : "Keluar dari room…"
        }
      />
      <BusyOverlay
        show={
          phase === "processing" || phase === "composing" || phase === "saving"
        }
        label={
          phase === "saving"
            ? "Menyimpan photostrip…"
            : phase === "processing"
              ? "Memproses foto berdua…"
              : "Menyusun photostrip…"
        }
      />

      <div className="mt-4 grid gap-4 lg:mt-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-5">
        {/* Kolom panggilan video & kontrol */}
        <section
          className="contents lg:block lg:min-w-0 lg:space-y-4"
          aria-label="Panggilan video live"
        >
          <div className="relative order-1 overflow-hidden rounded-2xl border border-[#2A0A0A]/15 bg-[#1B0D0B] p-1.5 shadow-[0_24px_48px_-34px_rgba(42,10,10,0.9)] sm:p-3">
            <div
              className={
                slotLayout === "side"
                  ? "grid grid-cols-2 gap-1.5 sm:gap-2"
                  : "mx-auto grid w-full max-w-md grid-cols-1 gap-1.5 sm:gap-2"
              }
            >
              {/* Video lokal */}
              <div
                className={`relative overflow-hidden rounded-xl bg-[#0F0706] transition-shadow duration-150 ${
                  micOn && localSpeaking
                    ? "ring-2 ring-[#3E8E63] shadow-[0_0_18px_rgba(62,142,99,0.6)]"
                    : ""
                }`}
                style={{ aspectRatio: `${previewAspect}` }}
              >
                <video
                  ref={localVideoRef}
                  autoPlay
                  playsInline
                  muted
                  aria-label="Video kamera kamu"
                  className={`h-full w-full object-cover transition-opacity ${camOn ? "opacity-100" : "opacity-0"}`}
                  style={{
                    transform: "scaleX(-1)",
                    filter: showRealtimeBackground ? undefined : filterCss,
                  }}
                />
                {camOn && realtimeBackground.active ? (
                  <canvas
                    ref={localCanvasRef}
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 z-[1] h-full w-full transition-opacity duration-200 ${
                      realtimeBackground.status === "ready"
                        ? "opacity-100"
                        : "opacity-0"
                    }`}
                    style={{ filter: filterCss }}
                  />
                ) : null}
                {camOn ? (
                  <StripFilterOverlay
                    filter={cameraFilter}
                    className="z-[2]"
                  />
                ) : null}
                {camOn ? (
                  <canvas
                    ref={localArCanvasRef}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-[3] h-full w-full"
                  />
                ) : null}
                {camOn &&
                realtimeBackground.active &&
                realtimeBackground.status === "loading" ? (
                  <span className="pointer-events-none absolute bottom-1.5 left-1.5 z-20 inline-flex items-center gap-1 rounded-full bg-[#2A0A0A]/75 px-2 py-0.5 text-[9px] font-semibold text-[#FEF3E2] backdrop-blur-sm sm:bottom-2 sm:left-2.5 sm:gap-1.5 sm:text-[10px]">
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 animate-spin rounded-full border-2 border-[#FEF3E2]/30 border-t-[#FEF3E2] sm:h-2.5 sm:w-2.5"
                    />
                    Menyiapkan latar…
                  </span>
                ) : null}
                {!camOn ? (
                  <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-1 bg-[#140908] px-2 py-2 text-center sm:gap-1.5 sm:px-4">
                    <span className="text-[11px] font-semibold leading-tight text-[#FEF3E2]/90 sm:text-xs">
                      Kamera kamu mati
                    </span>
                    <span className="text-[10px] leading-snug text-[#FEF3E2]/55 sm:text-[11px] sm:leading-relaxed">
                      Nyalakan lewat ikon kamera di bawah.
                    </span>
                  </div>
                ) : null}
                <span className="absolute left-1.5 top-1.5 z-20 max-w-[calc(100%-0.75rem)] truncate rounded-full bg-[#2A0A0A]/75 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.1em] text-[#FEF3E2] backdrop-blur-sm sm:left-2.5 sm:top-2.5 sm:px-2.5 sm:py-1 sm:text-[10px] sm:tracking-[0.12em]">
                  {isHost ? "Kamu · Host" : "Kamu · Tamu"}
                </span>
                {micOn && localSpeaking ? (
                  <span className="absolute bottom-1.5 right-1.5 z-20 inline-flex items-center gap-1 rounded-full bg-[#3E8E63] px-2 py-0.5 text-[9px] font-semibold text-white shadow-[0_0_14px_rgba(62,142,99,0.75)] backdrop-blur-sm sm:bottom-2.5 sm:right-2.5 sm:gap-1.5 sm:px-2.5 sm:text-[10px]">
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 animate-pulse rounded-full bg-white"
                    />
                    Sedang bicara
                  </span>
                ) : !micOn ? (
                  <span className="absolute bottom-1.5 right-1.5 z-20 inline-flex items-center gap-1 rounded-full bg-[#BF3131]/85 px-2 py-0.5 text-[9px] font-semibold text-[#FEF3E2] backdrop-blur-sm sm:bottom-2.5 sm:right-2.5 sm:gap-1.5 sm:px-2.5 sm:text-[10px]">
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className="h-3 w-3 sm:h-3.5 sm:w-3.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="9" y="3" width="6" height="11" rx="3" />
                      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" />
                      <path d="M4 4l16 16" />
                    </svg>
                    Mikrofon mati
                  </span>
                ) : null}
              </div>

              {/* Video partner */}
              <div
                className={`relative overflow-hidden rounded-xl bg-[#0F0706] transition-shadow duration-150 ${
                  remoteMicOn && remoteSpeaking
                    ? "ring-2 ring-[#3E8E63] shadow-[0_0_18px_rgba(62,142,99,0.6)]"
                    : ""
                }`}
                style={{ aspectRatio: `${previewAspect}` }}
              >
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  muted
                  aria-label={`Video ${partnerName}`}
                  className={`h-full w-full object-cover ${remoteHasVideo ? "opacity-100" : "opacity-0"}`}
                  style={{ transform: "scaleX(-1)" }}
                />
                {remoteHasVideo && remoteRealtimeBackground.active ? (
                  <canvas
                    ref={remoteCanvasRef}
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 z-[1] h-full w-full transition-opacity duration-200 ${
                      showRemoteRealtimeBackground ? "opacity-100" : "opacity-0"
                    }`}
                  />
                ) : null}
                {!partnerPresent || !remoteHasVideo ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-[#140908] px-2 py-2 text-center sm:gap-1.5 sm:px-4">
                    <span className="text-[11px] font-semibold leading-tight text-[#FEF3E2]/90 sm:text-xs">
                      {partnerPresent
                        ? `Kamera ${partnerName} mati`
                        : isHost
                          ? "Menunggu tamu bergabung…"
                          : "Menunggu host bergabung…"}
                    </span>
                    <span className="text-[10px] leading-snug text-[#FEF3E2]/55 sm:text-[11px] sm:leading-relaxed">
                      {partnerPresent
                        ? "Video akan muncul otomatis begitu dinyalakan."
                        : isHost
                          ? "Bagikan kode room atau link undangan ke pasanganmu."
                          : "Halaman akan tersambung otomatis saat host masuk."}
                    </span>
                  </div>
                ) : null}
                <span className="absolute left-1.5 top-1.5 z-20 max-w-[calc(100%-0.75rem)] truncate rounded-full bg-[#2A0A0A]/75 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.1em] text-[#FEF3E2] backdrop-blur-sm sm:left-2.5 sm:top-2.5 sm:px-2.5 sm:py-1 sm:text-[10px] sm:tracking-[0.12em]">
                  {partnerName}
                </span>
                {partnerPresent && remoteMicOn && remoteSpeaking ? (
                  <span className="absolute bottom-1.5 right-1.5 z-20 inline-flex items-center gap-1 rounded-full bg-[#3E8E63] px-2 py-0.5 text-[9px] font-semibold text-white shadow-[0_0_14px_rgba(62,142,99,0.75)] backdrop-blur-sm sm:bottom-2.5 sm:right-2.5 sm:gap-1.5 sm:px-2.5 sm:text-[10px]">
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 animate-pulse rounded-full bg-white"
                    />
                    Sedang bicara
                  </span>
                ) : partnerPresent && !remoteMicOn ? (
                  <span className="absolute bottom-1.5 right-1.5 z-20 inline-flex items-center gap-1 rounded-full bg-[#BF3131]/85 px-2 py-0.5 text-[9px] font-semibold text-[#FEF3E2] backdrop-blur-sm sm:bottom-2.5 sm:right-2.5 sm:gap-1.5 sm:px-2.5 sm:text-[10px]">
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className="h-3 w-3 sm:h-3.5 sm:w-3.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="9" y="3" width="6" height="11" rx="3" />
                      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" />
                      <path d="M4 4l16 16" />
                    </svg>
                    Mikrofon mati
                  </span>
                ) : null}
              </div>
            </div>
            <audio ref={remoteAudioRef} autoPlay className="hidden" />

            {/* Overlay hitung mundur */}
            {countdown !== null ? (
              <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#2A0A0A]/55 p-3 backdrop-blur-[1.5px]">
                <div className="flex flex-col items-center text-center">
                  <span className="text-[9px] font-bold uppercase tracking-[0.22em] text-[#FEF3E2]/75 sm:text-[10px] sm:tracking-[0.24em]">
                    Putaran {roundForOverlay} dari {Math.max(maxRounds, 1)}
                  </span>
                  <span className="mt-1 text-6xl font-extrabold leading-none tracking-[-0.05em] text-[#FEF3E2] drop-shadow-[0_5px_0_rgba(191,49,49,0.75)] sm:text-8xl sm:drop-shadow-[0_6px_0_rgba(191,49,49,0.75)]">
                    {countdown > 0 ? countdown : "Jepret!"}
                  </span>
                  <span className="mt-2.5 text-[11px] leading-snug text-[#FEF3E2]/75 sm:mt-3 sm:text-xs">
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
              className="order-2 flex items-start gap-2.5 rounded-xl border border-[#C98A2B]/30 bg-[#FBF0DC] px-3.5 py-2.5 text-xs leading-relaxed text-[#7A4A00]"
            >
              <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-[#C98A2B]" />
              <span>{mediaNotice}</span>
            </div>
          ) : null}

          {/* Kontrol media + aksi host */}
          <div className="order-3 flex flex-wrap items-center gap-2.5 sm:gap-2">
            <button
              type="button"
              onClick={() => void toggleCamera()}
              disabled={status !== "connected" || busyMedia !== null || busy}
              aria-pressed={camOn}
              aria-label={camOn ? "Matikan kamera" : "Nyalakan kamera"}
              title={camOn ? "Matikan kamera" : "Nyalakan kamera"}
              className={`inline-flex h-11 w-11 items-center justify-center rounded-full border-2 transition disabled:pointer-events-none disabled:opacity-50 ${FOCUS_RING} ${
                camOn
                  ? "border-[#3E8E63]/35 bg-[#FFFBF3] text-[#2A0A0A] hover:bg-[#FEF3E2]"
                  : "border-[#BF3131]/45 bg-[#FBEAE7] text-[#BF3131] hover:bg-[#F7DDD8]"
              }`}
            >
              {busyMedia === "cam" ? (
                <span
                  aria-hidden="true"
                  className="h-5 w-5 animate-spin rounded-full border-2 border-[#2A0A0A]/20 border-t-[#2A0A0A]"
                />
              ) : (
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="3" y="6.5" width="12.5" height="11" rx="2.5" />
                  <path d="M15.5 10.5 19.8 8v8l-4.3-2.5" />
                  {!camOn ? <path d="M4 4l16 16" /> : null}
                </svg>
              )}
            </button>
            <button
              type="button"
              onClick={() => void toggleMic()}
              disabled={status !== "connected" || busyMedia !== null || busy}
              aria-pressed={micOn}
              aria-label={micOn ? "Matikan mikrofon" : "Nyalakan mikrofon"}
              title={micOn ? "Matikan mikrofon" : "Nyalakan mikrofon"}
              className={`inline-flex h-11 w-11 items-center justify-center rounded-full border-2 transition disabled:pointer-events-none disabled:opacity-50 ${FOCUS_RING} ${
                micOn
                  ? "border-[#3E8E63]/35 bg-[#FFFBF3] text-[#2A0A0A] hover:bg-[#FEF3E2]"
                  : "border-[#BF3131]/45 bg-[#FBEAE7] text-[#BF3131] hover:bg-[#F7DDD8]"
              }`}
            >
              {busyMedia === "mic" ? (
                <span
                  aria-hidden="true"
                  className="h-5 w-5 animate-spin rounded-full border-2 border-[#2A0A0A]/20 border-t-[#2A0A0A]"
                />
              ) : (
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="9" y="3" width="6" height="11" rx="3" />
                  <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" />
                  {!micOn ? <path d="M4 4l16 16" /> : null}
                </svg>
              )}
            </button>
            <span className="hidden text-[11px] text-[#7A5A50] sm:ml-auto sm:inline">
              Video &amp; suara lewat LiveKit
            </span>
          </div>

          <div className={effectsOrder}>
            <LiveCameraEffectsPanel
              filter={cameraFilter}
              onFilterChange={updateCameraFilter}
              faceAr={{
                effect: faceEffect,
                status: faceTracking.status,
                onChange: updateFaceEffect,
                onRetry: faceTracking.retry,
              }}
              background={
                isHost && currentFrame
                  ? {
                      backgrounds,
                      activeBackgroundId: backgroundId,
                      busy: backgroundBusy,
                      progress: backgroundProgress,
                      slow: backgroundSlow,
                      disabled: Boolean(result) || busy,
                      realtimeStatus: realtimeBackground.status,
                      onSelect: (nextBackgroundId) =>
                        void handleSelectBackground(nextBackgroundId),
                    }
                  : undefined
              }
            />
          </div>

          {isHost ? (
            <div
              className={`${hostPanelOrder} rounded-2xl border border-[#BF3131]/15 bg-[#FFFBF3] p-4 shadow-[0_18px_42px_-36px_rgba(42,10,10,0.6)] sm:p-5`}
            >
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
                        : `Putaran ${Math.min(completedRounds + 1, maxRounds)} dari ${maxRounds} · tiap putaran mengisi 1 slot berisi foto host dan tamu.`}
                  </p>
                </div>
                {currentFrame ? (
                  <span className="rounded-full bg-[#FEF3E2] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A5A50]">
                    {formatLiveSlots(currentFrame.slots.length)}
                  </span>
                ) : null}
              </div>

              <div className="mt-3 flex flex-col gap-2.5 rounded-xl border border-[#BF3131]/12 bg-[#FEF3E2]/60 px-3 py-2.5 sm:mt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-2">
                <div>
                  <p className="text-xs font-bold text-[#2A0A0A] sm:text-[11px]">
                    Susunan kamera
                  </p>
                  <p className="text-[10px] text-[#7A5A50]">
                    Berlaku untuk jepretan berikutnya.
                  </p>
                </div>
                <div
                  role="group"
                  aria-label="Susunan kamera"
                  className="inline-flex w-full rounded-lg border border-[#BF3131]/15 bg-[#FFFBF3] p-0.5 sm:w-auto"
                >
                  <button
                    type="button"
                    onClick={() => handleSelectSlotLayout("side")}
                    aria-pressed={slotLayout === "side"}
                    disabled={busy || backgroundBusy || Boolean(result)}
                    className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition disabled:pointer-events-none disabled:opacity-45 sm:min-h-8 sm:flex-none sm:text-[11px] ${FOCUS_RING} ${
                      slotLayout === "side"
                        ? "bg-[#BF3131] text-[#FEF3E2]"
                        : "text-[#7A5A50] hover:text-[#2A0A0A]"
                    }`}
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className="h-3.5 w-3.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                    >
                      <rect x="3" y="6" width="7" height="12" rx="1.5" />
                      <rect x="14" y="6" width="7" height="12" rx="1.5" />
                    </svg>
                    Sebelah
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectSlotLayout("stack")}
                    aria-pressed={slotLayout === "stack"}
                    disabled={busy || backgroundBusy || Boolean(result)}
                    className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition disabled:pointer-events-none disabled:opacity-45 sm:min-h-8 sm:flex-none sm:text-[11px] ${FOCUS_RING} ${
                      slotLayout === "stack"
                        ? "bg-[#BF3131] text-[#FEF3E2]"
                        : "text-[#7A5A50] hover:text-[#2A0A0A]"
                    }`}
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className="h-3.5 w-3.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                    >
                      <rect x="6" y="3" width="12" height="7" rx="1.5" />
                      <rect x="6" y="14" width="12" height="7" rx="1.5" />
                    </svg>
                    Atas bawah
                  </button>
                </div>
              </div>

              <div className="mt-3 flex flex-col gap-2 sm:mt-4 sm:flex-row sm:flex-wrap sm:items-center">
                <button
                  type="button"
                  onClick={() => void startHostRound()}
                  disabled={!canStartCapture}
                  className={`${BTN_PRIMARY} w-full sm:w-auto sm:min-w-[230px]`}
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.2l1-1.5h6.6l1 1.5h1.2A2.5 2.5 0 0 1 20 8.5v8A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5z" />
                    <circle cx="12" cy="12.5" r="3.2" />
                  </svg>
                  {captureLabel}
                </button>
                {hasPendingResult && !result && phase === "idle" ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setEditorOpen(true)}
                      disabled={!editorBase}
                      className={BTN_SECONDARY}
                    >
                      {resultSaveError ? "Hias & coba simpan" : "Hias photostrip"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void savePendingResult()}
                      className={BTN_PRIMARY}
                    >
                      {resultSaveError ? "Coba simpan hasil" : "Simpan tanpa hiasan"}
                    </button>
                  </>
                ) : null}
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
                {!result && (completedRounds > 0 || phase !== "idle" || hasPendingResult) ? (
                  <button
                    type="button"
                    onClick={() => handleResetSession(true)}
                    disabled={busy || backgroundBusy}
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
                  Tambahkan frame photostrip yang punya slot foto di panel
                  admin agar bisa dipakai live.
                </p>
              ) : null}
            </div>
          ) : (
            <div className="order-4 rounded-2xl border border-[#BF3131]/15 bg-[#FFFBF3] p-4 shadow-[0_18px_42px_-36px_rgba(42,10,10,0.6)] sm:p-5">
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
                  className={`${BTN_PRIMARY} mt-4 w-full sm:w-auto`}
                >
                  Lihat hasil
                </button>
              ) : null}
              <div className="mt-3 hidden gap-1.5 text-xs leading-relaxed text-[#7A5A50] sm:grid">
                <p>• Kamu tidak perlu menekan tombol jepret — cukup ikuti hitung mundur.</p>
                <p>• Pastikan kamera &amp; mikrofon menyala dan izin browser sudah diberikan.</p>
                <p>• Hasil photostrip bisa diunduh dan dibagikan selama 7 hari.</p>
              </div>
            </div>
          )}
        </section>

        {/* Sidebar: frame & undangan */}
        <aside className="contents lg:sticky lg:top-4 lg:flex lg:flex-col lg:gap-4">
          <div
            className={`${frameCardOrder} rounded-2xl border border-[#BF3131]/15 bg-[#FFFBF3] p-3.5 shadow-[0_18px_42px_-36px_rgba(42,10,10,0.6)] sm:p-4 lg:order-none`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#BF3131]">
                  Frame live
                </p>
                <h2 className="mt-0.5 break-words text-base font-extrabold tracking-[-0.02em] text-[#2A0A0A]">
                  {currentFrame ? currentFrame.name : "Belum dipilih"}
                </h2>
                {currentFrame ? (
                  <p className="mt-0.5 text-[11px] text-[#7A5A50]">
                    {formatLiveSlots(currentFrame.slots.length)} ·{" "}
                    {completedRounds}/{currentFrame.roundCount} putaran selesai
                  </p>
                ) : null}
              </div>
              {isHost ? (
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  disabled={!frames.length || busy || backgroundBusy || savingFrame}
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
                  photos={slotPhotos}
                  maxHeightVh={42}
                />
              ) : (
                <div className="flex aspect-[3/4] items-center justify-center rounded-lg border border-dashed border-[#BF3131]/25 bg-[#FEF3E2]/60 px-4 text-center text-xs leading-relaxed text-[#7A5A50]">
                  {isHost
                    ? "Pilih frame photostrip untuk memulai."
                    : "Host belum memilih frame. Tunggu sebentar, ya."}
                </div>
              )}
            </div>
            {isHost && currentFrame ? (
              <p className="mt-2.5 hidden text-[11px] leading-relaxed text-[#7A5A50] sm:block">
                Tiap slot berisi foto host dan tamu. Frame hanya bisa diganti
                sebelum jepretan pertama.
              </p>
            ) : null}
            {isGuest ? (
              <p className="mt-2.5 text-[11px] leading-relaxed text-[#7A5A50]">
                Frame &amp; susunan kamera diatur host. Kamu otomatis mengikuti
                pilihannya.
              </p>
            ) : null}
          </div>

          {isHost ? (
            <div
              className={`${inviteCardOrder} rounded-2xl border border-[#BF3131]/15 bg-[#FFFBF3] p-3.5 shadow-[0_18px_42px_-36px_rgba(42,10,10,0.6)] sm:p-4 lg:order-none`}
            >
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#BF3131]">
                Undang tamu
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#7A5A50]">
                Bagikan kode{" "}
                <span className="font-bold tracking-[0.12em] text-[#2A0A0A]">
                  {code}
                </span>{" "}
                atau link berikut. Tamu langsung masuk ke panggilan video.
              </p>
              <div className="mt-3 flex items-center gap-2">
                <input
                  readOnly
                  value={inviteUrl}
                  onFocus={(event) => event.currentTarget.select()}
                  aria-label="Link undangan tamu"
                  className="min-h-11 min-w-0 flex-1 rounded-lg border border-[#BF3131]/20 bg-[#FFFBF3] px-3 text-base text-[#2A0A0A] outline-none focus:border-[#BF3131] sm:min-h-10 sm:text-xs"
                />
                <button
                  type="button"
                  onClick={() => void copyInviteLink()}
                  className={`inline-flex min-h-11 shrink-0 items-center rounded-lg bg-[#2A0A0A] px-4 text-xs font-semibold text-[#FEF3E2] transition hover:bg-[#4A1A1A] sm:min-h-10 sm:px-3 ${FOCUS_RING}`}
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
            <div className="order-8 rounded-2xl border border-[#BF3131]/15 bg-[#FEF3E2]/70 p-3.5 text-xs leading-relaxed text-[#5B3A32] sm:p-4 lg:order-none">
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

      {editorOpen && editorBase && isHost ? (
        <StripEditor
          baseImage={editorBase.dataUrl}
          stickers={[]}
          showStickers={false}
          initialOverlays={[]}
          initialFilter="none"
          initialAspectRatio={editorBase.width / editorBase.height}
          eyebrow="Live Photobooth"
          title="Hias photostrip kalian"
          description="Tambahkan teks, filter, atau ganti latar foto. Tekan simpan untuk mengunci room dan membagikan hasil ke tamu."
          previewLabel="Pratinjau photostrip"
          applyLabel="Simpan photostrip"
          applyBusyLabel="Menyimpan…"
          skipLabel="Simpan tanpa dekorasi"
          backgrounds={backgrounds}
          activeBackgroundId={backgroundId}
          onSelectBackground={(nextBackgroundId) => {
            void handleSelectBackground(nextBackgroundId);
          }}
          backgroundBusy={backgroundBusy}
          backgroundProgress={backgroundProgress}
          backgroundSlow={backgroundSlow}
          onApply={(edited) => void handleEditorApply(edited)}
          onSkip={() => void handleEditorSkip()}
          onClose={() => setEditorOpen(false)}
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

      {leaveConfirmOpen ? (
        <div
          className="fixed inset-0 z-[88] flex items-center justify-center bg-[#2A0A0A]/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="leaveRoomTitle"
          onClick={(event) => {
            if (event.target === event.currentTarget && !leaving) {
              setLeaveConfirmOpen(false);
            }
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-[#BF3131]/15 bg-[#FFFBF3] p-5 shadow-[0_28px_70px_-30px_rgba(42,10,10,0.8)] sm:p-6">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FBEAE7] text-[#BF3131]">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M10 4H6.5A1.5 1.5 0 0 0 5 5.5v13A1.5 1.5 0 0 0 6.5 20H10" />
                <path d="M14.5 8.5 19 12l-4.5 3.5M9.5 12H18.5" />
              </svg>
            </span>
            <h2
              id="leaveRoomTitle"
              className="mt-3 text-lg font-extrabold tracking-[-0.02em] text-[#2A0A0A]"
            >
              {isHost && !result ? "Tutup room dan keluar?" : "Keluar dari room?"}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#5B3A32]">
              {isHost && !result
                ? "Room akan langsung ditutup untuk tamu dan panggilan video berakhir. Photostrip yang belum disimpan akan hilang dan kode room ini tidak bisa dipakai lagi."
                : isHost
                  ? "Kamu akan keluar dari panggilan. Sesi sudah selesai, jadi hasil photostrip tetap bisa diakses tamu lewat link hasil."
                  : "Kamera dan mikrofon akan dimatikan dan kamu keluar dari panggilan. Host tetap di room; kamu bisa bergabung lagi lewat link yang sama."}
            </p>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setLeaveConfirmOpen(false)}
                disabled={leaving}
                className={BTN_SECONDARY}
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmLeave()}
                disabled={leaving}
                className={BTN_PRIMARY}
              >
                {isHost && !result ? "Ya, tutup room" : "Ya, keluar"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {roomClosedByHost ? (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-[#2A0A0A]/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="roomClosedTitle"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[#BF3131]/15 bg-[#FFFBF3] p-6 text-center shadow-[0_28px_70px_-30px_rgba(42,10,10,0.8)]">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FBEAE7] text-[#BF3131]">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-6 w-6"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M10 4H6.5A1.5 1.5 0 0 0 5 5.5v13A1.5 1.5 0 0 0 6.5 20H10" />
                <path d="M14.5 8.5 19 12l-4.5 3.5M9.5 12H18.5" />
              </svg>
            </span>
            <h2
              id="roomClosedTitle"
              className="mt-3 text-lg font-extrabold tracking-[-0.02em] text-[#2A0A0A]"
            >
              Room ditutup oleh host
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#5B3A32]">
              Host sudah mengakhiri sesi live ini. Kamu bisa kembali ke halaman
              Live Photobooth untuk membuat room baru atau menunggu undangan
              berikutnya.
            </p>
            <button
              type="button"
              onClick={handleConfirmClosedBack}
              className={`${BTN_PRIMARY} mt-5 w-full`}
            >
              Kembali ke Live Photobooth
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
