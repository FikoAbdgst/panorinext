/**
 * Kelas bersama untuk seluruh permukaan Live Photobooth supaya tombol,
 * kartu, fokus, dan label tetap konsisten di landing, room, dan hasil.
 * Palet mengikuti identitas PanoriCam: krem, merah brand, dan cokelat gelap.
 */
export const LIVE_FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFBF3]";

export const LIVE_FOCUS_RING_DARK =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FEF3E2] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1B0D0B]";

export const LIVE_BTN_PRIMARY = `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#BF3131] px-4 py-2.5 text-sm font-bold text-[#FFFBF3] shadow-[2px_2px_0_#7A1C1C] transition hover:-translate-y-0.5 hover:bg-[#A02828] active:translate-y-0 disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none ${LIVE_FOCUS_RING}`;

export const LIVE_BTN_SECONDARY = `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[#BF3131]/30 bg-[#FFFBF3] px-4 py-2.5 text-sm font-semibold text-[#BF3131] transition hover:border-[#BF3131] hover:bg-[#FEF3E2] disabled:pointer-events-none disabled:opacity-50 ${LIVE_FOCUS_RING}`;

export const LIVE_BTN_QUIET = `inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-[#7A5A50] transition hover:bg-[#BF3131]/8 hover:text-[#2A0A0A] disabled:pointer-events-none disabled:opacity-45 ${LIVE_FOCUS_RING}`;

export const LIVE_BTN_ON_DARK = `inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-[#FFFBF3]/15 bg-[#FFFBF3]/8 px-3.5 py-2 text-xs font-semibold text-[#FFFBF3] transition hover:border-[#FFFBF3]/35 hover:bg-[#FFFBF3]/14 disabled:pointer-events-none disabled:opacity-45 ${LIVE_FOCUS_RING_DARK}`;

export const LIVE_CARD =
  "rounded-2xl border border-[#BF3131]/15 bg-[#FFFBF3] shadow-[0_22px_48px_-36px_rgba(42,10,10,0.55)]";

export const LIVE_EYEBROW =
  "text-[10px] font-bold uppercase tracking-[0.18em] text-[#BF3131]";

export const LIVE_PILL =
  "inline-flex items-center gap-1.5 rounded-full border border-[#BF3131]/20 bg-[#FEF3E2] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#7A5A50]";
