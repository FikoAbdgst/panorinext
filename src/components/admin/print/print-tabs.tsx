import Link from "next/link";

/**
 * Navigasi bagian halaman Cetak & Kirim. Dipakai juga oleh page untuk
 * memvalidasi ?tab= supaya label dan urutan tetap satu sumber.
 */
export const PRINT_TABS = [
  {
    value: "orders",
    label: "Pesanan",
    hint: "Antrian cetak & pengiriman",
    icon: "orders",
  },
  {
    value: "products",
    label: "Produk cetak",
    hint: "Harga per lembar & foto contoh",
    icon: "products",
  },
  {
    value: "zones",
    label: "Zona ongkir",
    hint: "Tarif antar per rentang km",
    icon: "zones",
  },
  {
    value: "settings",
    label: "Pengaturan",
    hint: "Studio, pembayaran, kebijakan",
    icon: "settings",
  },
] as const;

export type PrintTabValue = (typeof PRINT_TABS)[number]["value"];

type IconName = (typeof PRINT_TABS)[number]["icon"];

function TabIcon({ name }: { name: IconName }) {
  const common = {
    width: 17,
    height: 17,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };

  switch (name) {
    case "orders":
      return (
        <svg {...common}>
          <path d="M6 3h9l3 3v15H6z" />
          <path d="M9 9h6M9 13h6M9 17h4" />
        </svg>
      );
    case "products":
      return (
        <svg {...common}>
          <rect x="3" y="5" width="18" height="14" rx="1.5" />
          <path d="m3 16 4.6-4.6 3.4 3.4 3-2.6L21 17.6" />
          <circle cx="8.2" cy="9.2" r="1.2" />
        </svg>
      );
    case "zones":
      return (
        <svg {...common}>
          <path d="M12 21s6-5.3 6-10a6 6 0 1 0-12 0c0 4.7 6 10 6 10Z" />
          <circle cx="12" cy="10.8" r="2.2" />
        </svg>
      );
    case "settings":
      return (
        <svg {...common}>
          <path d="M4 7h8M17 7h3M4 17h3M11 17h9" />
          <circle cx="14.5" cy="7" r="2.5" />
          <circle cx="9.5" cy="17" r="2.5" />
        </svg>
      );
    default:
      return null;
  }
}

export function PrintTabs({ activeTab }: { activeTab: PrintTabValue }) {
  return (
    <nav aria-label="Bagian cetak" className="admin-card overflow-hidden">
      <div className="grid grid-cols-1 gap-px bg-[var(--admin-line)] sm:grid-cols-2 lg:grid-cols-4">
        {PRINT_TABS.map((tab) => {
          const active = tab.value === activeTab;
          return (
            <Link
              key={tab.value}
              href={{ pathname: "/admin/print", query: { tab: tab.value } }}
              aria-current={active ? "page" : undefined}
              className={`group relative flex items-start gap-3 px-4 py-3.5 transition ${
                active
                  ? "bg-[#FFF6EC]"
                  : "bg-[var(--admin-surface)] hover:bg-[#FFFBF3]"
              }`}
            >
              {active ? (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-[3px] bg-[#BF3131]"
                />
              ) : null}
              <span
                className={`grid h-9 w-9 shrink-0 place-items-center rounded-[2px] border transition ${
                  active
                    ? "border-[#BF3131] bg-[#BF3131] text-white shadow-[0_6px_14px_-8px_rgba(191,49,49,0.9)]"
                    : "border-[#E7DACB] bg-white text-[#BF3131] group-hover:border-[#BF3131]/40"
                }`}
              >
                <TabIcon name={tab.icon} />
              </span>
              <span className="min-w-0">
                <span
                  className={`block text-sm font-semibold ${
                    active ? "text-[#2A0A0A]" : "text-[#4A2A22]"
                  }`}
                >
                  {tab.label}
                </span>
                <span className="mt-0.5 block text-[11px] leading-snug text-[#8A6A60]">
                  {tab.hint}
                </span>
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
