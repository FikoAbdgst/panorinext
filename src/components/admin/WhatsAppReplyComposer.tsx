"use client";

import { useEffect, useState } from "react";

import { Modal } from "@/components/admin/Modal";
import {
  generateWhatsAppReply,
  type WhatsAppReplyPurpose,
} from "@/lib/admin/auto-text";
import { buildWhatsappUrl } from "@/lib/whatsapp";

const PURPOSE_OPTIONS: Array<{
  value: WhatsAppReplyPurpose;
  label: string;
}> = [
  { value: "transaction_pending", label: "Pesanan sedang dicek" },
  { value: "transaction_approved", label: "Pembayaran disetujui" },
  { value: "transaction_rejected", label: "Bukti pembayaran kurang jelas" },
  { value: "room_code", label: "Kirim kode ruang premium" },
  { value: "follow_up", label: "Follow-up / tanya kabar" },
];

export function WhatsAppReplyComposer({
  customerName,
  whatsappNumber,
  itemName,
  orderId = null,
  code = null,
  days = null,
  defaultPurpose = "follow_up",
  triggerLabel = "Balas WA",
  triggerClassName = "rounded-md bg-green-600 px-3 py-1 text-xs font-medium whitespace-nowrap text-white hover:bg-green-700",
}: {
  customerName?: string | null;
  whatsappNumber?: string | null;
  itemName?: string | null;
  orderId?: string | null;
  code?: string | null;
  days?: number | null;
  defaultPurpose?: WhatsAppReplyPurpose;
  triggerLabel?: string;
  triggerClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [purpose, setPurpose] = useState<WhatsAppReplyPurpose>(defaultPurpose);
  const [origin, setOrigin] = useState("");
  const [variant, setVariant] = useState(0);
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setOrigin(window.location.origin);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const buildMessage = (
    nextPurpose: WhatsAppReplyPurpose,
    nextVariant: number,
  ) =>
    generateWhatsAppReply({
      purpose: nextPurpose,
      customerName,
      itemName,
      orderId,
      code,
      days,
      origin:
        origin ||
        (typeof window !== "undefined"
          ? window.location.origin
          : "https://panoricam.com"),
      variant: nextVariant,
    });

  const handleOpen = () => {
    setPurpose(defaultPurpose);
    setVariant(0);
    setMessage(buildMessage(defaultPurpose, 0));
    setCopied(false);
    setOpen(true);
  };

  const handlePurposeChange = (next: WhatsAppReplyPurpose) => {
    setPurpose(next);
    setVariant(0);
    setMessage(buildMessage(next, 0));
  };

  const handleRegenerate = () => {
    const nextVariant = variant + 1;
    setVariant(nextVariant);
    setMessage(buildMessage(purpose, nextVariant));
  };

  const canSend = Boolean(whatsappNumber && message.trim());

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className={triggerClassName}
      >
        {triggerLabel}
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Balasan WhatsApp Otomatis"
        size="md"
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-xs font-semibold uppercase text-neutral-500">
                Jenis balasan
              </span>
              <select
                value={purpose}
                onChange={(event) =>
                  handlePurposeChange(event.target.value as WhatsAppReplyPurpose)
                }
                className="rounded-lg border border-neutral-300 px-3 py-2 text-sm"
              >
                {PURPOSE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-col gap-1 text-sm">
              <span className="text-xs font-semibold uppercase text-neutral-500">
                Tujuan
              </span>
              <p className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-700">
                {customerName?.trim() || "Tanpa nama"}
                {whatsappNumber ? ` · ${whatsappNumber}` : " · nomor belum ada"}
              </p>
            </div>
          </div>

          <label className="flex flex-col gap-1 text-sm">
            <span className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold uppercase text-neutral-500">
              Isi pesan (bisa diedit)
              <button
                type="button"
                onClick={handleRegenerate}
                className="rounded-md border border-[#BF3131]/30 bg-[#FEF3E2] px-2.5 py-1 text-[11px] font-semibold normal-case text-[#BF3131] hover:bg-[#FBE5CC]"
              >
                ✨ Buat ulang otomatis
              </button>
            </span>
            <textarea
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              rows={11}
              className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm leading-relaxed"
            />
          </label>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={async () => {
                if (!message.trim()) return;
                await navigator.clipboard.writeText(message);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1500);
              }}
              className="rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-100"
            >
              {copied ? "Tersalin" : "Salin pesan"}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-md border border-neutral-300 bg-white px-3 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-100"
            >
              Tutup
            </button>
            {canSend ? (
              <a
                href={buildWhatsappUrl(whatsappNumber ?? "", message)}
                target="_blank"
                rel="noreferrer"
                className="rounded-md bg-green-600 px-3 py-2 text-xs font-medium text-white hover:bg-green-700"
              >
                Kirim via WhatsApp
              </a>
            ) : (
              <span className="text-xs text-neutral-400">
                Nomor WhatsApp tidak tersedia.
              </span>
            )}
          </div>
        </div>
      </Modal>
    </>
  );
}
