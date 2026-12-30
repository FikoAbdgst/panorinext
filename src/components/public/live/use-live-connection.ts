"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  LocalVideoTrack,
  Room,
  RoomEvent,
  Track,
  createLocalVideoTrack,
} from "livekit-client";

import {
  CAMERA_OPTIONS,
  loadStoredGuestToken,
  resolveHostTokenFromUrl,
  storeGuestToken,
} from "@/lib/live/client-helpers";
import {
  LIVE_CONTROL_TOPIC,
  LIVE_PHOTO_TOPIC,
  LIVE_SLOT_TOPIC,
  type LiveControlMessage,
  type LiveRole,
  type LiveTokenResponse,
} from "@/lib/live/types";

export type ConnectionStatus =
  | "loading"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected"
  | "error";

export type PhotoStreamReader = {
  readAll: () => Promise<Uint8Array[]>;
  info: { attributes?: Record<string, string> };
};

export type MediaBusy = "cam" | "mic" | null;

export type LiveConnectionCallbacks = {
  onToken?: (tokenData: LiveTokenResponse) => void;
  onControlMessage?: (
    message: LiveControlMessage,
    senderIdentity: string,
  ) => void;
  onGuestPhoto?: (reader: PhotoStreamReader, senderIdentity: string) => void;
  /** Foto gabungan slot dari host (diterima tamu untuk pratinjau hasil). */
  onSlotPhoto?: (reader: PhotoStreamReader, senderIdentity: string) => void;
  onPartnerLeft?: () => void;
  onPartnerActive?: () => void;
  onConnected?: () => void;
};

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function useLiveConnection(
  code: string,
  callbacks: LiveConnectionCallbacks,
) {
  const callbacksRef = useRef(callbacks);
  useEffect(() => {
    callbacksRef.current = callbacks;
  });

  const roomRef = useRef<Room | null>(null);
  const roleRef = useRef<LiveRole | null>(null);
  const partnerPresentRef = useRef(false);
  const camOnRef = useRef(false);
  const micOnRef = useRef(false);
  const mediaBusyRef = useRef(false);
  const manualDisconnectRef = useRef(false);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const localPreviewTrackRef = useRef<MediaStreamTrack | null>(null);
  /** Kamera mentah (pratinjau lokal + sumber olahan kanvas). */
  const rawVideoTrackRef = useRef<LocalVideoTrack | null>(null);
  /** Track kamera hasil olahan kanvas yang sedang dipublikasikan. */
  const publishedVideoTrackRef = useRef<LocalVideoTrack | null>(null);
  const outgoingSeqRef = useRef(0);
  const remoteVideoAttachedRef = useRef<Track | null>(null);
  const remoteAudioAttachedRef = useRef<Track | null>(null);

  const [status, setStatus] = useState<ConnectionStatus>("loading");
  const [statusDetail, setStatusDetail] = useState("Menyiapkan koneksi video…");
  const [role, setRole] = useState<LiveRole | null>(null);
  const [partnerPresent, setPartnerPresent] = useState(false);
  const [partnerName, setPartnerName] = useState("Tamu");
  const [remoteHasVideo, setRemoteHasVideo] = useState(false);
  const [remoteMicOn, setRemoteMicOn] = useState(false);
  const [localSpeaking, setLocalSpeaking] = useState(false);
  const [remoteSpeaking, setRemoteSpeaking] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [busyMedia, setBusyMedia] = useState<MediaBusy>(null);
  const [attempt, setAttempt] = useState(0);

  const applyCamOn = useCallback((value: boolean) => {
    camOnRef.current = value;
    setCamOn(value);
  }, []);

  const applyMicOn = useCallback((value: boolean) => {
    micOnRef.current = value;
    setMicOn(value);
  }, []);

  const syncSpeaking = useCallback(() => {
    const room = roomRef.current;
    if (!room) return;
    const localNow = Boolean(
      room.localParticipant.isSpeaking &&
        room.localParticipant.isMicrophoneEnabled,
    );
    let remoteNow = false;
    for (const participant of room.remoteParticipants.values()) {
      if (participant.isSpeaking && participant.isMicrophoneEnabled) {
        remoteNow = true;
        break;
      }
    }
    setLocalSpeaking((previous) => (previous === localNow ? previous : localNow));
    setRemoteSpeaking((previous) =>
      previous === remoteNow ? previous : remoteNow,
    );
  }, []);

  /**
   * Pasang/lepas track lokal & remote ke elemen video/audio di halaman.
   * Dipanggil setiap event track/peserta berubah, aman diulang.
   */
  const syncMedia = useCallback(() => {
    const room = roomRef.current;
    if (!room) return;

    // --- Kamera lokal: pratinjau selalu memakai kamera mentah ---
    const localVideo = localVideoRef.current;
    const rawTrack = rawVideoTrackRef.current?.mediaStreamTrack ?? null;
    if (localPreviewTrackRef.current !== rawTrack) {
      localPreviewTrackRef.current = rawTrack;
      if (localVideo) {
        localVideo.srcObject = rawTrack ? new MediaStream([rawTrack]) : null;
      }
    }

    // --- Kamera & mikrofon remote ---
    let remoteVideo: Track | null = null;
    let remoteAudio: Track | null = null;
    for (const participant of room.remoteParticipants.values()) {
      const videoPub = participant.getTrackPublication(Track.Source.Camera);
      if (!remoteVideo && videoPub?.track) {
        remoteVideo = videoPub.track;
      }
      const audioPub = participant.getTrackPublication(
        Track.Source.Microphone,
      );
      if (!remoteAudio && audioPub?.track) {
        remoteAudio = audioPub.track;
      }
    }

    if (remoteVideoAttachedRef.current !== remoteVideo) {
      if (remoteVideoAttachedRef.current) {
        remoteVideoAttachedRef.current.detach();
        remoteVideoAttachedRef.current = null;
      }
      if (remoteVideo && remoteVideoRef.current) {
        remoteVideo.attach(remoteVideoRef.current);
        remoteVideoAttachedRef.current = remoteVideo;
      }
    }

    if (remoteAudioAttachedRef.current !== remoteAudio) {
      if (remoteAudioAttachedRef.current) {
        remoteAudioAttachedRef.current.detach();
        remoteAudioAttachedRef.current = null;
      }
      if (remoteAudio && remoteAudioRef.current) {
        remoteAudio.attach(remoteAudioRef.current);
        remoteAudioAttachedRef.current = remoteAudio;
      }
    }

    setRemoteHasVideo(Boolean(remoteVideo && !remoteVideo.isMuted));

    let remoteMicLive = false;
    for (const participant of room.remoteParticipants.values()) {
      const audioPub = participant.getTrackPublication(Track.Source.Microphone);
      if (audioPub && !audioPub.isMuted) {
        remoteMicLive = true;
        break;
      }
    }
    setRemoteMicOn((previous) =>
      previous === remoteMicLive ? previous : remoteMicLive,
    );
    syncSpeaking();

    const present = room.remoteParticipants.size > 0;
    if (partnerPresentRef.current !== present) {
      partnerPresentRef.current = present;
      setPartnerPresent(present);
    }
    const firstRemote = room.remoteParticipants.values().next().value;
    if (firstRemote) {
      const fallback = roleRef.current === "host" ? "Tamu" : "Host";
      setPartnerName(firstRemote.name || fallback);
    }
  }, [syncSpeaking]);

  // Elemen video baru terpasang setelah role diketahui; sinkronkan lagi.
  useEffect(() => {
    if (status === "connected" || status === "reconnecting") {
      syncMedia();
    }
  }, [status, role, syncMedia]);

  useEffect(() => {
    let cancelled = false;
    const room = new Room({ adaptiveStream: true, dynacast: true });
    roomRef.current = room;

    const detachRemoteTracks = () => {
      if (remoteVideoAttachedRef.current) {
        remoteVideoAttachedRef.current.detach();
        remoteVideoAttachedRef.current = null;
      }
      if (remoteAudioAttachedRef.current) {
        remoteAudioAttachedRef.current.detach();
        remoteAudioAttachedRef.current = null;
      }
    };

    room.on(RoomEvent.DataReceived, (payload, participant, _kind, topic) => {
      if (cancelled || topic !== LIVE_CONTROL_TOPIC || !participant) return;
      try {
        const text = new TextDecoder().decode(payload);
        const parsed = JSON.parse(text) as LiveControlMessage;
        if (parsed && typeof parsed === "object" && "type" in parsed) {
          callbacksRef.current.onControlMessage?.(
            parsed,
            participant.identity,
          );
        }
      } catch {
        // Pesan kontrol rusak/bukan JSON: abaikan.
      }
    });

    room.registerByteStreamHandler(
      LIVE_PHOTO_TOPIC,
      (reader, participantInfo) => {
        if (cancelled || roleRef.current !== "host") return;
        callbacksRef.current.onGuestPhoto?.(
          reader,
          participantInfo.identity,
        );
      },
    );

    room.registerByteStreamHandler(
      LIVE_SLOT_TOPIC,
      (reader, participantInfo) => {
        if (cancelled || roleRef.current !== "guest") return;
        callbacksRef.current.onSlotPhoto?.(reader, participantInfo.identity);
      },
    );

    const onSync = () => {
      if (!cancelled) syncMedia();
    };
    room.on(RoomEvent.ParticipantConnected, onSync);
    room.on(RoomEvent.ParticipantDisconnected, () => {
      if (cancelled) return;
      syncMedia();
      callbacksRef.current.onPartnerLeft?.();
    });
    room.on(RoomEvent.ParticipantActive, () => {
      if (cancelled) return;
      syncMedia();
      callbacksRef.current.onPartnerActive?.();
    });
    room.on(RoomEvent.TrackSubscribed, onSync);
    room.on(RoomEvent.TrackUnsubscribed, onSync);
    room.on(RoomEvent.TrackPublished, onSync);
    room.on(RoomEvent.TrackUnpublished, onSync);
    room.on(RoomEvent.TrackMuted, onSync);
    room.on(RoomEvent.TrackUnmuted, onSync);
    room.on(RoomEvent.LocalTrackPublished, onSync);
    room.on(RoomEvent.LocalTrackUnpublished, onSync);
    room.on(RoomEvent.ActiveSpeakersChanged, () => {
      if (!cancelled) syncSpeaking();
    });
    room.on(RoomEvent.AudioPlaybackStatusChanged, (playing) => {
      if (!cancelled) setAudioBlocked(!playing);
    });
    room.on(RoomEvent.Reconnecting, () => {
      if (!cancelled) setStatus("reconnecting");
    });
    room.on(RoomEvent.Reconnected, () => {
      if (!cancelled) {
        setStatus("connected");
        setStatusDetail("");
        syncMedia();
      }
    });
    room.on(RoomEvent.Disconnected, () => {
      if (cancelled || manualDisconnectRef.current) return;
      setStatus("disconnected");
      setStatusDetail(
        "Koneksi terputus. Tekan sambungkan ulang untuk melanjutkan sesi.",
      );
      partnerPresentRef.current = false;
      setPartnerPresent(false);
      setRemoteHasVideo(false);
      setRemoteMicOn(false);
      setLocalSpeaking(false);
      setRemoteSpeaking(false);
      detachRemoteTracks();
    });

    const start = async () => {
      try {
        manualDisconnectRef.current = false;
        const hostToken = resolveHostTokenFromUrl(code);
        const guestToken = loadStoredGuestToken(code);
        const response = await fetch(
          `/api/live/rooms/${encodeURIComponent(code)}/token`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ hostToken, guestToken }),
          },
        );
        const data = (await response.json().catch(() => null)) as
          | (Partial<LiveTokenResponse> & {
              success?: boolean;
              message?: string;
            })
          | null;
        // Simpan guest token sebelum cek cancelled supaya kursi tamu yang
        // sudah diklaim server tidak hilang bila komponen keburu unmount.
        if (
          data &&
          data.success === true &&
          data.role === "guest" &&
          typeof data.guestToken === "string" &&
          data.guestToken
        ) {
          storeGuestToken(code, data.guestToken);
        }
        if (cancelled) return;
        if (
          !response.ok ||
          !data ||
          data.success !== true ||
          !data.token ||
          !data.serverUrl ||
          (data.role !== "host" && data.role !== "guest")
        ) {
          throw new Error(
            data?.message ?? "Gagal menyiapkan koneksi video.",
          );
        }

        const tokenData = data as LiveTokenResponse;
        roleRef.current = tokenData.role;
        setRole(tokenData.role);
        setStatus("connecting");
        setStatusDetail("Menyambungkan ke room video…");
        callbacksRef.current.onToken?.(tokenData);

        await room.connect(tokenData.serverUrl, tokenData.token);
        if (cancelled) {
          void room.disconnect();
          return;
        }
        setStatus("connected");
        setStatusDetail("");

        try {
          const rawCamera = await createLocalVideoTrack(CAMERA_OPTIONS);
          if (cancelled) {
            rawCamera.stop();
            return;
          }
          rawVideoTrackRef.current = rawCamera;
          applyCamOn(true);
          setCameraError(null);
          syncMedia();
        } catch {
          if (!cancelled) {
            applyCamOn(false);
            setCameraError(
              "Kamera tidak bisa diakses. Izinkan kamera di browser, lalu nyalakan lewat ikon kamera.",
            );
          }
        }
        if (cancelled) return;

        try {
          await room.localParticipant.setMicrophoneEnabled(true);
          if (!cancelled) {
            applyMicOn(true);
            setMicError(null);
          }
        } catch {
          if (!cancelled) {
            applyMicOn(false);
            setMicError(
              "Mikrofon tidak bisa diakses. Izinkan mikrofon lalu nyalakan lewat ikon mikrofon.",
            );
          }
        }
        if (cancelled) return;

        syncMedia();
        try {
          await room.startAudio();
          if (!cancelled) setAudioBlocked(false);
        } catch {
          if (!cancelled) setAudioBlocked(true);
        }
        if (!cancelled) callbacksRef.current.onConnected?.();
      } catch (error) {
        if (cancelled) return;
        setStatus("error");
        setStatusDetail(
          errorMessage(error, "Gagal menyiapkan koneksi video. Coba lagi."),
        );
      }
    };

    void start();

    return () => {
      cancelled = true;
      outgoingSeqRef.current += 1;
      const published = publishedVideoTrackRef.current;
      publishedVideoTrackRef.current = null;
      if (published) {
        try {
          void room.localParticipant.unpublishTrack(published, true);
        } catch {
          // Room mungkin sudah terputus; abaikan.
        }
      }
      const rawCamera = rawVideoTrackRef.current;
      rawVideoTrackRef.current = null;
      if (rawCamera) {
        try {
          rawCamera.stop();
        } catch {
          // abaikan.
        }
      }
      localPreviewTrackRef.current = null;
      detachRemoteTracks();
      room.removeAllListeners();
      try {
        room.unregisterByteStreamHandler(LIVE_PHOTO_TOPIC);
        room.unregisterByteStreamHandler(LIVE_SLOT_TOPIC);
      } catch {
        // Handler mungkin belum terdaftar; abaikan.
      }
      if (roomRef.current === room) {
        roomRef.current = null;
      }
      partnerPresentRef.current = false;
      void room.disconnect();
    };
  }, [applyCamOn, applyMicOn, code, attempt, syncMedia, syncSpeaking]);

  /**
   * Publikasikan track kamera hasil olahan kanvas (filter/AR/latar) sebagai
   * sumber kamera. `null` melepas publikasi track olahan.
   */
  const setOutgoingCameraTrack = useCallback(
    async (track: MediaStreamTrack | null) => {
      outgoingSeqRef.current += 1;
      const seq = outgoingSeqRef.current;
      const room = roomRef.current;
      const previous = publishedVideoTrackRef.current;
      publishedVideoTrackRef.current = null;
      if (previous && room) {
        try {
          await room.localParticipant.unpublishTrack(previous, true);
        } catch {
          // abaikan
        }
      }
      if (!track || !room || !rawVideoTrackRef.current) return;
      const processed = new LocalVideoTrack(track, undefined, true);
      try {
        await room.localParticipant.publishTrack(processed, {
          source: Track.Source.Camera,
        });
      } catch {
        try {
          processed.stop();
        } catch {
          // abaikan
        }
        return;
      }
      if (
        seq !== outgoingSeqRef.current ||
        roomRef.current !== room ||
        !rawVideoTrackRef.current
      ) {
        try {
          await room.localParticipant.unpublishTrack(processed, true);
        } catch {
          // abaikan
        }
        return;
      }
      publishedVideoTrackRef.current = processed;
    },
    [],
  );

  const toggleCamera = useCallback(async () => {
    const room = roomRef.current;
    if (!room || mediaBusyRef.current) return;
    const next = !camOnRef.current;
    mediaBusyRef.current = true;
    setBusyMedia("cam");
    try {
      if (next) {
        const rawCamera = await createLocalVideoTrack(CAMERA_OPTIONS);
        rawVideoTrackRef.current = rawCamera;
        applyCamOn(true);
        setCameraError(null);
        syncMedia();
      } else {
        applyCamOn(false);
        outgoingSeqRef.current += 1;
        const published = publishedVideoTrackRef.current;
        publishedVideoTrackRef.current = null;
        if (published) {
          try {
            await room.localParticipant.unpublishTrack(published, true);
          } catch {
            // abaikan
          }
        }
        const rawCamera = rawVideoTrackRef.current;
        rawVideoTrackRef.current = null;
        if (rawCamera) {
          try {
            rawCamera.stop();
          } catch {
            // abaikan
          }
        }
      }
    } catch {
      applyCamOn(false);
      setCameraError(
        "Kamera tidak bisa diakses. Izinkan kamera di browser lalu coba lagi.",
      );
    } finally {
      mediaBusyRef.current = false;
      setBusyMedia(null);
      syncMedia();
    }
  }, [applyCamOn, syncMedia]);

  const toggleMic = useCallback(async () => {
    const room = roomRef.current;
    if (!room || mediaBusyRef.current) return;
    const next = !micOnRef.current;
    mediaBusyRef.current = true;
    setBusyMedia("mic");
    try {
      await room.localParticipant.setMicrophoneEnabled(next);
      applyMicOn(next);
      if (next) setMicError(null);
    } catch {
      applyMicOn(false);
      setMicError(
        "Mikrofon tidak bisa diakses. Izinkan mikrofon di browser lalu coba lagi.",
      );
    } finally {
      mediaBusyRef.current = false;
      setBusyMedia(null);
      syncSpeaking();
    }
  }, [applyMicOn, syncSpeaking]);

  const enableAudio = useCallback(async () => {
    const room = roomRef.current;
    if (!room) return;
    try {
      await room.startAudio();
      setAudioBlocked(false);
    } catch {
      setAudioBlocked(true);
    }
  }, []);

  const disconnect = useCallback(() => {
    manualDisconnectRef.current = true;
    const room = roomRef.current;
    if (!room) return;
    try {
      void room.disconnect(true);
    } catch {
      // Room mungkin sudah terputus; abaikan.
    }
  }, []);

  const retry = useCallback(() => {
    manualDisconnectRef.current = false;
    roleRef.current = null;
    partnerPresentRef.current = false;
    setRole(null);
    setPartnerPresent(false);
    setRemoteHasVideo(false);
    setRemoteMicOn(false);
    setLocalSpeaking(false);
    setRemoteSpeaking(false);
    setAudioBlocked(false);
    setCameraError(null);
    setMicError(null);
    setBusyMedia(null);
    setStatus("loading");
    setStatusDetail("Menyiapkan koneksi video…");
    setAttempt((value) => value + 1);
  }, []);

  return {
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
    syncMedia,
    setOutgoingCameraTrack,
  };
}
