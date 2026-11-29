"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { STORAGE_BUCKETS } from "@/lib/constants";
import { validateAddress } from "@/lib/print/address";
import { estimateRoadDistanceKm } from "@/lib/print/distance";
import {
  formatDistanceKm,
  formatRupiah,
  type PrintConfig,
  type PrintQuote,
} from "@/lib/print/types";
import type {
  PrintFulfillment,
  PrintPaymentMethod,
} from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/client";
import { buildAdminWhatsappUrl, buildWhatsappUrl } from "@/lib/whatsapp";

const PrintMap = dynamic(
  () => import("./print-map").then((mod) => mod.PrintMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[240px] w-full items-center justify-center rounded-[2px] border border-dashed border-[#BF3131]/30 bg-[#FEF3E2]/60 text-xs font-semibold text-[#7A5A50] sm:h-[280px]">
        Memuat peta…
      </div>
    ),
  },
);

type StepKey = "product" | "address" | "payment";

type GeocodeResult = {
  label: string;
  lat: number;
  lng: number;
  type: string | null;
};

type PrintOrderModalProps = {
  open: boolean;
  onClose: () => void;
  imageDataUrl: string | null;
  frameName?: string;
};

type SuccessState = {
  orderId: string;
  totalAmount: number;
  paymentMethod: PrintPaymentMethod;
};

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BF3131] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FEF3E2]";

const BTN_PRIMARY = `inline-flex min-h-12 items-center justify-center gap-2 rounded-[2px] bg-[#BF3131] px-5 py-3 text-sm font-semibold text-[#FEF3E2] shadow-[3px_3px_0_#7A1C1C] transition duration-200 hover:-translate-y-0.5 hover:bg-[#A02828] hover:shadow-[4px_4px_0_#7A1C1C] active:translate-y-0 disabled:pointer-events-none disabled:opacity-40 ${FOCUS_RING}`;

const BTN_SECONDARY = `inline-flex min-h-11 items-center justify-center gap-2 rounded-[2px] border border-[#BF3131]/35 bg-[#FFFBF3]/80 px-4 py-2.5 text-sm font-semibold text-[#BF3131] transition duration-200 hover:bg-[#FFFBF3] disabled:pointer-events-none disabled:opacity-40 ${FOCUS_RING}`;

const INPUT_CLASS = `min-h-11 w-full rounded-[2px] border border-[#BF3131]/30 bg-[#FFFBF3] px-3 py-2.5 text-sm text-[#2A0A0A] placeholder:text-[#9A7568] transition focus:border-[#BF3131] focus:outline-none focus:ring-2 focus:ring-[#BF3131]/20`;

function Icon({
  name,
  className = "h-4 w-4",
}: {
  name:
    | "print"
    | "store"
    | "truck"
    | "pin"
    | "search"
    | "locate"
    | "check"
    | "close"
    | "arrow"
    | "copy"
    | "upload"
    | "qris"
    | "wallet"
    | "back"
    | "warning";
  className?: string;
}) {
  const common = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className,
    "aria-hidden": true,
  };
  if (name === "print") {
    return (
      <svg {...common}>
        <path d="M7 8V4h10v4" />
        <path d="M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2" />
        <path d="M7 14h10v6H7z" />
      </svg>
    );
  }
  if (name === "store") {
    return (
      <svg {...common}>
        <path d="M4 10v9h16v-9" />
        <path d="M3 4h18l1 5a3 3 0 0 1-6 0 3 3 0 0 1-4 0 3 3 0 0 1-4 0 3 3 0 0 1-6 0z" />
        <path d="M9 19v-5h6v5" />
      </svg>
    );
  }
  if (name === "truck") {
    return (
      <svg {...common}>
        <path d="M3 6h11v10H3zM14 10h4l3 3v3h-7z" />
        <circle cx="7" cy="18" r="1.8" />
        <circle cx="17.5" cy="18" r="1.8" />
      </svg>
    );
  }
  if (name === "pin") {
    return (
      <svg {...common}>
        <path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11z" />
        <circle cx="12" cy="10" r="2.4" />
      </svg>
    );
  }
  if (name === "search") {
    return (
      <svg {...common}>
        <circle cx="11" cy="11" r="6.5" />
        <path d="M16 16l4.2 4.2" />
      </svg>
    );
  }
  if (name === "locate") {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="3" />
        <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
        <circle cx="12" cy="12" r="7" strokeDasharray="2 3" />
      </svg>
    );
  }
  if (name === "check") {
    return (
      <svg {...common}>
        <path d="M5 12.5l4.5 4.5L20 7" />
      </svg>
    );
  }
  if (name === "close") {
    return (
      <svg {...common}>
        <path d="M6 6l12 12M18 6 6 18" />
      </svg>
    );
  }
  if (name === "arrow") {
    return (
      <svg {...common}>
        <path d="M5 12h14M14 7l5 5-5 5" />
      </svg>
    );
  }
  if (name === "back") {
    return (
      <svg {...common}>
        <path d="M19 12H5M10 7l-5 5 5 5" />
      </svg>
    );
  }
  if (name === "copy") {
    return (
      <svg {...common}>
        <rect x="9" y="9" width="11" height="11" rx="1.2" />
        <path d="M15 9V4H4v11h5" />
      </svg>
    );
  }
  if (name === "upload") {
    return (
      <svg {...common}>
        <path d="M12 16V4M7 9l5-5 5 5" />
        <path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
      </svg>
    );
  }
  if (name === "qris") {
    return (
      <svg {...common}>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <path d="M14 14h3v3h-3zM20 14v2M14 20h2M19 20h2" />
      </svg>
    );
  }
  if (name === "wallet") {
    return (
      <svg {...common}>
        <rect x="3" y="6" width="18" height="13" rx="2" />
        <path d="M3 10h18" />
        <circle cx="17" cy="15" r="1.2" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M12 3l9 17H3z" />
      <path d="M12 9v5M12 17.2v.1" />
    </svg>
  );
}

function StepRail({
  steps,
  activeIndex,
}: {
  steps: string[];
  activeIndex: number;
}) {
  return (
    <ol className="mt-4 flex items-center gap-2" aria-label="Langkah pemesanan">
      {steps.map((label, index) => {
        const isActive = index === activeIndex;
        const isDone = index < activeIndex;
        return (
          <li key={label} className="flex min-w-0 flex-1 items-center gap-2">
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] border text-[11px] font-bold tabular-nums ${
                isActive
                  ? "border-[#BF3131] bg-[#BF3131] text-[#FEF3E2]"
                  : isDone
                    ? "border-[#BF3131]/45 bg-[#BF3131]/10 text-[#BF3131]"
                    : "border-[#BF3131]/20 bg-transparent text-[#9A7568]"
              }`}
            >
              {isDone ? <Icon name="check" className="h-3.5 w-3.5" /> : index + 1}
            </span>
            <span
              className={`truncate text-[10px] font-bold uppercase tracking-[0.12em] ${
                isActive ? "text-[#2A0A0A]" : "text-[#9A7568]"
              }`}
            >
              {label}
            </span>
            {index < steps.length - 1 ? (
              <span
                aria-hidden="true"
                className="hidden h-px flex-1 bg-[#BF3131]/20 sm:block"
              />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

function SummaryLine({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1">
      <span className="text-xs text-[#7A5A50]">{label}</span>
      <span
        className={
          strong
            ? "text-sm font-bold tabular-nums text-[#2A0A0A]"
            : "text-sm tabular-nums text-[#2A0A0A]"
        }
      >
        {value}
      </span>
    </div>
  );
}

export function PrintOrderModal({
  open,
  onClose,
  imageDataUrl,
  frameName,
}: PrintOrderModalProps) {
  const [config, setConfig] = useState<PrintConfig | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);
  const [step, setStep] = useState<StepKey>("product");

  const [productId, setProductId] = useState<number | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [fulfillment, setFulfillment] =
    useState<PrintFulfillment>("pickup");

  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [address, setAddress] = useState("");
  const [addressNote, setAddressNote] = useState("");
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const [addressLoading, setAddressLoading] = useState(false);
  const [addressError, setAddressError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [locating, setLocating] = useState(false);

  const [quote, setQuote] = useState<PrintQuote | null>(null);
  const [quoteKey, setQuoteKey] = useState<string | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoteOutOfRange, setQuoteOutOfRange] = useState(false);
  const [quoteAttempt, setQuoteAttempt] = useState(0);
  const [isQuoting, setIsQuoting] = useState(false);

  const [paymentMethod, setPaymentMethod] =
    useState<PrintPaymentMethod>("bank_transfer");
  const [proof, setProof] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadLabel, setUploadLabel] = useState<string | null>(null);
  const [success, setSuccess] = useState<SuccessState | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const photoPathRef = useRef<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const searchSequenceRef = useRef(0);
  const reverseSequenceRef = useRef(0);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  // Modal di-mount ulang setiap dibuka (orang tua hanya merender saat open),
  // jadi state awal di atas sudah bersih. Effect ini hanya memuat harga.
  useEffect(() => {
    if (!open) return;

    const controller = new AbortController();
    fetch("/api/print/config", { signal: controller.signal })
      .then(async (response) => {
        const data = (await response.json()) as {
          success?: boolean;
          config?: PrintConfig;
          message?: string;
        };
        if (!response.ok || !data.success || !data.config) {
          throw new Error(data.message ?? "Gagal memuat harga cetak.");
        }
        return data.config;
      })
      .then((loaded) => {
        setConfig(loaded);
        const first = loaded.products[0] ?? null;
        setProductId(first?.id ?? null);
        setQuantity(first?.minQty ?? 1);
        setFulfillment(loaded.settings.pickupEnabled ? "pickup" : "delivery");
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setConfigError(
          error instanceof Error ? error.message : "Gagal memuat harga cetak.",
        );
      });

    return () => controller.abort();
  }, [open]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!proofPreview) return;
    return () => URL.revokeObjectURL(proofPreview);
  }, [proofPreview]);

  const product = useMemo(
    () => config?.products.find((item) => item.id === productId) ?? null,
    [config, productId],
  );

  const isDelivery = fulfillment === "delivery";
  const canPickup = config?.settings.pickupEnabled ?? true;
  const canDeliver = config?.settings.deliveryEnabled ?? true;

  const addressValidation = useMemo(
    () =>
      validateAddress(
        {
          name,
          whatsapp,
          address,
          addressNote,
          latitude: pin?.lat ?? null,
          longitude: pin?.lng ?? null,
        },
        { delivery: isDelivery },
      ),
    [name, whatsapp, address, addressNote, pin, isDelivery],
  );

  // Alamat selalu mengikuti pin: setiap titik baru diterjemahkan jadi alamat
  // lewat reverse geocode, bukan diketik manual.
  const syncAddressFromPin = useCallback(async (lat: number, lng: number) => {
    const sequence = ++reverseSequenceRef.current;
    setAddressLoading(true);
    setAddressError(null);
    try {
      const response = await fetch(`/api/print/geocode?lat=${lat}&lng=${lng}`);
      const data = (await response.json()) as {
        success?: boolean;
        label?: string;
      };
      if (sequence !== reverseSequenceRef.current) return;
      if (!response.ok || !data.success || !data.label) {
        setAddressError(
          "Alamat titik ini belum terbaca. Geser pin sedikit lagi.",
        );
        return;
      }
      setAddress(data.label);
    } catch {
      if (sequence !== reverseSequenceRef.current) return;
      setAddressError(
        "Alamat titik ini belum terbaca. Geser pin sedikit lagi.",
      );
    } finally {
      if (sequence === reverseSequenceRef.current) setAddressLoading(false);
    }
  }, []);

  // Hitung ulang quote setiap produk/jumlah/metode/titik berubah.
  useEffect(() => {
    if (!open || !config || !productId) return;
    if (fulfillment === "delivery" && !pin) return;

    const controller = new AbortController();
    const requestKey = `${productId}|${quantity}|${fulfillment}|${pin?.lat ?? ""}|${pin?.lng ?? ""}`;
    const timer = window.setTimeout(async () => {
      setIsQuoting(true);
      setQuoteError(null);
      setQuoteOutOfRange(false);
      try {
        const response = await fetch("/api/print/quote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            productId,
            quantity,
            fulfillment,
            latitude: pin?.lat,
            longitude: pin?.lng,
          }),
        });
        const data = (await response.json()) as {
          success?: boolean;
          quote?: PrintQuote;
          message?: string;
          code?: string;
        };
        if (!response.ok || !data.success || !data.quote) {
          setQuote(null);
          setQuoteKey(null);
          setQuoteError(data.message ?? "Gagal menghitung ongkir.");
          setQuoteOutOfRange(data.code === "out_of_range");
          return;
        }
        setQuote(data.quote);
        setQuoteKey(requestKey);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setQuote(null);
        setQuoteKey(null);
        setQuoteError("Tidak bisa menghitung ongkir. Coba lagi.");
      } finally {
        setIsQuoting(false);
      }
    }, 420);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, config, productId, quantity, fulfillment, pin, quoteAttempt]);

  if (!open) return null;

  const steps = isDelivery
    ? ["Produk", "Alamat", "Pembayaran"]
    : ["Produk", "Pembayaran"];
  const activeIndex =
    step === "product" ? 0 : step === "address" ? 1 : steps.length - 1;

  const estimatedDistance = pin
    ? estimateRoadDistanceKm(
        config?.settings.studioLat ?? 0,
        config?.settings.studioLng ?? 0,
        pin.lat,
        pin.lng,
      )
    : null;
  // Jangan tampilkan quote pickup saat metode sudah berubah ke antar tapi pin
  // belum dipilih; quote baru akan datang setelah titik ditentukan.
  const currentQuoteKey = `${productId ?? ""}|${quantity}|${fulfillment}|${pin?.lat ?? ""}|${pin?.lng ?? ""}`;
  const displayQuote =
    isDelivery && !pin
      ? null
      : quote && quoteKey === currentQuoteKey
        ? quote
        : null;
  const shownDistance = displayQuote?.distanceKm ?? estimatedDistance;

  const adminMessageUrl = (message: string) => {
    const number = config?.settings.adminWhatsapp?.trim();
    return number ? buildWhatsappUrl(number, message) : buildAdminWhatsappUrl(message);
  };

  const copyValue = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopied(null), 1800);
    } catch {
      setCopied(null);
    }
  };

  const handleSearch = async () => {
    const query = search.trim();
    if (query.length < 4) {
      setSearchError("Ketik minimal 4 karakter alamat.");
      return;
    }
    const sequence = ++searchSequenceRef.current;
    setSearching(true);
    setSearchError(null);
    setResults([]);
    try {
      const response = await fetch(
        `/api/print/geocode?q=${encodeURIComponent(query)}`,
      );
      const data = (await response.json()) as {
        success?: boolean;
        results?: GeocodeResult[];
        message?: string;
      };
      if (sequence !== searchSequenceRef.current) return;
      if (!response.ok || !data.success) {
        setSearchError(data.message ?? "Pencarian alamat gagal.");
        return;
      }
      const found = data.results ?? [];
      setResults(found);
      if (found.length === 0) {
        setSearchError(
          "Alamat tidak ditemukan. Geser pin di peta secara manual.",
        );
      }
    } catch {
      if (sequence !== searchSequenceRef.current) return;
      setSearchError("Tidak bisa menghubungi layanan peta.");
    } finally {
      if (sequence === searchSequenceRef.current) setSearching(false);
    }
  };

  const handleUseLocation = () => {
    if (!config) return;
    if (!("geolocation" in navigator)) {
      setSearchError("Browser tidak mendukung lokasi otomatis.");
      return;
    }
    setLocating(true);
    setSearchError(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setPin({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
        setLocating(false);
        void syncAddressFromPin(
          position.coords.latitude,
          position.coords.longitude,
        );
      },
      () => {
        setSearchError(
          "Lokasi tidak bisa diambil. Izinkan akses lokasi atau geser pin manual.",
        );
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  };

  const handlePickResult = (result: GeocodeResult) => {
    setPin({ lat: result.lat, lng: result.lng });
    setSearch(result.label);
    setResults([]);
    setSearchError(null);
    // Hasil pencarian dibatalkan dulu permintaan reverse yang masih jalan,
    // supaya alamat tidak tertimpa label titik sebelumnya.
    reverseSequenceRef.current += 1;
    setAddressLoading(false);
    setAddressError(null);
    setAddress(result.label);
  };

  const handleProofChange = (file: File | null) => {
    setSubmitError(null);
    if (!file) {
      setProof(null);
      setProofPreview(null);
      return;
    }
    if (!["image/jpeg", "image/jpg", "image/png"].includes(file.type)) {
      setSubmitError("Bukti pembayaran harus JPG atau PNG.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setSubmitError("Ukuran bukti pembayaran maksimal 2 MB.");
      return;
    }
    setProof(file);
    setProofPreview(URL.createObjectURL(file));
  };

  const uploadPhoto = async (): Promise<string> => {
    if (photoPathRef.current) return photoPathRef.current;
    if (!imageDataUrl) throw new Error("Foto strip tidak tersedia.");

    setUploadLabel("Menyiapkan foto…");
    const response = await fetch("/api/print/photo-upload-url", {
      method: "POST",
    });
    const data = (await response.json()) as {
      success?: boolean;
      path?: string;
      token?: string;
      message?: string;
    };
    if (!response.ok || !data.success || !data.path || !data.token) {
      throw new Error(data.message ?? "Gagal menyiapkan unggahan foto.");
    }

    setUploadLabel("Mengunggah foto…");
    const blob = await (await fetch(imageDataUrl)).blob();
    const supabase = createClient();
    const { error } = await supabase.storage
      .from(STORAGE_BUCKETS.photoResults)
      .uploadToSignedUrl(data.path, data.token, blob, {
        contentType: "image/png",
      });
    if (error) {
      throw new Error(`Gagal mengunggah foto: ${error.message}`);
    }

    photoPathRef.current = data.path;
    return data.path;
  };

  const handleSubmit = async () => {
    if (!displayQuote || !product || !proof) return;
    if (!addressValidation.ok) return;

    setSubmitError(null);
    setIsSubmitting(true);
    setUploadLabel(null);
    try {
      const photoPath = await uploadPhoto();
      setUploadLabel("Menyimpan pesanan…");

      const form = new FormData();
      form.set("quote_token", displayQuote.token);
      form.set("customer_name", name.trim());
      form.set("whatsapp_number", whatsapp.trim());
      form.set("address", address.trim());
      form.set("address_note", addressNote.trim());
      form.set("address_confirmed", isDelivery && confirmed ? "true" : "false");
      form.set("payment_method", paymentMethod);
      form.set("photo_path", photoPath);
      form.set("payment_proof", proof);

      const response = await fetch("/api/print/order", {
        method: "POST",
        body: form,
      });
      const data = (await response.json()) as {
        success?: boolean;
        message?: string;
        order?: {
          orderId: string;
          totalAmount: number;
          paymentMethod: PrintPaymentMethod;
        };
      };
      if (!response.ok || !data.success || !data.order) {
        if (response.status === 409) {
          setSubmitError(
            `${data.message ?? "Harga sudah berubah."} Total diperbarui — periksa nominal lalu kirim lagi.`,
          );
          setQuoteAttempt((current) => current + 1);
          return;
        }
        setSubmitError(data.message ?? "Pesanan gagal dibuat.");
        return;
      }

      setSuccess({
        orderId: data.order.orderId,
        totalAmount: data.order.totalAmount,
        paymentMethod: data.order.paymentMethod,
      });
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : "Pesanan gagal dibuat.",
      );
    } finally {
      setIsSubmitting(false);
      setUploadLabel(null);
    }
  };

  const errors = addressValidation.errors;
  const warnings = addressValidation.warnings;
  const progressLabel = isQuoting
    ? "Menghitung ulang ongkir…"
    : uploadLabel;

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------
  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center overflow-y-auto bg-[#2A0A0A]/65 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="printOrderTitle"
    >
      <div className="booth-sheet relative max-h-[94vh] w-full max-w-xl overflow-y-auto rounded-t-[16px] border border-[#BF3131]/25 bg-[#FFFBF3] shadow-[0_-18px_50px_-30px_rgba(42,10,10,0.6)] sm:rounded-[3px] sm:shadow-[0_24px_60px_-30px_rgba(42,10,10,0.55)]">
        <div className="sticky top-0 z-10 border-b border-[#BF3131]/15 bg-[#FFFBF3]/95 px-5 pb-4 pt-5 backdrop-blur sm:px-7">
          <button
            type="button"
            aria-label="Tutup"
            disabled={isSubmitting}
            className={`absolute right-2.5 top-2.5 flex h-11 w-11 items-center justify-center rounded-[2px] text-[#7A5A50] transition hover:bg-[#BF3131]/8 hover:text-[#2A0A0A] disabled:opacity-40 ${FOCUS_RING}`}
            onClick={onClose}
          >
            <Icon name="close" className="h-5 w-5" />
          </button>

          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#BF3131]">
            Cetak &amp; Kirim
          </p>
          <h2
            id="printOrderTitle"
            className="mt-1 pr-12 text-xl font-bold tracking-[-0.02em] text-[#2A0A0A]"
          >
            {success
              ? "Pesanan diterima."
              : step === "product"
                ? "Mau dicetak berapa?"
                : step === "address"
                  ? "Kirim ke mana?"
                  : "Selesaikan pembayaran."}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[#7A5A50]">
            {success
              ? "Admin akan memverifikasi bukti pembayaran lalu memproses cetak."
              : isDelivery
                ? "Area antar Bandung. Ongkir dihitung otomatis dari titik peta."
                : "Ambil sendiri di studio, tanpa biaya ongkir."}
          </p>

          {!success ? (
            <StepRail steps={steps} activeIndex={activeIndex} />
          ) : null}
        </div>

        <div className="px-5 py-5 sm:px-7">
          {configError ? (
            <div
              role="alert"
              className="border border-[#BF3131]/35 bg-[#BF3131]/8 px-4 py-3 text-sm text-[#7A1C1C]"
            >
              {configError}
            </div>
          ) : !config ? (
            <div className="space-y-3" aria-busy="true">
              <div className="h-24 animate-pulse rounded-[2px] bg-[#BF3131]/8" />
              <div className="h-12 animate-pulse rounded-[2px] bg-[#BF3131]/8" />
              <div className="h-12 animate-pulse rounded-[2px] bg-[#BF3131]/8" />
            </div>
          ) : success ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3 border border-[#BF3131]/25 bg-[#FEF3E2]/70 p-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#BF3131] text-[#FEF3E2]">
                  <Icon name="check" className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#2A0A0A]">
                    Simpan Order ID ini
                  </p>
                  <button
                    type="button"
                    onClick={() => void copyValue(success.orderId, "order")}
                    className={`mt-1 flex items-center gap-2 break-all text-left font-mono text-lg font-bold tracking-[-0.01em] text-[#BF3131] ${FOCUS_RING}`}
                  >
                    {success.orderId}
                    <Icon name="copy" className="h-4 w-4 shrink-0" />
                  </button>
                  <p className="mt-1 text-[11px] text-[#7A5A50]">
                    {copied === "order"
                      ? "Order ID disalin."
                      : "Ketuk untuk menyalin."}
                  </p>
                </div>
              </div>

              <div className="border border-[#BF3131]/20 bg-[#FFFBF3] p-4">
                <SummaryLine
                  label="Total dibayar"
                  value={formatRupiah(success.totalAmount)}
                  strong
                />
                <SummaryLine
                  label="Metode"
                  value={
                    success.paymentMethod === "qris"
                      ? "QRIS"
                      : "Transfer / E-Wallet"
                  }
                />
                {frameName ? (
                  <SummaryLine label="Frame" value={frameName} />
                ) : null}
                <SummaryLine label="Status" value="Menunggu verifikasi admin" />
              </div>

              <p className="text-xs leading-relaxed text-[#7A5A50]">
                Bukti pembayaran sudah terkirim. Kalau ada perubahan alamat
                atau pertanyaan, hubungi admin dengan menyertakan Order ID.
              </p>

              <a
                href={adminMessageUrl(
                  `Halo admin PanoriCam, saya sudah membuat pesanan cetak.\n\nOrder ID: ${success.orderId}\nTotal: ${formatRupiah(success.totalAmount)}\n\nMohon dibantu verifikasinya.`,
                )}
                target="_blank"
                rel="noreferrer"
                className={`${BTN_PRIMARY} w-full`}
              >
                Hubungi admin via WhatsApp
              </a>
              <button
                type="button"
                onClick={onClose}
                className={`${BTN_SECONDARY} w-full`}
              >
                Tutup
              </button>
            </div>
          ) : step === "product" ? (
            <div className="space-y-4">
              <div className="border border-[#BF3131]/20 bg-[#FEF3E2]/45 p-3">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#7A5A50]">
                  Produk cetak
                </p>
                <div className="mt-2 space-y-2">
                  {config.products.length === 0 ? (
                    <p className="text-sm text-[#7A5A50]">
                      Belum ada produk cetak aktif. Hubungi admin.
                    </p>
                  ) : (
                    config.products.map((item) => {
                      const selected = item.id === productId;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setProductId(item.id);
                            setQuantity((current) =>
                              Math.min(
                                Math.max(current, item.minQty),
                                item.maxQty,
                              ),
                            );
                          }}
                          className={`flex w-full items-start justify-between gap-3 rounded-[2px] border px-3 py-3 text-left transition ${
                            selected
                              ? "border-[#BF3131] bg-[#BF3131]/8"
                              : "border-[#BF3131]/20 bg-[#FFFBF3] hover:border-[#BF3131]/45"
                          } ${FOCUS_RING}`}
                        >
                          <span className="flex min-w-0 items-start gap-2.5">
                            {item.imageUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={item.imageUrl}
                                alt=""
                                className="h-12 w-12 shrink-0 rounded-[2px] border border-[#BF3131]/20 object-cover"
                              />
                            ) : null}
                            <span className="min-w-0">
                              <span className="block text-sm font-semibold text-[#2A0A0A]">
                                {item.name}
                              </span>
                              {item.description ? (
                                <span className="mt-0.5 block text-[11px] leading-relaxed text-[#7A5A50]">
                                  {item.description}
                                </span>
                              ) : null}
                            </span>
                          </span>
                          <span className="shrink-0 text-right">
                            <span className="block text-sm font-bold tabular-nums text-[#BF3131]">
                              {formatRupiah(item.price)}
                            </span>
                            <span className="block text-[10px] text-[#7A5A50]">
                              /lembar
                            </span>
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>

                {product ? (
                  <div className="mt-3 flex items-center justify-between gap-3 border-t border-dashed border-[#BF3131]/25 pt-3">
                    <div>
                      <p className="text-xs font-semibold text-[#2A0A0A]">
                        Jumlah lembar
                      </p>
                      <p className="text-[10px] text-[#7A5A50]">
                        Maks. {product.maxQty} lembar per pesanan
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="Kurangi jumlah"
                        disabled={quantity <= product.minQty}
                        onClick={() =>
                          setQuantity((current) =>
                            Math.max(product.minQty, current - 1),
                          )
                        }
                        className={`flex h-11 w-11 items-center justify-center rounded-[2px] border border-[#BF3131]/30 text-lg font-bold text-[#BF3131] transition hover:bg-[#BF3131]/8 disabled:opacity-35 ${FOCUS_RING}`}
                      >
                        −
                      </button>
                      <span
                        aria-live="polite"
                        className="w-9 text-center text-lg font-bold tabular-nums text-[#2A0A0A]"
                      >
                        {quantity}
                      </span>
                      <button
                        type="button"
                        aria-label="Tambah jumlah"
                        disabled={quantity >= product.maxQty}
                        onClick={() =>
                          setQuantity((current) =>
                            Math.min(product.maxQty, current + 1),
                          )
                        }
                        className={`flex h-11 w-11 items-center justify-center rounded-[2px] border border-[#BF3131]/30 text-lg font-bold text-[#BF3131] transition hover:bg-[#BF3131]/8 disabled:opacity-35 ${FOCUS_RING}`}
                      >
                        +
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>

              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#7A5A50]">
                  Cara menerima
                </p>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={!canPickup}
                    onClick={() => setFulfillment("pickup")}
                    className={`flex items-start gap-3 rounded-[2px] border px-3 py-3 text-left transition disabled:opacity-40 ${
                      fulfillment === "pickup"
                        ? "border-[#BF3131] bg-[#BF3131]/8"
                        : "border-[#BF3131]/20 bg-[#FFFBF3] hover:border-[#BF3131]/45"
                    } ${FOCUS_RING}`}
                  >
                    <Icon name="store" className="mt-0.5 h-5 w-5 shrink-0 text-[#BF3131]" />
                    <span>
                      <span className="block text-sm font-semibold text-[#2A0A0A]">
                        Ambil di studio
                      </span>
                      <span className="mt-0.5 block text-[11px] text-[#7A5A50]">
                        Tanpa biaya ongkir.
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={!canDeliver}
                    onClick={() => setFulfillment("delivery")}
                    className={`flex items-start gap-3 rounded-[2px] border px-3 py-3 text-left transition disabled:opacity-40 ${
                      fulfillment === "delivery"
                        ? "border-[#BF3131] bg-[#BF3131]/8"
                        : "border-[#BF3131]/20 bg-[#FFFBF3] hover:border-[#BF3131]/45"
                    } ${FOCUS_RING}`}
                  >
                    <Icon name="truck" className="mt-0.5 h-5 w-5 shrink-0 text-[#BF3131]" />
                    <span>
                      <span className="block text-sm font-semibold text-[#2A0A0A]">
                        Antar lokal
                      </span>
                      <span className="mt-0.5 block text-[11px] text-[#7A5A50]">
                        Bandung, ongkir per zona.
                      </span>
                    </span>
                  </button>
                </div>
              </div>

              {fulfillment === "pickup" ? (
                <div className="border border-dashed border-[#BF3131]/25 bg-[#FEF3E2]/45 px-3 py-2.5 text-[11px] leading-relaxed text-[#7A5A50]">
                  <span className="font-semibold text-[#2A0A0A]">
                    {config.settings.studioName}
                  </span>{" "}
                  · {config.settings.studioAddress}
                </div>
              ) : null}

              {displayQuote ? (
                <div className="border border-[#BF3131]/20 bg-[#FFFBF3] px-3 py-2.5">
                  <SummaryLine
                    label={`${displayQuote.quantity} × ${displayQuote.productName}`}
                    value={formatRupiah(displayQuote.subtotal)}
                  />
                  <SummaryLine
                    label={
                      displayQuote.fulfillment === "pickup" ? "Ongkir" : "Ongkir"
                    }
                    value={
                      displayQuote.fulfillment === "pickup"
                        ? "Gratis"
                        : formatRupiah(displayQuote.shippingCost)
                    }
                  />
                  <div className="mt-1 border-t border-dashed border-[#BF3131]/25 pt-1">
                    <SummaryLine
                      label="Total"
                      value={formatRupiah(displayQuote.totalAmount)}
                      strong
                    />
                  </div>
                </div>
              ) : null}

              <button
                type="button"
                disabled={
                  !product ||
                  isQuoting ||
                  (fulfillment === "pickup" && !displayQuote)
                }
                onClick={() => {
                  if (fulfillment === "delivery") {
                    setStep("address");
                  } else {
                    setStep("payment");
                  }
                }}
                className={`${BTN_PRIMARY} w-full`}
              >
                {isQuoting ? "Menghitung…" : "Lanjut"}
                <Icon name="arrow" className="h-4 w-4" />
              </button>
            </div>
          ) : step === "address" ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-[#2A0A0A]">
                    Nama penerima
                  </span>
                  <input
                    type="text"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Nama lengkap"
                    autoComplete="name"
                    maxLength={255}
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-[#2A0A0A]">
                    WhatsApp
                  </span>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={whatsapp}
                    onChange={(event) => setWhatsapp(event.target.value)}
                    placeholder="0812 3456 7890"
                    autoComplete="tel"
                    maxLength={20}
                    className={INPUT_CLASS}
                  />
                </label>
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold text-[#2A0A0A]">
                    Alamat lengkap
                  </span>
                  <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#9A7568]">
                    Otomatis dari pin
                  </span>
                </div>
                <div
                  aria-live="polite"
                  className="min-h-[74px] rounded-[2px] border border-dashed border-[#BF3131]/30 bg-[#FEF3E2]/40 px-3 py-2.5 text-sm leading-relaxed text-[#2A0A0A]"
                >
                  {addressLoading ? (
                    <span className="text-[#7A5A50]">
                      Mengambil alamat dari titik pin…
                    </span>
                  ) : address ? (
                    address
                  ) : (
                    <span className="text-[#9A7568]">
                      Tandai titik alamat di peta. Alamat terisi otomatis dari
                      pin.
                    </span>
                  )}
                </div>
                {addressError ? (
                  <div className="flex items-start justify-between gap-3">
                    <p role="alert" className="text-[11px] text-[#A02828]">
                      {addressError}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        if (pin) void syncAddressFromPin(pin.lat, pin.lng);
                      }}
                      className={`shrink-0 text-[11px] font-semibold text-[#BF3131] underline ${FOCUS_RING}`}
                    >
                      Coba lagi
                    </button>
                  </div>
                ) : (
                  <span className="text-[10px] leading-relaxed text-[#7A5A50]">
                    Alamat ikut berubah saat pin digeser. Nomor rumah, RT/RW,
                    atau patokan tulis di kolom di bawah.
                  </span>
                )}
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-[#2A0A0A]">
                  Detail tambahan{" "}
                  <span className="font-normal text-[#9A7568]">(opsional)</span>
                </span>
                <input
                  type="text"
                  value={addressNote}
                  onChange={(event) => setAddressNote(event.target.value)}
                  placeholder="No. rumah, RT/RW, atau patokan…"
                  maxLength={200}
                  className={INPUT_CLASS}
                />
                <span className="text-[10px] text-[#7A5A50]">
                  Membantu kurir menemukan lokasi tepatnya.
                </span>
              </label>

              <div className="border border-[#BF3131]/20 bg-[#FEF3E2]/40 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#7A5A50]">
                    Titik alamat di peta
                  </p>
                  <button
                    type="button"
                    onClick={handleUseLocation}
                    disabled={locating}
                    className={`inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#BF3131] disabled:opacity-50 ${FOCUS_RING}`}
                  >
                    <Icon name="locate" className="h-3.5 w-3.5" />
                    {locating ? "Mencari…" : "Lokasi saya"}
                  </button>
                </div>

                <div className="mt-2 flex gap-2">
                  <input
                    type="text"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        void handleSearch();
                      }
                    }}
                    placeholder="Cari jalan atau tempat…"
                    maxLength={160}
                    className={INPUT_CLASS}
                  />
                  <button
                    type="button"
                    onClick={() => void handleSearch()}
                    disabled={searching}
                    aria-label="Cari alamat"
                    className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[2px] border border-[#BF3131]/30 bg-[#BF3131] text-[#FEF3E2] transition hover:bg-[#A02828] disabled:opacity-50 ${FOCUS_RING}`}
                  >
                    <Icon name="search" className="h-4 w-4" />
                  </button>
                </div>

                {searchError ? (
                  <p role="alert" className="mt-2 text-[11px] text-[#A02828]">
                    {searchError}
                  </p>
                ) : null}

                {results.length > 0 ? (
                  <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto border border-[#BF3131]/20 bg-[#FFFBF3] p-1">
                    {results.map((result) => (
                      <li key={`${result.lat}-${result.lng}-${result.label}`}>
                        <button
                          type="button"
                          onClick={() => handlePickResult(result)}
                          className={`flex w-full items-start gap-2 rounded-[2px] px-2 py-2 text-left text-[11px] leading-relaxed text-[#2A0A0A] transition hover:bg-[#BF3131]/8 ${FOCUS_RING}`}
                        >
                          <Icon name="pin" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#BF3131]" />
                          {result.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}

                <div className="mt-2">
                  <PrintMap
                    studio={{
                      lat: config.settings.studioLat,
                      lng: config.settings.studioLng,
                      label: config.settings.studioName,
                    }}
                    value={pin}
                    onChange={(point) => {
                      setPin(point);
                      void syncAddressFromPin(point.lat, point.lng);
                    }}
                  />
                </div>
                <p className="mt-2 text-[10px] leading-relaxed text-[#7A5A50]">
                  Ketuk peta, geser pin, atau pilih hasil pencarian. Titik ini
                  menentukan alamat sekaligus ongkir, jadi pastikan sudah tepat.
                </p>
              </div>

              <div className="border border-[#BF3131]/20 bg-[#FFFBF3] px-3 py-2.5">
                {isQuoting ? (
                  <p className="text-xs text-[#7A5A50]">
                    Menghitung jarak &amp; ongkir…
                  </p>
                ) : quoteError ? (
                  <p className="text-xs leading-relaxed text-[#A02828]">
                    {quoteError}
                  </p>
                ) : displayQuote ? (
                  <>
                    <SummaryLine
                      label="Estimasi jarak"
                      value={formatDistanceKm(displayQuote.distanceKm)}
                    />
                    <SummaryLine
                      label="Zona ongkir"
                      value={displayQuote.zoneLabel ?? "—"}
                    />
                    <SummaryLine
                      label="Ongkir"
                      value={formatRupiah(displayQuote.shippingCost)}
                    />
                    <div className="mt-1 border-t border-dashed border-[#BF3131]/25 pt-1">
                      <SummaryLine
                        label={`${displayQuote.quantity} × ${displayQuote.productName}`}
                        value={formatRupiah(displayQuote.subtotal)}
                      />
                      <SummaryLine
                        label="Total sementara"
                        value={formatRupiah(displayQuote.totalAmount)}
                        strong
                      />
                    </div>
                  </>
                ) : pin ? (
                  <p className="text-xs text-[#7A5A50]">
                    Menghitung jarak &amp; ongkir…
                  </p>
                ) : (
                  <p className="text-xs leading-relaxed text-[#7A5A50]">
                    Tandai titik alamat untuk melihat ongkir.
                  </p>
                )}
              </div>

              {errors.length > 0 || warnings.length > 0 ? (
                <ul className="space-y-1.5">
                  {errors.map((issue) => (
                    <li
                      key={`${issue.field}-${issue.message}`}
                      className="flex items-start gap-2 border border-[#BF3131]/35 bg-[#BF3131]/8 px-3 py-2 text-[11px] leading-relaxed text-[#7A1C1C]"
                    >
                      <span aria-hidden="true" className="mt-0.5 font-bold">
                        !
                      </span>
                      {issue.message}
                    </li>
                  ))}
                  {warnings.map((issue) => (
                    <li
                      key={`${issue.field}-${issue.message}`}
                      className="flex items-start gap-2 border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900"
                    >
                      <Icon name="warning" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      {issue.message}
                    </li>
                  ))}
                </ul>
              ) : null}

              {quoteOutOfRange ? (
                <a
                  href={adminMessageUrl(
                    `Halo admin PanoriCam, alamat saya di luar cakupan antar. Bisa dibantu?\n\nAlamat: ${address}\nJarak estimasi: ${formatDistanceKm(shownDistance)}`,
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className={`${BTN_SECONDARY} w-full`}
                >
                  Hubungi admin untuk alamat ini
                </a>
              ) : null}

              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={() => setStep("product")}
                  className={`${BTN_SECONDARY} sm:flex-1`}
                >
                  <Icon name="back" className="h-4 w-4" />
                  Kembali
                </button>
                <button
                  type="button"
                  disabled={
                    !addressValidation.ok ||
                    isQuoting ||
                    !displayQuote ||
                    quoteOutOfRange
                  }
                  onClick={() => setStep("payment")}
                  className={`${BTN_PRIMARY} sm:flex-[1.4]`}
                >
                  Lanjut ke pembayaran
                  <Icon name="arrow" className="h-4 w-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="border border-[#BF3131]/20 bg-[#FEF3E2]/45 p-3">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#7A5A50]">
                  Ringkasan
                </p>
                <div className="mt-2">
                  <SummaryLine
                    label="Produk"
                    value={
                      displayQuote
                        ? `${displayQuote.quantity} × ${displayQuote.productName}`
                        : `${quantity} × ${product?.name ?? "—"}`
                    }
                  />
                  <SummaryLine
                    label="Penerimaan"
                    value={
                      isDelivery ? "Antar lokal (Bandung)" : "Ambil di studio"
                    }
                  />
                  <SummaryLine label="Penerima" value={name || "—"} />
                  <SummaryLine label="WhatsApp" value={whatsapp || "—"} />
                  {isDelivery ? (
                    <>
                      <SummaryLine label="Alamat" value={address || "—"} />
                      {addressNote ? (
                        <SummaryLine
                          label="Detail tambahan"
                          value={addressNote}
                        />
                      ) : null}
                      <SummaryLine
                        label="Jarak"
                        value={formatDistanceKm(shownDistance)}
                      />
                      <SummaryLine
                        label="Zona"
                        value={displayQuote?.zoneLabel ?? "—"}
                      />
                    </>
                  ) : null}
                  <div className="mt-2 border-t border-dashed border-[#BF3131]/25 pt-2">
                    <SummaryLine
                      label="Biaya cetak"
                      value={formatRupiah(displayQuote?.subtotal ?? 0)}
                    />
                    <SummaryLine
                      label="Ongkir"
                      value={
                        isDelivery
                          ? formatRupiah(displayQuote?.shippingCost ?? 0)
                          : "Gratis"
                      }
                    />
                    <SummaryLine
                      label="Total"
                      value={formatRupiah(displayQuote?.totalAmount ?? 0)}
                      strong
                    />
                  </div>
                </div>
                {displayQuote && !isQuoting ? (
                  <p className="mt-1 text-[10px] text-[#7A5A50]">
                    Harga dikunci sampai{" "}
                    {new Intl.DateTimeFormat("id-ID", {
                      hour: "2-digit",
                      minute: "2-digit",
                    }).format(new Date(displayQuote.expiresAt))}
                    .
                  </p>
                ) : null}
              </div>

              {!isDelivery ? (
                <div className="border border-[#BF3131]/20 bg-[#FEF3E2]/45 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#7A5A50]">
                    Data pengambil
                  </p>
                  <div className="mt-2 grid gap-3 sm:grid-cols-2">
                    <label className="flex flex-col gap-1">
                      <span className="text-xs font-semibold text-[#2A0A0A]">
                        Nama
                      </span>
                      <input
                        type="text"
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        placeholder="Nama lengkap"
                        autoComplete="name"
                        maxLength={255}
                        className={INPUT_CLASS}
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-xs font-semibold text-[#2A0A0A]">
                        WhatsApp
                      </span>
                      <input
                        type="tel"
                        inputMode="tel"
                        value={whatsapp}
                        onChange={(event) => setWhatsapp(event.target.value)}
                        placeholder="0812 3456 7890"
                        autoComplete="tel"
                        maxLength={20}
                        className={INPUT_CLASS}
                      />
                    </label>
                  </div>
                  {!addressValidation.ok ? (
                    <p className="mt-2 text-[11px] text-[#A02828]">
                      {addressValidation.errors[0]?.message}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#7A5A50]">
                  Metode pembayaran
                </p>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("bank_transfer")}
                    className={`flex items-start gap-3 rounded-[2px] border px-3 py-3 text-left transition ${
                      paymentMethod === "bank_transfer"
                        ? "border-[#BF3131] bg-[#BF3131]/8"
                        : "border-[#BF3131]/20 bg-[#FFFBF3] hover:border-[#BF3131]/45"
                    } ${FOCUS_RING}`}
                  >
                    <Icon name="wallet" className="mt-0.5 h-5 w-5 shrink-0 text-[#BF3131]" />
                    <span>
                      <span className="block text-sm font-semibold text-[#2A0A0A]">
                        Transfer / E-Wallet
                      </span>
                      <span className="mt-0.5 block text-[11px] text-[#7A5A50]">
                        DANA {config.settings.ewalletNumber}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("qris")}
                    className={`flex items-start gap-3 rounded-[2px] border px-3 py-3 text-left transition ${
                      paymentMethod === "qris"
                        ? "border-[#BF3131] bg-[#BF3131]/8"
                        : "border-[#BF3131]/20 bg-[#FFFBF3] hover:border-[#BF3131]/45"
                    } ${FOCUS_RING}`}
                  >
                    <Icon name="qris" className="mt-0.5 h-5 w-5 shrink-0 text-[#BF3131]" />
                    <span>
                      <span className="block text-sm font-semibold text-[#2A0A0A]">
                        QRIS
                      </span>
                      <span className="mt-0.5 block text-[11px] text-[#7A5A50]">
                        Scan dari aplikasi bank/e-wallet.
                      </span>
                    </span>
                  </button>
                </div>
              </div>

              <div className="border border-[#BF3131]/20 bg-[#FFFBF3] p-3">
                {paymentMethod === "bank_transfer" ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A5A50]">
                        Transfer ke DANA
                      </p>
                      <p className="mt-0.5 font-mono text-base font-bold tracking-[0.02em] text-[#2A0A0A]">
                        {config.settings.ewalletNumber}
                      </p>
                      <p className="text-[11px] text-[#7A5A50]">
                        a.n. {config.settings.ewalletName}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void copyValue(config.settings.ewalletNumber, "ewallet")
                      }
                      className={`${BTN_SECONDARY} min-h-10 px-3 py-2 text-xs`}
                    >
                      <Icon name="copy" className="h-3.5 w-3.5" />
                      {copied === "ewallet" ? "Tersalin" : "Salin"}
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#7A5A50]">
                        QRIS PanoriCam
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-[#7A5A50]">
                        Buka gambar QR, lalu scan dengan aplikasi pembayaran.
                      </p>
                    </div>
                    <a
                      href={config.settings.qrisImageUrl}
                      target="_blank"
                      rel="noreferrer"
                      className={`${BTN_SECONDARY} min-h-10 shrink-0 px-3 py-2 text-xs`}
                    >
                      Buka QR
                    </a>
                  </div>
                )}
                <p className="mt-2 border-t border-dashed border-[#BF3131]/25 pt-2 text-[11px] font-semibold text-[#2A0A0A]">
                  Nominal: {formatRupiah(displayQuote?.totalAmount ?? 0)}
                </p>
              </div>

              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#7A5A50]">
                  Bukti pembayaran
                </p>
                <label
                  className={`mt-2 flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[2px] border border-dashed px-4 py-4 text-center transition ${
                    proof
                      ? "border-[#BF3131]/45 bg-[#BF3131]/6"
                      : "border-[#BF3131]/30 bg-[#FFFBF3] hover:bg-[#FEF3E2]/50"
                  } ${FOCUS_RING}`}
                >
                  <input
                    type="file"
                    accept="image/jpeg,image/png"
                    className="sr-only"
                    onChange={(event) =>
                      handleProofChange(event.target.files?.[0] ?? null)
                    }
                  />
                  {proofPreview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={proofPreview}
                      alt="Pratinjau bukti pembayaran"
                      className="max-h-36 w-auto border border-[#BF3131]/20 object-contain"
                    />
                  ) : (
                    <Icon name="upload" className="h-5 w-5 text-[#BF3131]" />
                  )}
                  <span className="text-xs font-semibold text-[#2A0A0A]">
                    {proof ? proof.name : "Pilih foto bukti transfer"}
                  </span>
                  <span className="text-[10px] text-[#7A5A50]">
                    JPG/PNG, maksimal 2 MB
                  </span>
                </label>
              </div>

              {isDelivery ? (
                <label className="flex items-start gap-2.5 border border-[#BF3131]/30 bg-[#BF3131]/6 p-3">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(event) => setConfirmed(event.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#BF3131]"
                  />
                  <span className="text-[11px] leading-relaxed text-[#2A0A0A]">
                    <span className="font-bold">
                      Saya sudah memeriksa alamat.
                    </span>{" "}
                    {config.settings.addressPolicy}
                  </span>
                </label>
              ) : (
                <p className="border border-dashed border-[#BF3131]/25 bg-[#FEF3E2]/45 px-3 py-2.5 text-[11px] leading-relaxed text-[#7A5A50]">
                  Ambil di{" "}
                  <span className="font-semibold text-[#2A0A0A]">
                    {config.settings.studioName}
                  </span>
                  , {config.settings.studioAddress}. Tunjukkan Order ID saat
                  mengambil.
                </p>
              )}

              {warnings.length > 0 ? (
                <ul className="space-y-1.5">
                  {warnings.map((issue) => (
                    <li
                      key={`pay-${issue.field}-${issue.message}`}
                      className="flex items-start gap-2 border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900"
                    >
                      <Icon name="warning" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      {issue.message}
                    </li>
                  ))}
                </ul>
              ) : null}

              {submitError ? (
                <p
                  role="alert"
                  className="border border-[#BF3131]/35 bg-[#BF3131]/8 px-3 py-2 text-xs leading-relaxed text-[#7A1C1C]"
                >
                  {submitError}
                </p>
              ) : null}

              {progressLabel ? (
                <p className="text-center text-[11px] font-semibold text-[#7A5A50]">
                  {progressLabel}
                </p>
              ) : null}

              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setStep(isDelivery ? "address" : "product")}
                  className={`${BTN_SECONDARY} sm:flex-1`}
                >
                  <Icon name="back" className="h-4 w-4" />
                  Kembali
                </button>
                <button
                  type="button"
                  disabled={
                    isSubmitting ||
                    isQuoting ||
                    !displayQuote ||
                    !proof ||
                    (isDelivery && !confirmed) ||
                    !addressValidation.ok
                  }
                  onClick={() => void handleSubmit()}
                  className={`${BTN_PRIMARY} sm:flex-[1.4]`}
                >
                  {isSubmitting ? "Memproses…" : "Kirim pesanan"}
                  <Icon name="arrow" className="h-4 w-4" />
                </button>
              </div>

              <p className="text-center text-[10px] leading-relaxed text-[#9A7568]">
                Dengan mengirim pesanan, kamu menyetujui kebijakan alamat di
                atas. Perubahan alamat setelah order dibuat dilakukan lewat
                admin.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
