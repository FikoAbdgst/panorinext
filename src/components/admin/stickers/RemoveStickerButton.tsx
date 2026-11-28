"use client";

import { useTransition } from "react";

import { deleteStickerAction } from "@/app/admin/(panel)/stickers/actions";

export function RemoveStickerButton({ id, name }: { id: number; name: string }) {
  const [isPending, startTransition] = useTransition();

  const handleClick = () => {
    if (
      !window.confirm(
        `Hapus sticker "${name}"? Tindakan ini tidak dapat dibatalkan.`,
      )
    ) {
      return;
    }
    const formData = new FormData();
    formData.set("id", String(id));
    startTransition(async () => {
      const result = await deleteStickerAction(formData);
      if (!result.success) {
        window.alert(result.message);
      }
    });
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isPending}
      className="text-sm font-medium text-[#BF3131] underline disabled:opacity-50"
    >
      {isPending ? "Menghapus..." : "Hapus"}
    </button>
  );
}
