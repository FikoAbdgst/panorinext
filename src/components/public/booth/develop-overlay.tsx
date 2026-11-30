/* eslint-disable @next/next/no-img-element */

/**
 * Dua momen mesin photobox:
 *
 * - `preparing` dipakai saat strip dasar disusun sebelum meja edit dibuka.
 *   Strip belum keluar, jadi celah mesin kosong dan pengguna tahu ini bukan
 *   hasil akhir.
 * - `printing` adalah momen strip final keluar dari celah photobox. Hanya
 *   dipanggil setelah pengguna selesai mengedit, sehingga yang keluar selalu
 *   hasil akhir yang tidak diedit lagi setelahnya.
 *
 * `imageUrl` adalah salinan animasi dari komposit final; margin putih di
 * sampingnya sudah dipangkas tanpa mengubah file yang disimpan.
 */
export function BoothDevelopOverlay({
  mode = "printing",
  title,
  hint,
  imageUrl = null,
  imageAspectRatio = null,
}: {
  mode?: "preparing" | "printing"
  title?: string
  hint?: string
  imageUrl?: string | null
  imageAspectRatio?: number | null
}) {
  const isPreparing = mode === "preparing"
  const resolvedTitle =
    title ?? (isPreparing ? "Menyiapkan strip…" : "Mencuci foto…")
  const resolvedHint =
    hint ??
    (isPreparing
      ? "Sebentar, fotomu sedang disusun."
      : "Strip kamu sedang keluar dari photobox.")
  const showStrip = !isPreparing && Boolean(imageUrl)

  return (
    <div
      className="booth-develop fixed inset-0 z-[75] flex flex-col items-center justify-center gap-6 overflow-y-auto bg-[#2A0A0A]/85 px-6 py-8 backdrop-blur-[3px]"
      role="status"
      aria-live="polite"
    >
      <div
        className={`booth-develop-box shrink-0 ${isPreparing ? "booth-develop-box--idle" : ""}`}
        aria-hidden="true"
      >
        <span className="booth-develop-brand">PanoriCam</span>
        {showStrip ? (
          <div
            className="booth-develop-slot"
            style={
              imageAspectRatio
                ? { aspectRatio: String(imageAspectRatio) }
                : undefined
            }
          >
            <div className="booth-develop-strip">
              <img
                src={imageUrl ?? undefined}
                alt=""
                className="booth-develop-photo"
                draggable={false}
              />
            </div>
          </div>
        ) : null}
        <div className="booth-develop-face" />
        <div className="booth-develop-mouth" />
      </div>

      <div className="max-w-xs text-center">
        <p className="booth-develop-title">{resolvedTitle}</p>
        <p className="mt-2 text-sm leading-relaxed text-[#FEF3E2]/75">
          {resolvedHint}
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
