"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { createPoseReferenceAction } from "@/app/admin/(panel)/pose-references/actions";
import { Modal } from "@/components/admin/Modal";

import { PoseReferenceForm } from "./PoseReferenceForm";

export function PoseReferenceCreateModal() {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-lg bg-[#BF3131] px-4 py-2 text-sm font-medium text-white hover:bg-[#a52929]"
      >
        + Tambah Referensi
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Tambah Referensi Pose"
        size="md"
      >
        <PoseReferenceForm
          mode="create"
          action={createPoseReferenceAction}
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
