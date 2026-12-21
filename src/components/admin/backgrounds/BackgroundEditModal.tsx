"use client";

import { useRouter } from "next/navigation";

import { updateBackgroundAction } from "@/app/admin/(panel)/backgrounds/actions";
import { Modal } from "@/components/admin/Modal";
import type { BackgroundRow } from "@/lib/backgrounds/types";

import { BackgroundForm } from "./BackgroundForm";

export function BackgroundEditModal({
  background,
  open,
  onClose,
}: {
  background: BackgroundRow;
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Edit latar: ${background.name}`}
      size="md"
    >
      <BackgroundForm
        mode="edit"
        background={background}
        action={updateBackgroundAction.bind(null, background.id)}
        onCancel={onClose}
        onSuccess={() => {
          onClose();
          router.refresh();
        }}
      />
    </Modal>
  );
}
