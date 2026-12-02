"use client"

import { useCallback, useEffect, useState } from "react"

const STORAGE_KEY = "panoricam-flipbook-tutorial-seen-v2"

const STEPS = [
  {
    title: "Rekam 6 detik",
    note: "20 foto otomatis.",
  },
  {
    title: "Edit cover",
    note: "Tambah stiker & teks.",
  },
  {
    title: "Putar & simpan",
    note: "PNG, ZIP, atau GIF.",
  },
] as const

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFBF3]"

function StepIcon({ index }: { index: number }) {
  const shared = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  }

  if (index === 0) {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" {...shared}>
        <path d="M4 8h3l2-2h6l2 2h3v11H4z" />
        <circle cx="12" cy="13" r="3" />
      </svg>
    )
  }

  if (index === 1) {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" {...shared}>
        <path d="M12 20h9" />
        <path d="M16.6 3.6a2.1 2.1 0 013 3L7 19l-4 1 1-4z" />
      </svg>
    )
  }

  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" {...shared}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M10 8.7l5.6 3.3-5.6 3.3z" />
    </svg>
  )
}

function PageGrid({ tone }: { tone: "back" | "front" }) {
  return (
    <span className="grid h-full grid-cols-3 grid-rows-2 gap-1">
      {Array.from({ length: 6 }).map((_, index) => (
        <span
          key={index}
          className={`rounded-[1px] ${
            tone === "front" && index === 0 ? "bg-[#BF3131]/25" : "bg-[#FEF3E2]"
          }`}
        />
      ))}
    </span>
  )
}

/** Buku kecil di banner: satu lembar dibalik berulang sebagai contoh putaran. */
function TutorialBook() {
  return (
    <div aria-hidden="true" className="relative mx-auto w-full max-w-[250px]">
      <div className="relative h-[124px]" style={{ perspective: "760px" }}>
        <span className="absolute inset-y-0 left-3 right-0 translate-x-[6px] translate-y-[6px] rounded-[2px] border border-[#BF3131]/15 bg-[#FEF3E2]" />
        <span className="absolute inset-y-0 left-3 right-0 translate-x-[3px] translate-y-[3px] rounded-[2px] border border-[#BF3131]/20 bg-[#FFFBF3]" />

        <span className="absolute inset-y-0 left-3 right-0 overflow-hidden rounded-[2px] border border-[#BF3131]/25 bg-[#FFFBF3] p-1.5">
          <PageGrid tone="back" />
        </span>

        <span className="tutorial-leaf absolute inset-y-0 left-3 right-0 overflow-hidden rounded-[2px] border border-[#BF3131]/30 bg-[#FFFBF3] p-1.5">
          <PageGrid tone="front" />
        </span>

        <div className="absolute inset-y-0 left-0 flex w-[42%] flex-col justify-between rounded-[2px] bg-[#BF3131] p-2 text-[#FEF3E2] shadow-[4px_5px_0_rgba(42,10,10,0.18)]">
          <div>
            <p className="text-[6px] font-extrabold tracking-[0.2em]">PANORICAM</p>
            <p className="mt-0.5 text-[5px] font-semibold tracking-[0.24em] text-[#FEF3E2]/70">
              FLIPBOOK
            </p>
          </div>
          <div>
            <p className="text-base font-extrabold leading-none">18</p>
            <p className="mt-1 text-[6px] font-semibold uppercase tracking-[0.14em] text-[#FEF3E2]/75">
              frame
            </p>
          </div>
        </div>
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
        Lihat panduan
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-[90] flex items-end justify-center overflow-y-auto bg-[#2A0A0A]/65 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="flipbookTutorialTitle"
          data-lenis-prevent
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              close()
            }
          }}
        >
          <div className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[18px] border border-[#BF3131]/25 bg-[#FFFBF3] shadow-[0_-18px_50px_-30px_rgba(42,10,10,0.6)] sm:rounded-[4px] sm:shadow-[0_24px_60px_-30px_rgba(42,10,10,0.55)]">
            <button
              type="button"
              aria-label="Tutup panduan"
              onClick={close}
              className={`absolute right-2.5 top-2.5 z-10 flex h-10 w-10 items-center justify-center rounded-[2px] text-[#7A5A50] transition hover:bg-[#BF3131]/8 hover:text-[#2A0A0A] ${FOCUS_RING}`}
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

            {/* Banner: perforasi ala film + buku yang dibalik. */}
            <div className="relative overflow-hidden border-b border-[#BF3131]/20 bg-[#FEF3E2] px-5 pb-5 pt-8">
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 flex justify-between px-2.5 py-1.5"
              >
                {Array.from({ length: 22 }).map((_, index) => (
                  <span
                    key={index}
                    className="h-1.5 w-2 rounded-[1px] bg-[#BF3131]/18"
                  />
                ))}
              </div>
              <TutorialBook />
            </div>

            <div className="p-5 sm:p-6">
              <p className="text-[9px] font-bold uppercase tracking-[0.24em] text-[#BF3131]">
                Panduan kamera
              </p>
              <h2
                id="flipbookTutorialTitle"
                className="mt-1.5 text-[1.4rem] font-extrabold leading-[1.05] tracking-[-0.035em] text-[#2A0A0A]"
              >
                Rekam dulu, sisanya otomatis.
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#5B3A32]">
                Kamera siap. Tiga langkah ke flipbook.
              </p>

              <ol className="mt-4 grid gap-2 sm:grid-cols-3">
                {STEPS.map((step, index) => (
                  <li
                    key={step.title}
                    className="relative rounded-[3px] border border-[#BF3131]/20 bg-[#FEF3E2]/60 p-3"
                  >
                    <span
                      aria-hidden="true"
                      className="absolute right-2 top-2 text-[9px] font-bold tabular-nums text-[#BF3131]/35"
                    >
                      0{index + 1}
                    </span>
                    <span className="flex h-7 w-7 items-center justify-center rounded-[2px] bg-[#BF3131] text-[#FEF3E2]">
                      <StepIcon index={index} />
                    </span>
                    <p className="mt-2 text-[13px] font-bold leading-tight text-[#2A0A0A]">
                      {step.title}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-[#7A5A50]">
                      {step.note}
                    </p>
                  </li>
                ))}
              </ol>

              <button
                type="button"
                autoFocus
                onClick={close}
                className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[2px] bg-[#BF3131] px-5 py-3 text-sm font-semibold text-[#FEF3E2] shadow-[3px_3px_0_#7A1C1C] transition duration-200 hover:-translate-y-0.5 hover:bg-[#A02828] hover:shadow-[4px_4px_0_#7A1C1C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFBF3]"
              >
                Siap, mulai rekam
              </button>
              <p className="mt-2.5 flex items-center justify-center gap-1.5 text-[10px] text-[#7A5A50]">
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
      ) : null}
    </>
  )
}
