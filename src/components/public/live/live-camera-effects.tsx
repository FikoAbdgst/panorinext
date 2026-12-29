"use client";

/* eslint-disable @next/next/no-img-element */

import { useEffect, useId, useRef, useState } from "react";

import type { BoothBackground } from "@/lib/backgrounds/types";
import {
  ORIGINAL_BACKGROUND_ID,
  isBackgroundActive,
  uploadedBackgroundId,
} from "@/lib/booth/backgrounds";
import {
  STRIP_FILTERS,
  type StripFilterValue,
} from "@/lib/booth/decorate";
import type { LiveStickerPlacement } from "@/lib/live/types";
import type { BoothSticker } from "@/lib/stickers/types";

import type { RealtimeBackgroundStatus } from "./use-live-realtime-background";

export const MAX_LIVE_STICKERS = 8;

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFBF3]";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Layer sticker di atas pratinjau kamera lokal; geser untuk memindahkan. */
export function LiveCameraStickerLayer({
  stickers,
  selectedId,
  disabled = false,
  onSelect,
  onChange,
}: {
  stickers: LiveStickerPlacement[];
  selectedId: string | null;
  disabled?: boolean;
  onSelect: (id: string | null) => void;
  onChange: (
    id: string,
    patch: Partial<Pick<LiveStickerPlacement, "x" | "y">>,
  ) => void;
}) {
  const layerRef = useRef<HTMLDivElement | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => dragCleanupRef.current?.();
  }, []);

  function startDrag(
    event: React.PointerEvent<HTMLButtonElement>,
    sticker: LiveStickerPlacement,
  ) {
    if (disabled) return;
    const layer = layerRef.current;
    if (!layer) return;
    event.preventDefault();
    event.stopPropagation();
    onSelect(sticker.id);

    const rect = layer.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const offsetX = (event.clientX - rect.left) / rect.width - sticker.x;
    const offsetY = (event.clientY - rect.top) / rect.height - sticker.y;

    dragCleanupRef.current?.();

    const handleMove = (moveEvent: PointerEvent) => {
      const x = clamp(
        (moveEvent.clientX - rect.left) / rect.width - offsetX,
        0.02,
        0.98,
      );
      const y = clamp(
        (moveEvent.clientY - rect.top) / rect.height - offsetY,
        0.02,
        0.98,
      );
      onChange(sticker.id, { x, y });
    };
    const cleanup = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", cleanup);
      window.removeEventListener("pointercancel", cleanup);
      dragCleanupRef.current = null;
    };
    dragCleanupRef.current = cleanup;
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", cleanup);
    window.addEventListener("pointercancel", cleanup);
  }

  if (stickers.length === 0) return null;

  return (
    <div
      ref={layerRef}
      role="group"
      aria-label="Stiker kamera"
      className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
    >
      {stickers.map((sticker) => {
        const selected = sticker.id === selectedId;
        return (
          <button
            key={sticker.id}
            type="button"
            aria-label={`Sticker ${sticker.label}. Geser untuk memindahkan.`}
            aria-pressed={selected}
            disabled={disabled}
            onPointerDown={(event) => startDrag(event, sticker)}
            onClick={() => onSelect(sticker.id)}
            className={`pointer-events-auto absolute block cursor-grab touch-none border-0 bg-transparent p-0 active:cursor-grabbing disabled:cursor-default ${
              selected
                ? "rounded-sm outline outline-2 outline-dashed outline-offset-2 outline-[#FFFBF3]"
                : ""
            } ${FOCUS_RING}`}
            style={{
              left: `${sticker.x * 100}%`,
              top: `${sticker.y * 100}%`,
              width: `${sticker.size * 100}%`,
              transform: `translate(-50%, -50%) rotate(${sticker.rotation}deg)`,
            }}
          >
            <img
              src={sticker.imageUrl}
              alt=""
              draggable={false}
              className="pointer-events-none h-auto w-full select-none drop-shadow-[0_2px_4px_rgba(42,10,10,0.35)]"
            />
          </button>
        );
      })}
    </div>
  );
}

export type LiveCameraBackgroundControls = {
  backgrounds: BoothBackground[];
  activeBackgroundId: string;
  busy: boolean;
  progress: { percent: number; text: string } | null;
  slow: boolean;
  disabled: boolean;
  realtimeStatus: RealtimeBackgroundStatus;
  onSelect: (backgroundId: string) => void;
};

type CameraToolTab = "filter" | "sticker" | "background";

const ICON_BUTTON_CLASS = `inline-flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg border border-[#BF3131]/20 bg-[#FFFBF3] px-1 text-[10px] font-semibold leading-none text-[#7A3E32] transition hover:border-[#BF3131]/50 disabled:cursor-not-allowed disabled:opacity-40 ${FOCUS_RING}`;

function ZoomOutIcon() {
  return (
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
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M7.5 10.5h6M15.5 15.5L20 20" />
    </svg>
  );
}

function ZoomInIcon() {
  return (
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
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M7.5 10.5h6M10.5 7.5v6M15.5 15.5L20 20" />
    </svg>
  );
}

function RotateLeftIcon() {
  return (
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
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
    </svg>
  );
}

function RotateRightIcon() {
  return (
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
      <path d="M21 12a9 9 0 1 1-9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
      <path d="M21 3v5h-5" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-3.5 w-3.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5 text-[#FFFBF3] drop-shadow-[0_1px_2px_rgba(42,10,10,0.6)]"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 12.5l4.5 4.5L20 7" />
    </svg>
  );
}

/** Panel ringkas filter, stiker, dan latar kamera (satu tab per alat). */
export function LiveCameraEffectsPanel({
  stickers,
  filter,
  placements,
  selectedId,
  onFilterChange,
  onAddSticker,
  onChangeSticker,
  onRemoveSticker,
  onClearStickers,
  background,
}: {
  stickers: BoothSticker[];
  filter: StripFilterValue;
  placements: LiveStickerPlacement[];
  selectedId: string | null;
  onFilterChange: (filter: StripFilterValue) => void;
  onAddSticker: (sticker: BoothSticker) => void;
  onChangeSticker: (
    id: string,
    patch: Partial<
      Pick<LiveStickerPlacement, "x" | "y" | "size" | "rotation">
    >,
  ) => void;
  onRemoveSticker: (id: string) => void;
  onClearStickers: () => void;
  background?: LiveCameraBackgroundControls;
}) {
  const tabIdPrefix = useId();
  const [tab, setTab] = useState<CameraToolTab>("filter");
  const selected =
    placements.find((placement) => placement.id === selectedId) ?? null;
  const atLimit = placements.length >= MAX_LIVE_STICKERS;
  const backgroundTabActive = tab === "background" && Boolean(background);
  const activeTab: CameraToolTab = background
    ? tab
    : tab === "background"
      ? "filter"
      : tab;

  function adjustSelected(patch: { size?: number; rotation?: number }) {
    if (!selected) return;
    onChangeSticker(selected.id, patch);
  }

  const tabs: Array<{ id: CameraToolTab; label: string }> = [
    { id: "filter", label: "Filter" },
    { id: "sticker", label: placements.length > 0 ? `Stiker · ${placements.length}` : "Stiker" },
  ];
  if (background) {
    tabs.push({ id: "background", label: "Latar" });
  }

  return (
    <section
      aria-label="Efek kamera"
      className="rounded-2xl border border-[#BF3131]/15 bg-[#FFFBF3] p-3 shadow-[0_18px_42px_-36px_rgba(42,10,10,0.6)] sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 className="text-base font-extrabold tracking-[-0.02em] text-[#2A0A0A]">
          Efek &amp; latar
        </h2>
        <p className="text-[11px] leading-snug text-[#7A5A50]">
          Tampil langsung di kamera dan ikut ke foto.
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Alat kamera"
        className="mt-2.5 flex gap-1 rounded-xl bg-[#FEF3E2] p-1"
      >
        {tabs.map((item) => {
          const selectedTab = activeTab === item.id;
          return (
            <button
              key={item.id}
              id={`${tabIdPrefix}-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={selectedTab}
              aria-controls={`${tabIdPrefix}-panel-${item.id}`}
              onClick={() => setTab(item.id)}
              className={`inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition ${FOCUS_RING} ${
                selectedTab
                  ? "bg-[#FFFBF3] text-[#BF3131] shadow-[0_6px_14px_-10px_rgba(42,10,10,0.6)]"
                  : "text-[#7A5A50] hover:text-[#2A0A0A]"
              }`}
            >
              {item.label}
              {item.id === "background" && background?.busy ? (
                <span
                  aria-hidden="true"
                  className="h-3 w-3 animate-spin rounded-full border-2 border-[#BF3131]/25 border-t-[#BF3131]"
                />
              ) : null}
            </button>
          );
        })}
      </div>

      {background?.busy && background.progress ? (
        <div
          role="status"
          aria-live="polite"
          className="mt-2 rounded-lg border border-[#BF3131]/20 bg-[#FEF3E2] px-2.5 py-1.5"
        >
          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#5B3A32]">
            <span className="truncate">{background.progress.text}</span>
            <span className="shrink-0 tabular-nums">
              {background.progress.percent}%
            </span>
          </div>
          <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-[#BF3131]/15">
            <span
              className="block h-full rounded-full bg-[#BF3131] transition-[width] duration-150"
              style={{ width: `${background.progress.percent}%` }}
            />
          </span>
        </div>
      ) : null}

      {activeTab === "filter" ? (
        <div
          id={`${tabIdPrefix}-panel-filter`}
          role="tabpanel"
          aria-labelledby={`${tabIdPrefix}-tab-filter`}
          className="mt-2.5 flex gap-2.5 overflow-x-auto px-0.5 pb-1 [scrollbar-color:rgba(191,49,49,0.35)_transparent] [scrollbar-width:thin]"
        >
          {STRIP_FILTERS.map((option) => {
            const active = filter === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                title={option.label}
                onClick={() => onFilterChange(option.value)}
                className={`flex shrink-0 flex-col items-center gap-1 ${FOCUS_RING}`}
              >
                <span
                  className={`block h-10 w-10 rounded-full border-2 p-[2px] transition ${
                    active
                      ? "border-[#BF3131] ring-2 ring-[#BF3131]/25 ring-offset-1 ring-offset-[#FFFBF3]"
                      : "border-[#2A0A0A]/15 hover:border-[#BF3131]/50"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className="block h-full w-full rounded-full"
                    style={{ background: option.swatch }}
                  />
                </span>
                <span
                  className={`text-[10px] font-semibold ${
                    active ? "text-[#BF3131]" : "text-[#7A5A50]"
                  }`}
                >
                  {option.label}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      {activeTab === "sticker" ? (
        <div
          id={`${tabIdPrefix}-panel-sticker`}
          role="tabpanel"
          aria-labelledby={`${tabIdPrefix}-tab-sticker`}
        >
          {stickers.length > 0 ? (
            <div className="mt-2.5 flex items-start gap-2">
              <div
                role="group"
                aria-label="Katalog stiker kamera"
                className="flex min-w-0 flex-1 gap-2 overflow-x-auto px-0.5 pb-1 [scrollbar-color:rgba(191,49,49,0.35)_transparent] [scrollbar-width:thin]"
              >
                {stickers.map((sticker) => (
                  <button
                    key={sticker.id}
                    type="button"
                    title={
                      atLimit
                        ? `Maksimal ${MAX_LIVE_STICKERS} stiker`
                        : `Tambah ${sticker.name}`
                    }
                    aria-label={`Tambah stiker ${sticker.name}`}
                    disabled={atLimit}
                    onClick={() => onAddSticker(sticker)}
                    className={`group flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-[#BF3131]/15 bg-[#FEF3E2]/70 p-2 transition hover:border-[#BF3131]/45 hover:bg-[#FEF3E2] disabled:pointer-events-none disabled:opacity-40 ${FOCUS_RING}`}
                  >
                    <img
                      src={sticker.imageUrl}
                      alt={sticker.name}
                      loading="lazy"
                      draggable={false}
                      className="max-h-full max-w-full object-contain transition group-hover:scale-105"
                    />
                  </button>
                ))}
              </div>
              {placements.length > 0 ? (
                <button
                  type="button"
                  onClick={onClearStickers}
                  className={`inline-flex min-h-11 shrink-0 items-center rounded-lg border border-[#BF3131]/25 bg-[#FFFBF3] px-2.5 text-[11px] font-semibold text-[#BF3131] transition hover:border-[#BF3131] hover:bg-[#FEF3E2] ${FOCUS_RING}`}
                >
                  Hapus semua
                </button>
              ) : null}
            </div>
          ) : (
            <p className="mt-2.5 rounded-lg border border-dashed border-[#BF3131]/25 bg-[#FEF3E2]/60 px-3 py-2 text-[11px] leading-relaxed text-[#7A5A50]">
              Belum ada stiker aktif. Tambahkan dari panel admin untuk memakai
              stiker kamera.
            </p>
          )}

          {selected ? (
            <div className="mt-2 rounded-xl border border-[#BF3131]/15 bg-[#FEF3E2]/70 p-2">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-xs font-semibold text-[#2A0A0A]">
                  {selected.label}
                </p>
                <button
                  type="button"
                  aria-label={`Hapus stiker ${selected.label}`}
                  title="Hapus stiker"
                  onClick={() => onRemoveSticker(selected.id)}
                  className={`inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg border border-[#BF3131]/25 bg-[#FFFBF3] px-2 text-[11px] font-semibold text-[#BF3131] transition hover:bg-[#FBEAE7] ${FOCUS_RING}`}
                >
                  <TrashIcon />
                  Hapus
                </button>
              </div>
              <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    adjustSelected({
                      size: clamp(selected.size - 0.04, 0.1, 0.6),
                    })
                  }
                  disabled={selected.size <= 0.1}
                  aria-label="Perkecil stiker"
                  title="Perkecil"
                  className={ICON_BUTTON_CLASS}
                >
                  <ZoomOutIcon />
                  Perkecil
                </button>
                <button
                  type="button"
                  onClick={() =>
                    adjustSelected({
                      size: clamp(selected.size + 0.04, 0.1, 0.6),
                    })
                  }
                  disabled={selected.size >= 0.6}
                  aria-label="Perbesar stiker"
                  title="Perbesar"
                  className={ICON_BUTTON_CLASS}
                >
                  <ZoomInIcon />
                  Perbesar
                </button>
                <button
                  type="button"
                  onClick={() =>
                    adjustSelected({ rotation: selected.rotation - 15 })
                  }
                  aria-label="Putar stiker ke kiri"
                  title="Putar kiri"
                  className={ICON_BUTTON_CLASS}
                >
                  <RotateLeftIcon />
                  Putar kiri
                </button>
                <button
                  type="button"
                  onClick={() =>
                    adjustSelected({ rotation: selected.rotation + 15 })
                  }
                  aria-label="Putar stiker ke kanan"
                  title="Putar kanan"
                  className={ICON_BUTTON_CLASS}
                >
                  <RotateRightIcon />
                  Putar kanan
                </button>
              </div>
              <p className="mt-1.5 text-[10px] leading-relaxed text-[#7A5A50]">
                Geser stiker di pratinjau kamera untuk memindahkan posisinya.
              </p>
            </div>
          ) : placements.length > 0 ? (
            <p className="mt-2 text-[11px] leading-relaxed text-[#7A5A50]">
              Ketuk stiker di pratinjau kamera untuk mengatur ukuran dan
              rotasinya.
            </p>
          ) : null}
        </div>
      ) : null}

      {backgroundTabActive && background ? (
        <div
          id={`${tabIdPrefix}-panel-background`}
          role="tabpanel"
          aria-labelledby={`${tabIdPrefix}-tab-background`}
          className="mt-2.5"
        >
          {background.slow ? (
            <p
              role="alert"
              className="mb-2 rounded-lg border border-[#B9811F]/35 bg-[#FBF0D8] px-2.5 py-1.5 text-[11px] font-medium leading-snug text-[#5D3D0B]"
            >
              Masih memproses foto. Proses pertama bisa lebih lama karena model
              AI berjalan di perangkat — mohon tunggu sebentar.
            </p>
          ) : null}

          {background.realtimeStatus === "error" ? (
            <p
              role="status"
              className="mb-2 rounded-lg border border-[#BF3131]/20 bg-[#FEF3E2] px-2.5 py-1.5 text-[11px] leading-snug text-[#7A5A50]"
            >
              Pratinjau latar gagal dimuat di perangkat ini. Latar tetap dipakai
              pada foto hasil jepretan.
            </p>
          ) : null}

          <div
            role="group"
            aria-label="Pilihan latar foto"
            className="flex gap-2 overflow-x-auto px-0.5 pb-1 [scrollbar-color:rgba(191,49,49,0.35)_transparent] [scrollbar-width:thin]"
          >
            <button
              type="button"
              title="Latar asli kamera"
              aria-label="Latar asli"
              aria-pressed={!isBackgroundActive(background.activeBackgroundId)}
              disabled={background.busy || background.disabled}
              onClick={() => background.onSelect(ORIGINAL_BACKGROUND_ID)}
              className={`w-[76px] shrink-0 overflow-hidden rounded-lg border text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING} ${
                !isBackgroundActive(background.activeBackgroundId)
                  ? "border-[#BF3131] shadow-[0_0_0_2px_rgba(191,49,49,0.2)]"
                  : "border-[#BF3131]/20 hover:border-[#BF3131]/55"
              }`}
            >
              <span className="relative flex aspect-[4/3] items-center justify-center bg-[#FEF3E2] text-[10px] font-semibold text-[#7A5A50]">
                Asli
                {!isBackgroundActive(background.activeBackgroundId) ? (
                  <span className="absolute inset-0 flex items-center justify-center bg-[#BF3131]/25">
                    <CheckIcon />
                  </span>
                ) : null}
              </span>
              <span
                className={`block truncate px-1.5 py-1 text-[10px] font-semibold ${
                  !isBackgroundActive(background.activeBackgroundId)
                    ? "bg-[#BF3131] text-[#FEF3E2]"
                    : "bg-[#FFFBF3] text-[#2A0A0A]"
                }`}
              >
                Latar asli
              </span>
            </button>

            {background.backgrounds.map((item) => {
              const id = uploadedBackgroundId(item.id);
              const active = background.activeBackgroundId === id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={item.name}
                  aria-label={`Latar ${item.name}`}
                  aria-pressed={active}
                  disabled={background.busy || background.disabled}
                  onClick={() => background.onSelect(id)}
                  className={`group w-[76px] shrink-0 overflow-hidden rounded-lg border text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING} ${
                    active
                      ? "border-[#BF3131] shadow-[0_0_0_2px_rgba(191,49,49,0.2)]"
                      : "border-[#BF3131]/20 hover:border-[#BF3131]/55"
                  }`}
                >
                  <span className="relative block aspect-[4/3] overflow-hidden bg-[#FEF3E2]">
                    <img
                      src={item.imageUrl}
                      alt=""
                      loading="lazy"
                      draggable={false}
                      className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.03]"
                    />
                    {active ? (
                      <span className="absolute inset-0 flex items-center justify-center bg-[#BF3131]/25">
                        <CheckIcon />
                      </span>
                    ) : null}
                  </span>
                  <span
                    className={`block truncate px-1.5 py-1 text-[10px] font-semibold ${
                      active
                        ? "bg-[#BF3131] text-[#FEF3E2]"
                        : "bg-[#FFFBF3] text-[#2A0A0A]"
                    }`}
                  >
                    {item.name}
                  </span>
                </button>
              );
            })}
          </div>

          {background.backgrounds.length === 0 ? (
            <p className="mt-2 rounded-lg border border-dashed border-[#BF3131]/25 bg-[#FEF3E2]/60 px-3 py-2 text-[11px] leading-relaxed text-[#7A5A50]">
              Belum ada gambar latar aktif dari admin. Latar asli kamera tetap
              dipakai.
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
