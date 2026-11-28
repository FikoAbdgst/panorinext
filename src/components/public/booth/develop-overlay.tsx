/**
 * Animasi "mencuci foto": strip keluar dari mulut photobox selama strip final
 * disusun. Ditampilkan saat pengguna menekan Selesai & simpan.
 */
export function BoothDevelopOverlay({
  title = "Mencuci foto…",
  hint = "Strip kamu sedang keluar dari photobox.",
}: {
  title?: string
  hint?: string
}) {
  return (
    <div
      className="booth-develop fixed inset-0 z-[75] flex flex-col items-center justify-center gap-6 bg-[#2A0A0A]/85 px-6 backdrop-blur-[3px]"
      role="status"
      aria-live="polite"
    >
      <div className="booth-develop-box" aria-hidden="true">
        <span className="booth-develop-brand">PanoriCam</span>
        <div className="booth-develop-strip">
          <span />
          <span />
          <span />
          <span />
        </div>
        <div className="booth-develop-face" />
        <div className="booth-develop-mouth" />
      </div>

      <div className="text-center">
        <p className="booth-develop-title">{title}</p>
        <p className="mt-1.5 text-xs leading-relaxed text-[#FEF3E2]/70">
          {hint}
        </p>
      </div>
    </div>
  )
}
