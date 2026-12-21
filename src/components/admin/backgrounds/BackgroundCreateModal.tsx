"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { createBackgroundAction } from "@/app/admin/(panel)/backgrounds/actions";
import { Modal } from "@/components/admin/Modal";

import { BackgroundForm } from "./BackgroundForm";

export function BackgroundCreateModal() {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-lg bg-[#BF3131] px-4 py-2 text-sm font-medium text-white hover:bg-[#a52929]"
      >
        + Tambah Latar
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Tambah Latar Booth"
        size="md"
      >
        <BackgroundForm
          mode="create"
          action={createBackgroundAction}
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
