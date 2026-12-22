"use client";

import { useActionState, useEffect, useRef, useState } from "react";

import {
  createStickerImageUploadUrlAction,
  type StickerFormState,
} from "@/app/admin/(panel)/stickers/actions";
import { AiFillButton } from "@/components/admin/AiFillButton";
import { ImageUploadField } from "@/components/admin/ImageUploadField";
import { STORAGE_BUCKETS } from "@/lib/constants";
import type { StickerRow } from "@/lib/stickers/types";
import { getStickerPublicUrl } from "@/lib/stickers/url";

const INITIAL_STATE: StickerFormState = { status: "idle" };

const INPUT_CLASS =
  "w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-[#BF3131] focus:outline-none focus:ring-2 focus:ring-[#BF3131]/15";

const PRIMARY_BTN =
  "inline-flex items-center justify-center rounded-lg bg-[#BF3131] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#a52929] disabled:opacity-60";

const SECONDARY_BTN =
  "inline-flex items-center justify-center rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium text-neutral-700 transition hover:bg-neutral-50";

export function StickerForm({
  mode,
  sticker,
  action,
  onSuccess,
  onCancel,
}: {
  mode: "create" | "edit";
  sticker?: StickerRow;
  action: (
    state: StickerFormState,
    formData: FormData,
  ) => Promise<StickerFormState>;
  onSuccess?: () => void;
  onCancel?: () => void;
}) {
  const [state, formAction, isPending] = useActionState(action, INITIAL_STATE);
  const onSuccessRef = useRef(onSuccess);

  useEffect(() => {
    onSuccessRef.current = onSuccess;
  }, [onSuccess]);

  useEffect(() => {
    if (state.status === "success") {
      onSuccessRef.current?.();
    }
  }, [state]);

  const [name, setName] = useState(sticker?.name ?? "");
  const [isActive, setIsActive] = useState(sticker?.is_active ?? true);
  const [imageFile, setImageFile] = useState<File | null>(null);

  const previewUrl = sticker?.image_path
    ? getStickerPublicUrl(sticker.image_path)
    : null;

  return (
    <form action={formAction} className="space-y-4">
      {mode === "edit" && sticker ? (
        <input type="hidden" name="id" value={sticker.id} />
      ) : null}

      <div>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <label
            htmlFor="sticker-name"
            className="text-sm font-medium text-neutral-700"
          >
            Nama sticker
          </label>
          <AiFillButton
            resource="sticker"
            fields={["name"]}
            context={() => ({ name, imageName: imageFile?.name ?? "" })}
            image={imageFile}
            imageName={imageFile?.name}
            imagePath={imageFile ? null : (sticker?.image_path ?? null)}
            label="Isi nama dengan AI"
            onFill={(values) => {
              if (values.name) setName(values.name.slice(0, 80));
            }}
          />
        </div>
        <input
          id="sticker-name"
          type="text"
          name="name"
          required
          maxLength={80}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Contoh: Hati pink"
          className={`mt-1 ${INPUT_CLASS}`}
        />
      </div>

      <ImageUploadField
        name="image_path"
        label="Gambar sticker"
        hint="Latar belakang dihapus otomatis dengan AI saat gambar dipilih. Pakai PNG transparan untuk melewati langkah ini."
        bucket={STORAGE_BUCKETS.stickers}
        initialPath={sticker?.image_path ?? null}
        initialUrl={previewUrl}
        requestUpload={createStickerImageUploadUrlAction}
        removeBackground
        onFileChange={setImageFile}
      />

      <label className="flex items-center gap-2.5 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2.5 text-sm">
        <input
          type="checkbox"
          name="is_active"
          checked={isActive}
          onChange={(event) => setIsActive(event.target.checked)}
          className="h-4 w-4 accent-[#BF3131]"
        />
        <span>
          <span className="block font-medium text-neutral-800">Aktif</span>
          <span className="block text-[11px] text-neutral-500">
            Tampil di editor booth.
          </span>
        </span>
      </label>

      {state.status === "error" ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.message}
        </p>
      ) : null}

      <div className="flex flex-col-reverse gap-2 border-t border-neutral-200 pt-4 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onCancel ?? onSuccess}
          className={SECONDARY_BTN}
          disabled={isPending}
        >
          Batal
        </button>
        <button type="submit" disabled={isPending} className={PRIMARY_BTN}>
          {isPending
            ? "Menyimpan…"
            : mode === "create"
              ? "Tambah sticker"
              : "Simpan perubahan"}
        </button>
      </div>
    </form>
  );
}
