/* eslint-disable @next/next/no-img-element */

/**
 * Animasi "mencuci foto": strip keluar dari mulut photobox selama strip final
 * disusun. Ditampilkan saat pengguna menekan Selesai & simpan.
 *
 * `imageUrl` adalah hasil komposit final yang benar-benar akan disimpan. Begitu
 * tersedia, animasi menampilkan strip tersebut, bukan placeholder.
 */
export function BoothDevelopOverlay({
  title = "Mencuci foto…",
  hint = "Strip kamu sedang keluar dari photobox.",
  imageUrl = null,
}: {
  title?: string
  hint?: string
  imageUrl?: string | null
}) {
  return (
    <div
      className="booth-develop fixed inset-0 z-[75] flex flex-col items-center justify-center gap-6 overflow-y-auto bg-[#2A0A0A]/85 px-6 py-8 backdrop-blur-[3px]"
      role="status"
      aria-live="polite"
    >
      <div className="booth-develop-box shrink-0" aria-hidden="true">
        <span className="booth-develop-brand">PanoriCam</span>
        <div
          className={`booth-develop-strip ${imageUrl ? "has-photo" : ""}`}
        >
          {imageUrl ? (
            <img
              src={imageUrl}
              alt=""
              className="booth-develop-photo"
              draggable={false}
            />
          ) : (
            <>
              <span />
              <span />
              <span />
              <span />
            </>
          )}
        </div>
        <div className="booth-develop-face" />
        <div className="booth-develop-mouth" />
      </div>

      <div className="max-w-xs text-center">
        <p className="booth-develop-title">{title}</p>
        <p className="mt-2 text-sm leading-relaxed text-[#FEF3E2]/75">
          {hint}
        </p>
        <div className="booth-develop-dots" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      </div>
    </div>
  )
}
