"use client";

import { useRouter } from "next/navigation";

import { updateStickerAction } from "@/app/admin/(panel)/stickers/actions";
import { Modal } from "@/components/admin/Modal";
import type { StickerRow } from "@/lib/stickers/types";

import { StickerForm } from "./StickerForm";

export function StickerEditModal({
  sticker,
  open,
  onClose,
}: {
  sticker: StickerRow;
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Edit sticker: ${sticker.name}`}
      size="md"
    >
      <StickerForm
        mode="edit"
        sticker={sticker}
        action={updateStickerAction.bind(null, sticker.id)}
        onCancel={onClose}
        onSuccess={() => {
          onClose();
          router.refresh();
        }}
      />
    </Modal>
  );
}
