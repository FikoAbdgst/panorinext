"use client"

import { useCallback, useEffect, useState } from "react"

const STORAGE_KEY = "panoricam-flipbook-tutorial-seen-v1"

const STEPS = [
  {
    title: "Pilih frame",
    note: "Sampul dan tiap halaman memakai overlay PNG. Frame bisa diganti kapan saja lewat tombol Ganti frame.",
  },
  {
    title: "Rekam 6 detik",
    note: "Kamera mengambil 18 foto berurutan. Jaga pose tetap di area yang sama sampai rekaman selesai.",
  },
  {
    title: "Edit sampul",
    note: "Setelah rekam, atur teks dan filter di sampul. Halaman lain tidak ikut berubah supaya susunan frame tetap rapi.",
  },
  {
    title: "Susun lalu putar",
    note: "Flipbook disusun dengan animasi, lalu hasilnya muncul di jendela putar tanpa meninggalkan halaman ini.",
  },
] as const

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFBF3]"

function TutorialBook() {
  return (
    <div aria-hidden="true" className="relative mx-auto h-40 w-36">
      <div className="absolute left-6 top-7 h-28 w-20 rotate-[-8deg] rounded-[2px] border border-[#BF3131]/20 bg-[#FEF3E2] shadow-[3px_4px_0_rgba(191,49,49,0.10)]" />
      <div className="absolute left-5 top-6 h-28 w-20 rotate-[-5deg] rounded-[2px] border border-[#BF3131]/25 bg-[#FFFBF3] shadow-[3px_4px_0_rgba(191,49,49,0.12)]" />
      <div className="absolute left-4 top-5 h-28 w-20 rotate-[-2deg] rounded-[2px] border border-[#BF3131]/30 bg-[#FFFBF3] shadow-[3px_4px_0_rgba(191,49,49,0.14)]">
        <div className="absolute inset-1.5 border border-dashed border-[#BF3131]/25" />
        <div className="absolute inset-x-3 top-4 space-y-1.5">
          {[0, 1, 2].map((index) => (
            <span
              key={index}
              className="block h-4 rounded-[1px] bg-[#FEF3E2]"
            />
          ))}
        </div>
      </div>
      <div className="absolute left-3 top-4 flex h-32 w-24 flex-col justify-between rounded-[2px] bg-[#BF3131] p-3 text-[#FEF3E2] shadow-[6px_8px_0_rgba(42,10,10,0.16)]">
        <div>
          <p className="text-[6px] font-extrabold tracking-[0.22em]">PANORICAM</p>
          <p className="mt-0.5 text-[5px] font-semibold tracking-[0.26em] text-[#FEF3E2]/70">
            FLIPBOOK
          </p>
        </div>
        <div>
          <p className="text-lg font-extrabold leading-none tracking-[-0.04em]">
            18
          </p>
          <p className="mt-1 text-[6px] font-semibold uppercase tracking-[0.14em] text-[#FEF3E2]/75">
            frame, satu cerita
          </p>
        </div>
        <span className="block h-px w-10 bg-[#FEF3E2]/45" />
      </div>
    </div>
  )
}

export function FlipbookTutorial() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    /* Ditunda satu tick agar setState tidak terjadi di badan effect. */
    const timer = window.setTimeout(() => {
      try {
        if (window.localStorage.getItem(STORAGE_KEY) !== "1") {
          setOpen(true)
        }
      } catch {
        setOpen(true)
      }
    }, 0)
    return () => window.clearTimeout(timer)
  }, [])

  const close = useCallback(() => {
    setOpen(false)
    try {
      window.localStorage.setItem(STORAGE_KEY, "1")
    } catch {
      /* Penyimpanan lokal bisa diblokir; tutorial tetap bisa dibuka manual. */
    }
  }, [])

  useEffect(() => {
    if (!open) {
      return
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        close()
      }
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    window.addEventListener("keydown", onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener("keydown", onKeyDown)
    }
  }, [close, open])

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex min-h-10 items-center gap-1.5 border border-[#BF3131]/30 px-2.5 text-[#BF3131] transition hover:border-[#BF3131] hover:bg-[#BF3131] hover:text-[#FEF3E2] ${FOCUS_RING}`}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="h-3.5 w-3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H11v16H6.5A2.5 2.5 0 0 0 4 21.5z" />
          <path d="M20 5.5A2.5 2.5 0 0 0 17.5 3H13v16h4.5A2.5 2.5 0 0 1 20 21.5z" />
        </svg>
        Panduan flipbook
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-[90] flex items-end justify-center overflow-y-auto bg-[#2A0A0A]/65 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="flipbookTutorialTitle"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              close()
            }
          }}
        >
          <div className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-[16px] border border-[#BF3131]/25 bg-[#FFFBF3] p-5 shadow-[0_-18px_50px_-30px_rgba(42,10,10,0.6)] sm:rounded-[3px] sm:p-7 sm:shadow-[0_24px_60px_-30px_rgba(42,10,10,0.55)]">
            <button
              type="button"
              aria-label="Tutup panduan"
              onClick={close}
              className={`absolute right-2.5 top-2.5 flex h-10 w-10 items-center justify-center rounded-[2px] text-[#7A5A50] transition hover:bg-[#BF3131]/8 hover:text-[#2A0A0A] ${FOCUS_RING}`}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>

            <div className="grid gap-6 sm:grid-cols-[180px_1fr] sm:items-center">
              <TutorialBook />

              <div>
                <p className="text-[9px] font-bold uppercase tracking-[0.24em] text-[#BF3131]">
                  Panduan flipbook
                </p>
                <h2
                  id="flipbookTutorialTitle"
                  className="mt-1.5 text-balance text-2xl font-extrabold leading-[1.02] tracking-[-0.035em] text-[#2A0A0A] sm:text-[1.7rem]"
                >
                  Empat langkah, satu flipbook.
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[#5B3A32]">
                  Semua berjalan di browser. Kamu bisa ulang rekam kapan saja
                  tanpa kehilangan pilihan frame.
                </p>

                <ol className="mt-4 space-y-3">
                  {STEPS.map((step, index) => (
                    <li key={step.title} className="flex gap-3">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#BF3131]/35 text-[10px] font-bold tabular-nums text-[#BF3131]">
                        {index + 1}
                      </span>
                      <div>
                        <p className="text-sm font-semibold leading-tight text-[#2A0A0A]">
                          {step.title}
                        </p>
                        <p className="mt-0.5 text-xs leading-relaxed text-[#5B3A32]">
                          {step.note}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>

                <button
                  type="button"
                  autoFocus
                  onClick={close}
                  className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[2px] bg-[#BF3131] px-5 py-3 text-sm font-semibold text-[#FEF3E2] shadow-[3px_3px_0_#7A1C1C] transition duration-200 hover:-translate-y-0.5 hover:bg-[#A02828] hover:shadow-[4px_4px_0_#7A1C1C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFBF3] sm:w-auto"
                >
                  Mulai pilih frame
                </button>
                <p className="mt-3 flex items-center gap-1.5 text-[10px] text-[#7A5A50]">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="h-3.5 w-3.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M12 3l7 3v5c0 4.4-2.9 8.1-7 9-4.1-.9-7-4.6-7-9V6z" />
                    <path d="M9 12l2 2 4-4" />
                  </svg>
                  Foto diproses di perangkatmu.
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}
