"use client"

import Image from "next/image"
import Link from "next/link"
import { useCallback, useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"

import type { TestimonialItem } from "@/lib/testimonials/types"

const EMOJIS_BY_RATING: Record<number, string[]> = {
  5: ["😍", "🤩", "⭐", "🎉", "💖", "👏"],
  4: ["😊", "👍", "😄", "🙂", "💙"],
  3: ["😐", "👌", "🙂"],
  2: ["😕", "👎"],
  1: ["😞", "👎", "😔"],
}

const ROTATIONS = [
  "-rotate-1",
  "rotate-1",
  "rotate-0",
  "-rotate-[0.5deg]",
  "rotate-[0.5deg]",
  "rotate-0",
] as const

function pickEmoji(emoji: string | null, rating: number): string {
  if (emoji) return emoji
  const list = EMOJIS_BY_RATING[rating] ?? EMOJIS_BY_RATING[5] ?? ["⭐"]
  return list[0] ?? "⭐"
}

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString("id-ID", {
    year: "numeric",
    month: "short",
    day: "numeric",
  })
}
const HOVER_SPEED = 0.25 // 1 = normal, makin kecil makin lambat

function Stars({ rating }: { rating: number }) {
  return (
    <span
      className="inline-flex items-center gap-0.5"
      aria-label={`Rating ${rating} dari 5`}
    >
      {Array.from({ length: 5 }).map((_, index) => (
        <svg
          key={index}
          aria-hidden="true"
          className={`h-3 w-3 sm:h-3.5 sm:w-3.5 ${
            index < rating ? "fill-[#BF3131]" : "fill-[#BF3131]/20"
          }`}
          viewBox="0 0 20 20"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118L2.92 10.1c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
        </svg>
      ))}
    </span>
  )
}

function TestimonialMeta({ testimonial }: { testimonial: TestimonialItem }) {
  const name = testimonial.name?.trim() || "Tamu PanoriCam"
  const initial = name.charAt(0).toUpperCase()

  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-2">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#BF3131] text-[11px] font-bold text-[#FEF3E2] sm:h-8 sm:w-8 sm:text-xs">
          {initial}
        </div>
        <div className="min-w-0">
          <h3 className="truncate text-[11px] font-bold text-[#2A0A0A] sm:text-xs">
            {name}
          </h3>
          <p className="truncate text-[8px] font-semibold uppercase tracking-[0.12em] text-[#9A6B5E] sm:text-[9px] sm:tracking-[0.18em]">
            {formatDate(testimonial.created_at)}
          </p>
        </div>
      </div>
      <span
        aria-hidden="true"
        className="flex h-6 w-6 shrink-0 items-center justify-center border border-[#BF3131]/20 bg-[#FEF3E2] text-xs sm:h-7 sm:w-7 sm:text-sm"
      >
        {pickEmoji(testimonial.emoji, testimonial.rating)}
      </span>
    </div>
  )
}

function TestimonialFrameTag({
  testimonial,
}: {
  testimonial: TestimonialItem
}) {
  const isFlipbook = testimonial.source === "flipbook"
  const label = isFlipbook
    ? "Flipbook · 20 halaman"
    : testimonial.frame
      ? `Frame: ${testimonial.frame.name}`
      : "Photobooth"

  return (
    <div className="mt-auto pt-2 sm:pt-3">
      <div className="flex items-center justify-between gap-2 border-t border-dashed border-[#BF3131]/20 pt-2 sm:gap-3 sm:pt-3">
        <span className="truncate text-[8px] font-bold uppercase tracking-[0.1em] text-[#BF3131] sm:text-[9px] sm:tracking-[0.12em]">
          {label}
        </span>
      </div>
    </div>
  )
}

function TestimonialCard({
  testimonial,
  index,
  duplicate,
  onOpen,
}: {
  testimonial: TestimonialItem
  index: number
  duplicate: boolean
  onOpen: () => void
}) {
  const name = testimonial.name?.trim() || "Tamu PanoriCam"
  const isFlipbook = testimonial.source === "flipbook"
  const rotation = ROTATIONS[index % ROTATIONS.length]
  const isPhoto = Boolean(testimonial.photo_url)

  return (
    <article
      className={`relative shrink-0 ${rotation} ${
        isPhoto ? "w-[164px] sm:w-[228px]" : "w-[178px] sm:w-[248px]"
      }`}
    >
      <button
        type="button"
        onClick={onOpen}
        tabIndex={duplicate ? -1 : undefined}
        aria-label={`Baca testimoni dari ${name}`}
        aria-haspopup="dialog"
        className={`group relative flex w-full flex-col border text-left transition duration-300 hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FEF3E2] ${
          isPhoto
            ? "border-[#BF3131]/25 bg-[#FFFBF3] p-2 shadow-[3px_3px_0_rgba(191,49,49,0.08)] hover:border-[#BF3131]/55 hover:shadow-[5px_5px_0_rgba(191,49,49,0.14)] sm:p-2.5"
            : "min-h-[150px] border-[#BF3131]/20 bg-[#FFFBF3] p-3.5 shadow-[3px_3px_0_rgba(191,49,49,0.06)] hover:border-[#BF3131]/50 hover:shadow-[5px_5px_0_rgba(191,49,49,0.12)] sm:min-h-[176px] sm:p-4"
        }`}
      >
        {isFlipbook ? (
          <span
            aria-hidden="true"
            className="absolute -top-2 right-4 rotate-2 border border-[#BF3131]/25 bg-[#BF3131] px-1.5 py-0.5 text-[7px] font-bold uppercase tracking-[0.14em] text-[#FEF3E2] shadow-[2px_2px_0_#7A1C1C] sm:right-6 sm:px-2 sm:text-[8px]"
          >
            Flipbook
          </span>
        ) : null}
        <span
          aria-hidden="true"
          className="absolute -top-2 left-5 h-3 w-12 -rotate-2 bg-[#F16767]/20 sm:left-8 sm:h-4 sm:w-16"
        />

        {isPhoto ? (
          <>
            <div className="relative flex h-[196px] items-center justify-center overflow-hidden border border-[#2A0A0A]/10 bg-[#F6E7D0] p-1.5 sm:h-[264px] sm:p-2">
              <Image
                src={testimonial.photo_url ?? ""}
                alt={`Fotostrip ${name}`}
                fill
                sizes="(max-width: 640px) 50vw, 320px"
                loading="lazy"
                className="object-contain"
              />
            </div>

            <div className="mt-2.5 sm:mt-3">
              <TestimonialMeta testimonial={testimonial} />
            </div>

            <div className="mt-2">
              <Stars rating={testimonial.rating} />
            </div>

            <p className="mt-1.5 line-clamp-2 min-h-[32px] text-[11px] leading-snug text-[#4A2A22] sm:min-h-[36px] sm:text-xs">
              {testimonial.caption?.trim() || testimonial.message}
            </p>

            <TestimonialFrameTag testimonial={testimonial} />
          </>
        ) : (
          <>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-3 top-0 select-none font-serif text-[56px] leading-none text-[#BF3131]/15 sm:right-4 sm:text-[72px]"
            >
              &rdquo;
            </span>

            <div className="relative">
              <Stars rating={testimonial.rating} />
            </div>

            <p className="relative mt-2 line-clamp-3 min-h-[52px] text-[11px] leading-relaxed text-[#3A1B14] sm:min-h-[64px] sm:text-[13px]">
              {testimonial.caption?.trim() || testimonial.message}
            </p>

            <div className="relative mt-3">
              <TestimonialMeta testimonial={testimonial} />
            </div>

            <TestimonialFrameTag testimonial={testimonial} />
          </>
        )}
      </button>
    </article>
  )
}

export function TestimonialMarquee({ items }: { items: TestimonialItem[] }) {
  const [selected, setSelected] = useState<number | null>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const rateRef = useRef(1)
  const targetRef = useRef(1)
  const frameRef = useRef(0)
  const stepRef = useRef<() => void>(() => {})
  const dragRef = useRef({
    active: false,
    pointerId: -1,
    startX: 0,
    startScrollLeft: 0,
    moved: false,
  })
  const pausedRef = useRef(false)

  const step = useCallback(() => {
    const animation = trackRef.current?.getAnimations()[0]
    if (!animation) return

    const diff = targetRef.current - rateRef.current
    rateRef.current =
      Math.abs(diff) < 0.005 ? targetRef.current : rateRef.current + diff * 0.1
    animation.playbackRate = rateRef.current

    if (rateRef.current !== targetRef.current) {
      frameRef.current = requestAnimationFrame(() => stepRef.current())
    }
  }, [])

  useEffect(() => {
    stepRef.current = step
  }, [step])

  const setSpeed = useCallback(
    (target: number) => {
      targetRef.current = target
      cancelAnimationFrame(frameRef.current)
      frameRef.current = requestAnimationFrame(step)
    },
    [step],
  )

  useEffect(() => {
    return () => cancelAnimationFrame(frameRef.current)
  }, [])

  useEffect(() => {
    if (selected === null) return

    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelected(null)
    }
    window.addEventListener("keydown", onKeyDown)

    const focusTimer = window.setTimeout(() => closeRef.current?.focus(), 0)

    return () => {
      document.body.style.overflow = originalOverflow
      window.removeEventListener("keydown", onKeyDown)
      window.clearTimeout(focusTimer)
    }
  }, [selected])

  // Auto-scroll manual (scrollLeft) dengan kecepatan/hover sama seperti sebelumnya.
  // CSS animation track tetap ada; kita sinkronkan posisi lewat scroll container.
  useEffect(() => {
    const el = scrollerRef.current
    if (!el || items.length === 0) return

    const repeatCount =
      items.length === 1 ? 6 : items.length < 4 ? 3 : items.length < 6 ? 2 : 1
    const loopCount = items.length * repeatCount
    const durationSec = Math.max(38, loopCount * 6)

    let raf = 0
    let last: number | null = null
    if (el.scrollLeft <= 0) el.scrollLeft = 1

    const tick = (time: number) => {
      if (last === null) last = time
      const dt = Math.min(time - last, 50)
      last = time

      if (!pausedRef.current && !dragRef.current.active) {
        const half = el.scrollWidth / 2
        const baseSpeed = half > 0 ? half / durationSec : 0
        // rateRef.current mengikuti hover easing yang sudah ada (1 normal, HOVER_SPEED saat hover)
        el.scrollLeft += baseSpeed * rateRef.current * (dt / 1000)
      }

      const half = el.scrollWidth / 2
      if (half > 0) {
        if (el.scrollLeft >= half) el.scrollLeft -= half
        else if (el.scrollLeft <= 0) el.scrollLeft = half - 1
      }

      raf = requestAnimationFrame(tick)
    }

    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [items.length])

  const closeModal = useCallback(() => setSelected(null), [])

  if (items.length === 0) return null

  const repeat =
    items.length === 1 ? 6 : items.length < 4 ? 3 : items.length < 6 ? 2 : 1
  const loopItems = Array.from({ length: repeat }, () => items).flat()
  const duration = Math.max(38, loopItems.length * 6)
  const current = selected !== null ? items[selected] : null

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    const el = scrollerRef.current
    if (!el || event.pointerType !== "mouse") return
    if (event.button !== 0) return
    dragRef.current = {
      active: true,
      pointerId: event.pointerId,
      startX: event.clientX,
      startScrollLeft: el.scrollLeft,
      moved: false,
    }
    pausedRef.current = true
    el.setPointerCapture(event.pointerId)
  }

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const el = scrollerRef.current
    const drag = dragRef.current
    if (!el || !drag.active || drag.pointerId !== event.pointerId) return
    const dx = event.clientX - drag.startX
    if (Math.abs(dx) > 6) drag.moved = true
    el.scrollLeft = drag.startScrollLeft - dx
  }

  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const el = scrollerRef.current
    const drag = dragRef.current
    if (!el || !drag.active || drag.pointerId !== event.pointerId) return
    if (el.hasPointerCapture(event.pointerId)) {
      el.releasePointerCapture(event.pointerId)
    }
    drag.active = false
    window.setTimeout(() => {
      drag.moved = false
      if (el.matches(":hover")) {
        pausedRef.current = true
        setSpeed(HOVER_SPEED)
      } else {
        pausedRef.current = false
        setSpeed(1)
      }
    }, 0)
  }

  return (
    <>
      <div
        className="lab-marquee relative overflow-hidden border-y-4 border-[#BF3131] bg-[#FFFBF3] py-2"
        onMouseEnter={() => {
          pausedRef.current = true
          setSpeed(HOVER_SPEED)
        }}
        onMouseLeave={() => {
          dragRef.current.active = false
          dragRef.current.moved = false
          pausedRef.current = false
          setSpeed(1)
        }}
        onFocusCapture={() => {
          pausedRef.current = true
          setSpeed(HOVER_SPEED)
        }}
        onBlurCapture={(event) => {
          const next = event.relatedTarget as Node | null
          if (!event.currentTarget.contains(next) && !dragRef.current.active) {
            pausedRef.current = false
            setSpeed(1)
          }
        }}
      >
        <div
          aria-hidden="true"
          className="lab-paper absolute inset-0 opacity-40"
        />

        {/* Wrapper diam: fade tipis kiri-kanan + ruang vertikal agar kartu tidak terpotong */}
        <div className="relative py-4 [--fade:10px] [-webkit-mask-image:linear-gradient(to_right,transparent,#000_var(--fade),#000_calc(100%_-_var(--fade)),transparent)] [mask-image:linear-gradient(to_right,transparent,#000_var(--fade),#000_calc(100%_-_var(--fade)),transparent)] sm:py-5 sm:[--fade:28px]">
          <div
            ref={scrollerRef}
            className="relative overflow-x-auto overflow-y-hidden [overscroll-behavior-x:contain] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            style={{ cursor: "grab", touchAction: "pan-x" }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onTouchStart={() => {
              pausedRef.current = true
            }}
            onTouchEnd={() => {
              window.setTimeout(() => {
                if (!dragRef.current.active) pausedRef.current = false
              }, 300)
            }}
          >
            <div
              ref={trackRef}
              className="lab-marquee-track relative flex w-max"
              style={{
                animationDuration: `${duration}s`,
                animationPlayState: "running",
                animationName: "none",
              }}
            >
              {[0, 1].map((group) => (
                <div
                  key={group}
                  className="flex shrink-0 items-center"
                  aria-hidden={group === 1 ? true : undefined}
                >
                  {loopItems.map((testimonial, index) => (
                    <div
                      key={`${group}-${testimonial.id}-${index}`}
                      className="mx-1.5 flex sm:mx-2"
                    >
                      <TestimonialCard
                        testimonial={testimonial}
                        index={index}
                        duplicate={group === 1}
                        onOpen={() => {
                          if (dragRef.current.moved) return
                          setSelected(index % items.length)
                        }}
                      />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {current
        ? createPortal(
            <div
              data-lenis-prevent
              className="fixed inset-0 z-50 flex items-end justify-center bg-[#2A0A0A]/65 p-0 backdrop-blur-sm sm:items-center sm:p-4"
              role="dialog"
              aria-modal="true"
              aria-labelledby="testimonial-dialog-title"
              onClick={(event) => {
                if (event.target === event.currentTarget) closeModal()
              }}
            >
              <div
                data-lenis-prevent
                className="relative max-h-[90svh] w-full max-w-lg overflow-y-auto rounded-t-[16px] border border-[#BF3131]/30 bg-[#FEF3E2] p-5 shadow-[0_-18px_50px_-30px_rgba(42,10,10,0.45)] sm:max-h-[90vh] sm:rounded-[2px] sm:p-8 sm:shadow-[10px_10px_0_rgba(42,10,10,0.25)]"
              >
                <button
                  ref={closeRef}
                  type="button"
                  onClick={closeModal}
                  aria-label="Tutup testimoni"
                  className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center border border-[#BF3131]/25 bg-[#FFFBF3] text-2xl leading-none text-[#BF3131] transition hover:bg-[#FEF3E2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FEF3E2] sm:right-4 sm:top-4"
                >
                  ×
                </button>

                <h2
                  id="testimonial-dialog-title"
                  className="mt-3 pr-12 text-2xl font-extrabold leading-tight tracking-[-0.04em] text-[#2A0A0A] sm:mt-4 sm:text-3xl"
                >
                  {current.name?.trim() || "Tamu PanoriCam"}
                </h2>

                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <Stars rating={current.rating} />
                  <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#9A6B5E]">
                    {formatDate(current.created_at)}
                  </span>
                </div>

                {current.photo_url ? (
                  <div className="relative mt-5 border border-[#BF3131]/25 bg-[#FFFBF3] p-2">
                    <Image
                      src={current.photo_url}
                      alt={`Fotostrip ${current.name?.trim() || "Tamu PanoriCam"}`}
                      width={800}
                      height={600}
                      sizes="(max-width: 640px) 90vw, 800px"
                      className="mx-auto max-h-[60vh] w-auto object-contain"
                    />
                  </div>
                ) : null}

                {current.caption?.trim() ? (
                  <p className="mt-5 border-l-2 border-[#BF3131] pl-3 text-[15px] font-semibold leading-relaxed text-[#2A0A0A] sm:mt-6 sm:text-base">
                    {current.caption}
                  </p>
                ) : null}

                <p
                  className={`${
                    current.caption?.trim()
                      ? "mt-2 text-xs sm:text-sm"
                      : "mt-5 text-[15px] sm:mt-6 sm:text-base"
                  } leading-relaxed text-[#4A2A22]`}
                >
                  {current.message ?? ""}
                </p>

                <div className="mt-5 flex flex-col items-stretch gap-3 border-t border-dashed border-[#BF3131]/25 pt-4 sm:mt-6 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#BF3131]">
                    {current.source === "flipbook"
                      ? "Flipbook · 20 halaman"
                      : current.frame
                        ? `Frame: ${current.frame.name}`
                        : "Photobooth"}
                  </span>
                  <Link
                    href={current.source === "flipbook" ? "/flipbook" : "/frame"}
                    onClick={closeModal}
                    className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[2px] bg-[#BF3131] px-5 py-3 text-sm font-semibold text-[#FEF3E2] shadow-[3px_3px_0_#7A1C1C] transition hover:-translate-y-0.5 hover:bg-[#A02828] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FEF3E2] sm:min-h-11 sm:w-auto"
                  >
                    {current.source === "flipbook"
                      ? "Coba flipbook"
                      : "Coba frame ini"}
                    <svg
                      aria-hidden="true"
                      className="h-4 w-4"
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
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
