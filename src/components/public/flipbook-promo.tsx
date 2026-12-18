"use client"

import Image from "next/image"
import Link from "next/link"
import { useCallback, useEffect, useRef, useState } from "react"
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from "react"

const SAMPLES = [
  { src: "/images/m1.jpeg", alt: "dua karakter mainan" },
  { src: "/images/k1.jpeg", alt: "karakter kartun di padang" },
  { src: "/images/m2.jpeg", alt: "karakter mainan berpose" },
  { src: "/images/k2.jpeg", alt: "pemandangan senja" },
  { src: "/images/m3.jpeg", alt: "karakter mainan tertawa" },
  { src: "/images/k3.jpeg", alt: "karakter kartun di malam hari" },
] as const

const FRAME_COUNT = 20

const FRAMES = Array.from({ length: FRAME_COUNT }, (_, index) => {
  const sample = SAMPLES[index % SAMPLES.length]
  return {
    src: sample.src,
    alt: `Contoh halaman flipbook ${index + 1}: ${sample.alt}`,
  }
})

const TURN_MS = 420
const QUICK_TURN_MS = 150
const AUTOPLAY_STEP_MS = 170
const HOLD_DELAY_MS = 320
const HOLD_STEP_MS = 140
const HOLD_TURN_MS = 115
const STACK_LAYERS = 6
const STACK_OFFSET = 2

type Kind = "next" | "prev"

type AnimTurn = {
  mode: "anim"
  kind: Kind
  from: number
  to: number
  duration: number
}

type DragTurn = {
  mode: "drag"
  kind: Kind
  from: number
  to: number
  progress: number
  releasing: { target: 0 | 1; duration: number } | null
}

type Turn = AnimTurn | DragTurn

function pad(value: number): string {
  return String(value).padStart(2, "0")
}

function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  )
}

function timeLabel(index: number): string {
  const seconds = (index / (FRAME_COUNT - 1)) * 6
  return `${seconds.toFixed(1).replace(".", ",")} / 6 dtk`
}

/** Satu halaman kertas putih: foto di kanan, margin jilidan di kiri. */
function FlipbookPage({
  src,
  alt,
  number,
}: {
  src: string
  alt: string
  number: number
}) {
  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden rounded-[2px] bg-white pb-6 pl-[clamp(42px,13%,56px)] pr-4 pt-3.5">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-[clamp(42px,13%,56px)] bg-[linear-gradient(90deg,rgba(42,10,10,0.10),rgba(42,10,10,0.02)_55%,rgba(42,10,10,0.09))]"
      />

      <div className="relative min-h-0 flex-1 overflow-hidden bg-[#FEF3E2] shadow-[0_2px_10px_-4px_rgba(42,10,10,0.35)] ring-1 ring-[#2A0A0A]/10">
        <Image
          src={src}
          alt={alt}
          fill
          draggable={false}
          sizes="(min-width: 1024px) 380px, 80vw"
          className="pointer-events-none object-cover"
        />
      </div>

      <span className="absolute bottom-2 right-3 text-[10px] font-bold tabular-nums leading-none text-[#7A5A50]">
        {pad(number + 1)}
      </span>
    </div>
  )
}

function PlayButton({ className }: { className?: string }) {
  return (
    <Link
      href="/flipbook"
      className={`group inline-flex min-h-12 items-center justify-center gap-2 rounded-[2px] bg-[#BF3131] px-6 py-3.5 text-sm font-semibold text-[#FEF3E2] shadow-[4px_4px_0_#7A1C1C] transition duration-300 hover:-translate-y-0.5 hover:bg-[#A02828] hover:shadow-[5px_5px_0_#7A1C1C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2A0A0A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FEF3E2] sm:text-base ${className ?? ""}`}
    >
      Coba flipbook
      <svg
        aria-hidden="true"
        className="h-5 w-5 transition-transform duration-300 group-hover:translate-x-0.5"
        xmlns="http://www.w3.org/2000/svg"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2"
          d="M14 5l7 7m0 0l-7 7m7-7H3"
        />
      </svg>
    </Link>
  )
}

export function FlipbookPromo() {
  const [page, setPage] = useState(0)
  const [turn, setTurn] = useState<Turn | null>(null)

  const pageRef = useRef(0)
  const busyRef = useRef(false)
  const timeoutRef = useRef<number | null>(null)
  const autoplayIntervalRef = useRef<number | null>(null)
  const autoplayTimeoutRef = useRef<number | null>(null)
  const autoplayStartedRef = useRef(false)
  const holdTimerRef = useRef<number | null>(null)
  const holdIntervalRef = useRef<number | null>(null)
  const pointerRef = useRef<{ id: number; x: number; y: number } | null>(null)
  const dragRef = useRef<{
    kind: Kind
    startX: number
    dist: number
    from: number
    to: number
  } | null>(null)
  const progressRef = useRef(0)
  const lastMoveRef = useRef({ x: 0, t: 0, vx: 0 })
  const modeRef = useRef<"idle" | "pending" | "drag" | "hold">("idle")
  const bookRef = useRef<HTMLDivElement | null>(null)

  const finishTurn = useCallback((target: number) => {
    pageRef.current = target
    setPage(target)
    setTurn(null)
    busyRef.current = false
  }, [])

  const stopAutoplay = useCallback(() => {
    if (autoplayIntervalRef.current !== null) {
      window.clearInterval(autoplayIntervalRef.current)
      autoplayIntervalRef.current = null
    }
    if (autoplayTimeoutRef.current !== null) {
      window.clearTimeout(autoplayTimeoutRef.current)
      autoplayTimeoutRef.current = null
    }
  }, [])

  const clearHold = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current)
      holdTimerRef.current = null
    }
    if (holdIntervalRef.current !== null) {
      window.clearInterval(holdIntervalRef.current)
      holdIntervalRef.current = null
    }
  }, [])

  const flip = useCallback(
    (kind: Kind, duration: number = TURN_MS) => {
      if (busyRef.current) {
        return false
      }
      busyRef.current = true
      const from = pageRef.current
      const to =
        kind === "next"
          ? (from + 1) % FRAME_COUNT
          : (from - 1 + FRAME_COUNT) % FRAME_COUNT
      const safeDuration = prefersReducedMotion() ? 1 : duration
      setTurn({ mode: "anim", kind, from, to, duration: safeDuration })
      timeoutRef.current = window.setTimeout(() => finishTurn(to), safeDuration)
      return true
    },
    [finishTurn]
  )

  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.pointerType === "mouse" && event.button !== 0) {
        return
      }
      if (busyRef.current) {
        return
      }
      stopAutoplay()
      clearHold()
      try {
        event.currentTarget.setPointerCapture(event.pointerId)
      } catch {
        /* pointer capture tidak didukung */
      }
      pointerRef.current = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
      }
      dragRef.current = null
      progressRef.current = 0
      modeRef.current = "pending"

      /* Tahan tombol: halaman disapu cepat sampai dilepas. */
      holdTimerRef.current = window.setTimeout(() => {
        holdTimerRef.current = null
        if (modeRef.current !== "pending") {
          return
        }
        modeRef.current = "hold"
        holdIntervalRef.current = window.setInterval(() => {
          if (modeRef.current === "hold") {
            flip("next", HOLD_TURN_MS)
          }
        }, HOLD_STEP_MS)
      }, HOLD_DELAY_MS)
    },
    [clearHold, flip, stopAutoplay]
  )

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const start = pointerRef.current
      if (!start || start.id !== event.pointerId || modeRef.current === "hold") {
        return
      }
      const dx = event.clientX - start.x
      const dy = event.clientY - start.y

      if (modeRef.current === "pending") {
        if (Math.abs(dx) > 9 && Math.abs(dx) > Math.abs(dy)) {
          clearHold()
          const kind: Kind = dx < 0 ? "next" : "prev"
          const from = pageRef.current
          const to =
            kind === "next"
              ? (from + 1) % FRAME_COUNT
              : (from - 1 + FRAME_COUNT) % FRAME_COUNT
          const rect = event.currentTarget.getBoundingClientRect()
          const dist = Math.max(120, Math.min(rect.width * 0.55, 240))
          busyRef.current = true
          modeRef.current = "drag"
          dragRef.current = { kind, startX: start.x, dist, from, to }
          progressRef.current = 0
          lastMoveRef.current = { x: event.clientX, t: event.timeStamp, vx: 0 }
          setTurn({
            mode: "drag",
            kind,
            from,
            to,
            progress: 0,
            releasing: null,
          })
        }
        return
      }

      if (modeRef.current === "drag" && dragRef.current) {
        const { kind, startX, dist } = dragRef.current
        const pulled =
          (kind === "next" ? startX - event.clientX : event.clientX - startX) - 9
        const progress = Math.max(0, Math.min(1, pulled / dist))
        const last = lastMoveRef.current
        const dt = event.timeStamp - last.t
        if (dt > 0) {
          const direction = kind === "next" ? -1 : 1
          const instant = ((event.clientX - last.x) * direction) / dt
          lastMoveRef.current = {
            x: event.clientX,
            t: event.timeStamp,
            vx: last.vx * 0.4 + instant * 0.6,
          }
        }
        progressRef.current = progress
        setTurn((prev) =>
          prev && prev.mode === "drag" ? { ...prev, progress } : prev
        )
      }
    },
    [clearHold]
  )

  const handlePointerUp = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const start = pointerRef.current
      if (start && start.id !== event.pointerId) {
        return
      }
      pointerRef.current = null
      const mode = modeRef.current
      modeRef.current = "idle"
      clearHold()
      try {
        event.currentTarget.releasePointerCapture(event.pointerId)
      } catch {
        /* pointer capture tidak didukung */
      }

      if (mode === "drag" && dragRef.current) {
        const { dist, from, to } = dragRef.current
        dragRef.current = null
        const progress = progressRef.current
        const speed = Math.max(0, lastMoveRef.current.vx)
        const complete = progress >= 0.3 || speed >= 0.4
        const reduced = prefersReducedMotion()

        if (complete) {
          const remainingPx = (1 - progress) * dist
          const duration = reduced
            ? 1
            : Math.round(
                Math.min(
                  360,
                  Math.max(80, speed > 0.05 ? remainingPx / speed : 200)
                )
              )
          setTurn((prev) =>
            prev && prev.mode === "drag"
              ? { ...prev, releasing: { target: 1, duration } }
              : prev
          )
          timeoutRef.current = window.setTimeout(
            () => finishTurn(to),
            duration + 16
          )
        } else {
          const backDuration = reduced
            ? 1
            : Math.round(
                Math.min(
                  280,
                  Math.max(
                    100,
                    progress > 0.01
                      ? (progress * dist) / Math.max(speed, 0.25)
                      : 160
                  )
                )
              )
          setTurn((prev) =>
            prev && prev.mode === "drag"
              ? { ...prev, releasing: { target: 0, duration: backDuration } }
              : prev
          )
          timeoutRef.current = window.setTimeout(() => {
            setTurn(null)
            busyRef.current = false
          }, backDuration + 16)
        }
        void from
        return
      }

      if (mode === "pending") {
        flip("next", 280)
      }
    },
    [clearHold, finishTurn, flip]
  )

  const handlePointerCancel = useCallback(() => {
    clearHold()
    pointerRef.current = null
    dragRef.current = null
    modeRef.current = "idle"
    if (busyRef.current) {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current)
        timeoutRef.current = null
      }
      busyRef.current = false
      setTurn(null)
    }
  }, [clearHold])

  const handleKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      if (event.key === "ArrowRight") {
        event.preventDefault()
        stopAutoplay()
        flip("next", 300)
      } else if (event.key === "ArrowLeft") {
        event.preventDefault()
        stopAutoplay()
        flip("prev", 300)
      }
    },
    [flip, stopAutoplay]
  )

  const jumpTo = useCallback(
    (index: number) => {
      stopAutoplay()
      clearHold()
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current)
        timeoutRef.current = null
      }
      busyRef.current = false
      pointerRef.current = null
      dragRef.current = null
      modeRef.current = "idle"
      progressRef.current = 0
      pageRef.current = index
      setTurn(null)
      setPage(index)
    },
    [clearHold, stopAutoplay]
  )

  /* Preload frame supaya halaman tidak berkedip saat dibalik. */
  useEffect(() => {
    SAMPLES.forEach((sample) => {
      const image = new window.Image()
      image.src = sample.src
    })
  }, [])

  useEffect(() => {
    return () => {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current)
      }
      if (autoplayIntervalRef.current !== null) {
        window.clearInterval(autoplayIntervalRef.current)
      }
      if (autoplayTimeoutRef.current !== null) {
        window.clearTimeout(autoplayTimeoutRef.current)
      }
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current)
      }
      if (holdIntervalRef.current !== null) {
        window.clearInterval(holdIntervalRef.current)
      }
    }
  }, [])

  /* Saat buku pertama terlihat: balik cepat satu putaran lalu berhenti. */
  useEffect(() => {
    const node = bookRef.current
    if (!node || typeof IntersectionObserver !== "function") {
      return
    }
    if (prefersReducedMotion()) {
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) {
          return
        }
        observer.disconnect()
        if (autoplayStartedRef.current) {
          return
        }
        /* Beri jeda supaya animasi masuk buku selesai dulu sebelum halaman
         * mulai disapu otomatis. */
        autoplayTimeoutRef.current = window.setTimeout(() => {
          autoplayTimeoutRef.current = null
          if (autoplayStartedRef.current) return
          autoplayStartedRef.current = true
          autoplayIntervalRef.current = window.setInterval(() => {
            if (pageRef.current >= FRAME_COUNT - 1) {
              stopAutoplay()
              return
            }
            flip("next", QUICK_TURN_MS)
          }, AUTOPLAY_STEP_MS)
        }, 1000)
      },
      { threshold: 0.35 }
    )

    observer.observe(node)
    return () => observer.disconnect()
  }, [flip, stopAutoplay])

  const baseIndex = turn
    ? turn.kind === "next"
      ? turn.to
      : turn.from
    : page
  const leafIndex = turn ? (turn.kind === "next" ? turn.from : turn.to) : null
  const baseFrame = FRAMES[baseIndex]

  const dragTurn = turn && turn.mode === "drag" ? turn : null
  const dragProgress = dragTurn
    ? dragTurn.releasing
      ? dragTurn.releasing.target
      : dragTurn.progress
    : 0
  const shown = dragTurn
    ? dragTurn.kind === "next"
      ? dragProgress
      : 1 - dragProgress
    : 0
  const foldOpacity = 0.16 + 0.42 * Math.sin(Math.PI * shown)
  const baseShadeOpacity = 0.45 * Math.sin(Math.PI * shown)

  return (
    <section
      id="flipbook"
      className="relative isolate scroll-mt-28 overflow-hidden bg-[#FEF3E2] font-['Poppins'] text-[#2A0A0A]"
    >
      <div
        aria-hidden="true"
        className="lab-paper pointer-events-none absolute inset-0 opacity-70"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 top-8 h-[420px] w-[420px] rounded-full bg-[#BF3131]/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 bottom-0 h-72 w-72 rounded-full bg-[#F16767]/10 blur-3xl"
      />

      <div className="relative mx-auto max-w-7xl px-5 py-12 sm:px-6 lg:px-14 lg:py-16">
        <div className="flex flex-col items-start gap-8 lg:grid lg:grid-cols-[42%_58%] lg:items-center lg:gap-0">
          {/* Teks desktop */}
          <div className="hidden lg:flex lg:flex-col lg:items-start lg:pr-10">
            <span
              suppressHydrationWarning
              data-aos="lab-focus"
              data-aos-duration="900"
              className="inline-flex items-center gap-2 border-l-2 border-[#BF3131] pl-3 text-[10px] font-bold uppercase tracking-[0.24em] text-[#BF3131]"
            >
              Flipbook · 20 halaman
            </span>
            <h2
              suppressHydrationWarning
              data-aos="lab-sweep"
              data-aos-duration="1100"
              data-aos-delay="80"
              className="mt-4 text-[2.9rem] font-extrabold leading-[0.98] tracking-[-0.03em] text-[#2A0A0A]"
            >
              Rekam 6 detik.
              <br />
              <span className="text-[#BF3131]">Balik sendiri.</span>
            </h2>
            <p
              suppressHydrationWarning
              data-aos="lab-focus"
              data-aos-duration="1000"
              data-aos-delay="160"
              className="mt-5 max-w-md text-lg leading-relaxed text-[#5A342C]"
            >
              20 foto, jadi 1 buku. Geser halaman atau tahan untuk menyapu
              cepat, lalu unduh sebagai PNG atau GIF.
            </p>
            <div
              suppressHydrationWarning
              data-aos="lab-focus"
              data-aos-duration="900"
              data-aos-delay="220"
              className="mt-5 flex flex-wrap gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-[#7A3E32]"
            >
              {["20 halaman", "6 detik", "PNG + GIF"].map((chip) => (
                <span
                  key={chip}
                  className="border border-[#BF3131]/20 bg-[#FFFBF3]/80 px-2.5 py-1"
                >
                  {chip}
                </span>
              ))}
            </div>
            <div
              suppressHydrationWarning
              data-aos="lab-pop"
              data-aos-duration="1000"
              data-aos-delay="300"
              className="mt-7"
            >
              <PlayButton />
            </div>
          </div>

          {/* Teks mobile */}
          <div className="lg:hidden">
            <span
              suppressHydrationWarning
              data-aos="lab-focus"
              data-aos-duration="900"
              className="inline-flex items-center gap-2 border-l-2 border-[#BF3131] pl-3 text-[10px] font-bold uppercase tracking-[0.24em] text-[#BF3131]"
            >
              Flipbook · 20 halaman
            </span>
            <h2
              suppressHydrationWarning
              data-aos="lab-sweep"
              data-aos-duration="1000"
              data-aos-delay="80"
              className="mt-3 text-[2.4rem] font-extrabold leading-[0.98] tracking-[-0.03em] text-[#2A0A0A]"
            >
              Rekam 6 detik.
              <br />
              <span className="text-[#BF3131]">Balik sendiri.</span>
            </h2>
            <p
              suppressHydrationWarning
              data-aos="lab-focus"
              data-aos-duration="900"
              data-aos-delay="140"
              className="mt-3 text-base leading-relaxed text-[#5A342C]"
            >
              20 foto, jadi 1 buku. Geser halaman atau tahan untuk menyapu
              cepat.
            </p>
          </div>

          {/* Buku + strip frame di atas panel meja kerja */}
          <div className="flex w-full flex-col items-center lg:justify-center">
            <div className="relative w-full max-w-[520px]">
              <div
                suppressHydrationWarning
                data-aos="lab-develop"
                data-aos-duration="1100"
                data-aos-delay="80"
                className="relative overflow-hidden rounded-[22px] border border-[#BF3131]/20 bg-[#FFFBF3]/85 px-4 pb-4 pt-7 shadow-[0_34px_70px_-46px_rgba(42,10,10,0.55)] sm:px-6 sm:pb-5 sm:pt-8"
              >
                <div
                  aria-hidden="true"
                  className="lab-dots pointer-events-none absolute inset-0 opacity-50"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-4 top-4 h-4 w-4 border-l-2 border-t-2 border-[#BF3131]/35"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-4 top-4 h-4 w-4 border-r-2 border-t-2 border-[#BF3131]/35"
                />

                <div
                  suppressHydrationWarning
                  data-aos="lab-hang"
                  data-aos-duration="1200"
                  data-aos-delay="200"
                  className="relative flex w-full justify-center px-3 pb-1 pt-3"
                >
                  {/* Bayangan lembut dan lebar di atas meja */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-7 bottom-0 h-9 rounded-[50%] bg-[#2A0A0A]/25 blur-2xl"
                  />

                  <div
                    ref={bookRef}
                    role="group"
                    aria-roledescription="buku flipbook"
                    aria-label="Buku flipbook mini 20 halaman. Geser atau tarik ujung kanan bawah untuk membalik. Tahan untuk menyapu cepat. Bisa juga dengan tombol panah keyboard."
                    tabIndex={0}
                    onKeyDown={handleKeyDown}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerCancel}
                    onDragStart={(event) => event.preventDefault()}
                    className="landing-fb-book relative w-full max-w-[440px] -rotate-[5deg] cursor-grab touch-pan-y select-none rounded-[2px] drop-shadow-[0_30px_36px_rgba(42,10,10,0.22)] outline-none transition-shadow duration-300 active:cursor-grabbing focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-4 focus-visible:ring-offset-[#FEF3E2]"
                  >
                {/* Tebal tumpukan: 6 lapis kertas, bergeser 2px ke kanan dan bawah */}
                {Array.from({ length: STACK_LAYERS }, (_, index) => {
                  const layer = STACK_LAYERS - index
                  return (
                    <span
                      key={layer}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-[2px] border border-[#2A0A0A]/10 bg-white shadow-[0_1px_2px_rgba(42,10,10,0.06)]"
                      style={{
                        transform: `translate(${layer * STACK_OFFSET}px, ${layer * STACK_OFFSET}px)`,
                      }}
                    />
                  )
                })}

                {/* Halaman buku */}
                <div className="relative aspect-[3/2] w-full [perspective:1600px]">
                  <div className="relative h-full w-full overflow-hidden rounded-[2px] border border-[#2A0A0A]/12 shadow-[0_10px_24px_-14px_rgba(42,10,10,0.45)]">
                    <FlipbookPage
                      key={`base-${baseIndex}`}
                      src={baseFrame.src}
                      alt={baseFrame.alt}
                      number={baseIndex}
                    />

                    {/* Bayangan lipatan di halaman dasar */}
                    {dragTurn ? (
                      <span
                        aria-hidden="true"
                        className="landing-fb-shade pointer-events-none absolute inset-0 z-10"
                        style={{ opacity: baseShadeOpacity }}
                      />
                    ) : null}

                    {turn && leafIndex !== null ? (
                      <div
                        key={`leaf-${turn.mode}-${turn.kind}-${turn.from}-${turn.to}`}
                        aria-hidden="true"
                        className={`landing-fb-leaf absolute inset-0 z-20 ${
                          turn.mode === "anim"
                            ? turn.kind === "next"
                              ? "landing-fb-leaf--next"
                              : "landing-fb-leaf--prev"
                            : ""
                        }`}
                        style={
                          turn.mode === "anim"
                            ? { animationDuration: `${turn.duration}ms` }
                            : {
                                transform: `rotateY(${-180 * shown}deg)`,
                                transition: turn.releasing
                                  ? `transform ${turn.releasing.duration}ms cubic-bezier(0.22, 0.8, 0.2, 1)`
                                  : "none",
                              }
                        }
                      >
                        <div className="landing-fb-face absolute inset-0 overflow-hidden rounded-[2px] shadow-[0_12px_26px_-14px_rgba(42,10,10,0.5)]">
                          <FlipbookPage
                            src={FRAMES[leafIndex].src}
                            alt=""
                            number={leafIndex}
                          />
                          <span
                            aria-hidden="true"
                            className={`landing-fb-fold pointer-events-none absolute inset-0 ${
                              turn.mode === "anim"
                                ? "landing-fb-fold--pulse"
                                : ""
                            }`}
                            style={
                              turn.mode === "anim"
                                ? { animationDuration: `${turn.duration}ms` }
                                : {
                                    opacity: foldOpacity,
                                    transition: turn.releasing
                                      ? `opacity ${turn.releasing.duration}ms cubic-bezier(0.22, 0.8, 0.2, 1)`
                                      : "none",
                                  }
                            }
                          />
                        </div>
                        <div className="landing-fb-face landing-fb-face--back absolute inset-0 rounded-[2px] border border-[#2A0A0A]/10 bg-[#FBF4E8]">
                          <span
                            aria-hidden="true"
                            className="lab-dots-cream absolute inset-0 opacity-25"
                          />
                        </div>
                      </div>
                    ) : null}

                    {/* Sudut kanan bawah yang bisa ditarik */}
                    <span aria-hidden="true" className="landing-fb-curl" />
                  </div>
                </div>

                {/* Penjepit kertas hitam di kiri atas */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 68"
                  className="pointer-events-none absolute -left-1 -top-5 z-30 h-[64px] w-[22px] rotate-[3deg] drop-shadow-[0_2px_2px_rgba(42,10,10,0.25)]"
                  fill="none"
                  stroke="#1E1210"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M8 20v33a5 5 0 0 0 10 0V15a8 8 0 0 0-16 0v41a10.5 10.5 0 0 0 21 0V24" />
                </svg>
                  </div>
                </div>

                {/* Strip 20 frame */}
                <div
                  suppressHydrationWarning
                  data-aos="lab-focus"
                  data-aos-duration="1000"
                  data-aos-delay="360"
                  className="relative mt-4 flex w-full items-end gap-3 px-1 sm:px-3"
                >
              <div
                role="group"
                aria-label="Pilih halaman flipbook"
                className="flex min-w-0 flex-1 items-end gap-[3px] pt-3"
              >
                {FRAMES.map((frame, index) => {
                  const active = index === baseIndex
                  return (
                    <button
                      key={index}
                      type="button"
                      onClick={() => jumpTo(index)}
                      aria-label={`Halaman ${index + 1}`}
                      aria-current={active ? "true" : undefined}
                      className={`relative aspect-square min-w-0 flex-1 overflow-hidden rounded-[2px] border bg-white transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-1 ${
                        active
                          ? "z-10 -translate-y-1.5 border-[#BF3131] shadow-[0_4px_8px_rgba(42,10,10,0.3)] ring-2 ring-[#BF3131]"
                          : "border-[#2A0A0A]/20 opacity-70 hover:-translate-y-0.5 hover:opacity-100"
                      }`}
                    >
                      <Image
                        src={frame.src}
                        alt=""
                        fill
                        draggable={false}
                        sizes="32px"
                        className="pointer-events-none object-cover"
                      />
                    </button>
                  )
                })}
              </div>

              <div className="shrink-0 text-right leading-none">
                <p className="text-sm font-extrabold tabular-nums text-[#2A0A0A]">
                  {pad(baseIndex + 1)}
                  <span className="font-bold text-[#7A5A50]">/20</span>
                </p>
                <p className="mt-1 text-[10px] font-semibold tabular-nums text-[#7A5A50]">
                  {timeLabel(baseIndex)}
                </p>
              </div>
                </div>

                <p className="sr-only">
                  Geser ke kiri atau kanan, tarik sudut kanan bawah, tahan untuk
                  menyapu cepat, atau gunakan tombol panah keyboard. Bisa juga
                  pilih halaman lewat strip frame.
                </p>
              </div>
            </div>
          </div>

          {/* Tombol mobile, urut setelah buku */}
          <div
            suppressHydrationWarning
            data-aos="lab-pop"
            data-aos-duration="1000"
            data-aos-delay="300"
            className="lg:hidden"
          >
            <PlayButton />
          </div>
        </div>
      </div>
    </section>
  )
}
