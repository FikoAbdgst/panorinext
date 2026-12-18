"use client"

import { useState } from "react"

import { TestimonialMarquee } from "@/components/public/testimonial-marquee"
import type { TestimonialItem } from "@/lib/testimonials/types"

type FilterKey = "photo" | "flipbook" | "note"

export function TestimonialGallery({ items }: { items: TestimonialItem[] }) {
  const flipbookItems = items.filter((item) => item.source === "flipbook")
  const photoItems = items.filter(
    (item) => item.source !== "flipbook" && Boolean(item.photo_url),
  )
  const noteItems = items.filter(
    (item) => item.source !== "flipbook" && !item.photo_url,
  )

  const allTabs: Array<{
    key: FilterKey
    label: string
    count: number
    items: TestimonialItem[]
  }> = [
    {
      key: "photo",
      label: "Fotostrip",
      count: photoItems.length,
      items: photoItems,
    },
    {
      key: "flipbook",
      label: "Flipbook",
      count: flipbookItems.length,
      items: flipbookItems,
    },
    {
      key: "note",
      label: "Catatan",
      count: noteItems.length,
      items: noteItems,
    },
  ]
  const tabs = allTabs.filter((tab) => tab.count > 0)

  const [filter, setFilter] = useState<FilterKey>(tabs[0]?.key ?? "photo")
  const active = tabs.find((tab) => tab.key === filter) ?? tabs[0]

  if (!active) return null

  const showTabs = tabs.length > 1

  return (
    <div className="mt-8 sm:mt-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div
          className={`flex flex-col gap-4 sm:flex-row sm:items-end ${
            showTabs ? "sm:justify-between" : "sm:justify-end"
          }`}
        >
          {showTabs ? (
            <div
              role="tablist"
              aria-label="Filter testimoni"
              suppressHydrationWarning
              data-aos="lab-focus"
              data-aos-duration="900"
              data-aos-delay="80"
              className="flex max-w-full gap-1 self-start overflow-x-auto border border-[#BF3131]/25 bg-[#FFFBF3] p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {tabs.map((tab) => {
                const isActive = tab.key === active.key
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    id={`testimoni-tab-${tab.key}`}
                    aria-selected={isActive}
                    aria-controls="testimoni-panel"
                    onClick={() => setFilter(tab.key)}
                    className={`inline-flex min-h-10 shrink-0 items-center gap-2 whitespace-nowrap px-3 text-[10px] font-bold uppercase tracking-[0.18em] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FEF3E2] sm:px-4 ${
                      isActive
                        ? "bg-[#BF3131] text-[#FEF3E2] shadow-[2px_2px_0_#7A1C1C]"
                        : "text-[#7A5A50] hover:bg-[#BF3131]/10 hover:text-[#2A0A0A]"
                    }`}
                  >
                    {tab.label}
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[9px] tracking-normal ${
                        isActive
                          ? "bg-[#FEF3E2]/20 text-[#FEF3E2]"
                          : "bg-[#BF3131]/10 text-[#BF3131]"
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                )
              })}
            </div>
          ) : null}
        </div>
      </div>

      <div
        id="testimoni-panel"
        role="tabpanel"
        aria-labelledby={showTabs ? `testimoni-tab-${active.key}` : undefined}
        className="mt-3 w-full sm:mt-4"
      >
        <TestimonialMarquee key={active.key} items={active.items} />
      </div>
    </div>
  )
}
