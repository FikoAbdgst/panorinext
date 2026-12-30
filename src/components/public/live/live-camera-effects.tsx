"use client";

/* eslint-disable @next/next/no-img-element */

import { useId, useState } from "react";

import type { BoothBackground } from "@/lib/backgrounds/types";
import {
  ORIGINAL_BACKGROUND_ID,
  isBackgroundActive,
  uploadedBackgroundId,
} from "@/lib/booth/backgrounds";
import { FaceArPicker } from "@/components/public/booth/face-ar-picker";
import type { FaceArStatus } from "@/components/public/booth/use-face-ar";
import type { FaceArEffectValue } from "@/lib/booth/face-ar";
import {
  STRIP_FILTERS,
  type StripFilterValue,
} from "@/lib/booth/decorate";

import type { RealtimeBackgroundStatus } from "./use-live-realtime-background";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFBF3]";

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

type CameraToolTab = "filter" | "face" | "background";

export type LiveCameraFaceControls = {
  effect: FaceArEffectValue;
  status: FaceArStatus;
  disabled?: boolean;
  onChange: (effect: FaceArEffectValue) => void;
  onRetry?: () => void;
};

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

/** Panel ringkas filter dan latar kamera (satu tab per alat). */
export function LiveCameraEffectsPanel({
  filter,
  onFilterChange,
  faceAr,
  background,
}: {
  filter: StripFilterValue;
  onFilterChange: (filter: StripFilterValue) => void;
  faceAr?: LiveCameraFaceControls;
  background?: LiveCameraBackgroundControls;
}) {
  const tabIdPrefix = useId();
  const [tab, setTab] = useState<CameraToolTab>("filter");
  const backgroundTabActive = tab === "background" && Boolean(background);
  const faceTabActive = tab === "face" && Boolean(faceAr);
  const activeTab: CameraToolTab =
    tab === "face" && !faceAr
      ? "filter"
      : tab === "background" && !background
        ? "filter"
        : tab;

  const tabs: Array<{ id: CameraToolTab; label: string }> = [
    { id: "filter", label: "Filter" },
  ];
  if (faceAr) {
    tabs.push({ id: "face", label: "Wajah" });
  }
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
        <p className="hidden text-[11px] leading-snug text-[#7A5A50] sm:block">
          Tampil di kamera kamu, terlihat pasangan, dan ikut ke foto.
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
              className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition sm:min-h-9 ${FOCUS_RING} ${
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
          className="mt-2.5 flex touch-pan-x gap-3 overflow-x-auto px-0.5 pb-1.5 [scrollbar-color:rgba(191,49,49,0.35)_transparent] [scrollbar-width:thin] sm:gap-2.5 sm:pb-1"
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
                  className={`block h-11 w-11 rounded-full border-2 p-[2px] transition sm:h-10 sm:w-10 ${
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
                  className={`text-[11px] font-semibold sm:text-[10px] ${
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

      {faceTabActive && faceAr ? (
        <div
          id={`${tabIdPrefix}-panel-face`}
          role="tabpanel"
          aria-labelledby={`${tabIdPrefix}-tab-face`}
          className="mt-2.5"
        >
          <FaceArPicker
            value={faceAr.effect}
            onChange={faceAr.onChange}
            disabled={faceAr.disabled}
            status={faceAr.status}
            onRetry={faceAr.onRetry}
          />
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
