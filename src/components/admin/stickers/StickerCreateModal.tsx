"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { createStickerAction } from "@/app/admin/(panel)/stickers/actions";
import { Modal } from "@/components/admin/Modal";

import { StickerForm } from "./StickerForm";

export function StickerCreateModal() {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-lg bg-[#BF3131] px-4 py-2 text-sm font-medium text-white hover:bg-[#a52929]"
      >
        + Tambah Sticker
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Tambah Sticker"
        size="md"
      >
        <StickerForm
          mode="create"
          action={createStickerAction}
          onCancel={() => setOpen(false)}
          onSuccess={() => {
            setOpen(false);
            router.refresh();
          }}
        />
      </Modal>
    </>
  );
}
