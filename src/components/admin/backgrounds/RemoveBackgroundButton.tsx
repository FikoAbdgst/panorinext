"use client";

import { useTransition } from "react";

import { deleteBackgroundAction } from "@/app/admin/(panel)/backgrounds/actions";

export function RemoveBackgroundButton({
  id,
  name,
}: {
  id: number;
  name: string;
}) {
  const [isPending, startTransition] = useTransition();

  const handleClick = () => {
    if (
      !window.confirm(
        `Hapus latar "${name}"? Tindakan ini tidak dapat dibatalkan.`,
      )
    ) {
      return;
    }
    const formData = new FormData();
    formData.set("id", String(id));
    startTransition(async () => {
      const result = await deleteBackgroundAction(formData);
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
