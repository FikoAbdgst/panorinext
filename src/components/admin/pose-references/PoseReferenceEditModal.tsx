"use client";

import { useRouter } from "next/navigation";

import { updatePoseReferenceAction } from "@/app/admin/(panel)/pose-references/actions";
import { Modal } from "@/components/admin/Modal";
import type { PoseReferenceRow } from "@/lib/pose-references/types";

import { PoseReferenceForm } from "./PoseReferenceForm";

export function PoseReferenceEditModal({
  reference,
  open,
  onClose,
}: {
  reference: PoseReferenceRow;
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Edit referensi: ${reference.title}`}
      size="md"
    >
      <PoseReferenceForm
        mode="edit"
        reference={reference}
        action={updatePoseReferenceAction.bind(null, reference.id)}
        onCancel={onClose}
        onSuccess={() => {
          onClose();
          router.refresh();
        }}
      />
    </Modal>
  );
}
