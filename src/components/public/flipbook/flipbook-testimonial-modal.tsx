"use client"

import { useEffect, useId, useRef, useState } from "react"
import { createPortal } from "react-dom"

const EMOJIS = ["😊", "😍", "🤩", "😎", "🥰"] as const

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFBF3]"

const INPUT_CLASS = `min-h-11 w-full rounded-[2px] border border-[#BF3131]/30 bg-[#FFFBF3] px-3 py-2.5 text-sm text-[#2A0A0A] placeholder:text-[#9A7568] transition focus:border-[#BF3131] focus:outline-none focus:ring-2 focus:ring-[#BF3131]/20`

function StarIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={`h-7 w-7 ${filled ? "text-[#BF3131]" : "text-[#BF3131]/25"}`}
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    >
      <path d="M12 3.6l2.5 5.1 5.6.8-4.1 4 1 5.6-5-2.7-5 2.7 1-5.6-4.1-4 5.6-.8z" />
    </svg>
  )
}

export function FlipbookTestimonialModal({
  onClose,
  onSubmitted,
}: {
  onClose: () => void
  onSubmitted?: () => void
}) {
  const titleId = useId()
  const [rating, setRating] = useState(0)
  const [emoji, setEmoji] = useState("")
  const [name, setName] = useState("")
  const [message, setMessage] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation()
        onCloseRef.current()
      }
    }
    window.addEventListener("keydown", onKeyDown, true)
    return () => window.removeEventListener("keydown", onKeyDown, true)
  }, [])

  if (typeof document === "undefined") return null

  async function submit() {
    if (submitting) return
    if (rating === 0) {
      setError("Pilih rating dulu, ya.")
      return
    }
    if (name.trim().length < 2) {
      setError("Isi nama dulu (minimal 2 karakter).")
      return
    }
    if (message.trim().length < 10) {
      setError("Tulis testimoni minimal 10 karakter.")
      return
    }
    if (!emoji) {
      setError("Pilih satu emoji dulu, ya.")
      return
    }

    setError(null)
    setSubmitting(true)
    try {
      const response = await fetch("/api/testimonials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rating,
          emoji,
          name: name.trim(),
          message: message.trim(),
          source: "flipbook",
          frame_id: null,
          photo_consent: false,
          photo_path: null,
        }),
      })
      const data = (await response.json()) as {
        success?: boolean
        message?: string
      }
      if (!response.ok || !data.success) {
        setError(data.message ?? "Gagal mengirim testimoni. Silakan coba lagi.")
        return
      }
      onSubmitted?.()
      onClose()
    } catch {
      setError("Terjadi kesalahan saat mengirim testimoni. Silakan coba lagi.")
    } finally {
      setSubmitting(false)
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-end justify-center overflow-y-auto bg-[#2A0A0A]/65 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[16px] border border-[#BF3131]/25 bg-[#FFFBF3] p-5 shadow-[0_-18px_50px_-30px_rgba(42,10,10,0.6)] sm:rounded-[3px] sm:p-7 sm:shadow-[0_24px_60px_-30px_rgba(42,10,10,0.55)]">
        <button
          type="button"
          aria-label="Tutup"
          onClick={onClose}
          className={`absolute right-2.5 top-2.5 flex h-11 w-11 items-center justify-center rounded-[2px] text-[#7A5A50] transition hover:bg-[#BF3131]/8 hover:text-[#2A0A0A] ${FOCUS_RING}`}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-5 w-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>

        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#BF3131]">
          Flipbook
        </p>
        <h2
          id={titleId}
          className="mt-1 pr-10 text-xl font-bold tracking-[-0.02em] text-[#2A0A0A]"
        >
          Gimana pengalaman flipbook-nya?
        </h2>
        <p className="mt-1 text-xs text-[#7A5A50]">
          Ceritamu bantu kami bikin flipbook ini lebih seru.
        </p>

        <div className="mt-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#7A5A50]">
            Rating
          </p>
          <div
            className="mt-1.5 flex gap-1"
            role="group"
            aria-label="Rating bintang"
          >
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                aria-label={`Bintang ${value}`}
                aria-pressed={rating === value}
                onClick={() => setRating(value)}
                className={`flex h-11 w-11 items-center justify-center rounded-[2px] transition ${FOCUS_RING}`}
              >
                <StarIcon filled={rating >= value} />
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#7A5A50]">
            Mood
          </p>
          <div
            className="mt-1.5 flex flex-wrap gap-1.5"
            role="group"
            aria-label="Pilih emoji"
          >
            {EMOJIS.map((option) => (
              <button
                key={option}
                type="button"
                aria-label={`Emoji ${option}`}
                aria-pressed={emoji === option}
                onClick={() => setEmoji(option)}
                className={`flex h-11 w-11 items-center justify-center rounded-[2px] border text-xl transition ${
                  emoji === option
                    ? "border-[#BF3131] bg-[#BF3131]/10"
                    : "border-transparent hover:bg-[#BF3131]/8"
                } ${FOCUS_RING}`}
              >
                {option}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 space-y-2.5">
          <div>
            <label
              htmlFor="flipbookTestimoniName"
              className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.18em] text-[#7A5A50]"
            >
              Nama
            </label>
            <input
              type="text"
              id="flipbookTestimoniName"
              placeholder="Nama kamu"
              minLength={2}
              maxLength={50}
              className={INPUT_CLASS}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>

          <div>
            <label
              htmlFor="flipbookTestimoniMessage"
              className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.18em] text-[#7A5A50]"
            >
              Cerita singkat
            </label>
            <textarea
              id="flipbookTestimoniMessage"
              placeholder="Seru nggak? Ada masukan?"
              rows={3}
              minLength={10}
              maxLength={500}
              className={`${INPUT_CLASS} resize-none`}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
            />
            <p className="mt-1 text-right text-[10px] tabular-nums text-[#9A7568]">
              {message.length}/500
            </p>
          </div>
        </div>

        {error ? (
          <p className="mt-3 text-xs font-medium text-[#BF3131]" role="alert">
            {error}
          </p>
        ) : null}

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-[2px] border border-[#BF3131]/35 bg-[#FFFBF3]/70 px-5 py-3 text-sm font-semibold text-[#BF3131] transition duration-200 hover:bg-[#FFFBF3] ${FOCUS_RING}`}
            onClick={onClose}
          >
            Lewati
          </button>
          <button
            type="button"
            disabled={submitting}
            className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-[2px] bg-[#BF3131] px-5 py-3 text-sm font-semibold text-[#FEF3E2] shadow-[3px_3px_0_#7A1C1C] transition duration-200 hover:-translate-y-0.5 hover:bg-[#A02828] disabled:pointer-events-none disabled:opacity-40 ${FOCUS_RING}`}
            onClick={() => {
              void submit()
            }}
          >
            {submitting ? "Mengirim…" : "Kirim testimoni"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
