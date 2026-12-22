"use client";

import { useActionState, useEffect, useRef, useState } from "react";

import {
  createPoseReferenceImageUploadUrlAction,
  type PoseReferenceFormState,
} from "@/app/admin/(panel)/pose-references/actions";
import { AiFillButton } from "@/components/admin/AiFillButton";
import { ImageUploadField } from "@/components/admin/ImageUploadField";
import { STORAGE_BUCKETS } from "@/lib/constants";
import type { PoseReferenceRow } from "@/lib/pose-references/types";
import { getPoseReferencePublicUrl } from "@/lib/pose-references/url";

const INITIAL_STATE: PoseReferenceFormState = { status: "idle" };

const INPUT_CLASS =
  "w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-[#BF3131] focus:outline-none focus:ring-2 focus:ring-[#BF3131]/15";

const PRIMARY_BTN =
  "inline-flex items-center justify-center rounded-lg bg-[#BF3131] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#a52929] disabled:opacity-60";

const SECONDARY_BTN =
  "inline-flex items-center justify-center rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium text-neutral-700 transition hover:bg-neutral-50";

export function PoseReferenceForm({
  mode,
  reference,
  action,
  onSuccess,
  onCancel,
}: {
  mode: "create" | "edit";
  reference?: PoseReferenceRow;
  action: (
    state: PoseReferenceFormState,
    formData: FormData,
  ) => Promise<PoseReferenceFormState>;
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

  const [title, setTitle] = useState(reference?.title ?? "");
  const [category, setCategory] = useState(reference?.category ?? "");
  const [isActive, setIsActive] = useState(reference?.is_active ?? true);
  const [imageFile, setImageFile] = useState<File | null>(null);

  const previewUrl = reference?.image_path
    ? getPoseReferencePublicUrl(reference.image_path)
    : null;

  return (
    <form action={formAction} className="space-y-4">
      {mode === "edit" && reference ? (
        <input type="hidden" name="id" value={reference.id} />
      ) : null}

      <div>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <label
            htmlFor="pose-reference-title"
            className="font-medium text-neutral-700"
          >
            Judul referensi
          </label>
          <AiFillButton
            resource="pose-reference"
            fields={["title", "category"]}
            context={() => ({
              title,
              category,
              imageName: imageFile?.name ?? "",
            })}
            image={imageFile}
            imageName={imageFile?.name}
            imagePath={
              imageFile ? null : (reference?.image_path ?? null)
            }
            label="Isi judul & kategori"
            onFill={(values) => {
              if (values.title) setTitle(values.title.slice(0, 80));
              if (values.category !== undefined) {
                setCategory(values.category.slice(0, 40));
              }
            }}
          />
        </div>
        <input
          id="pose-reference-title"
          type="text"
          name="title"
          required
          maxLength={80}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Contoh: Tunjuk kamera"
          className={`mt-1 ${INPUT_CLASS}`}
        />
      </div>

      <div>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-neutral-700">
            Kategori{" "}
            <span className="font-normal text-neutral-400">(opsional)</span>
          </span>
          <input
            type="text"
            name="category"
            maxLength={40}
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            placeholder="Contoh: Lucu, Berdua, Elegan"
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <ImageUploadField
        name="image_path"
        label="Gambar referensi"
        hint="Gunakan gambar atau meme yang jelas. Format PNG, JPG, atau WebP, maksimal 5 MB."
        bucket={STORAGE_BUCKETS.poseReferences}
        initialPath={reference?.image_path ?? null}
        initialUrl={previewUrl}
        requestUpload={createPoseReferenceImageUploadUrlAction}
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
            Tampil di kamera booth dan flipbook.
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
              ? "Tambah referensi"
              : "Simpan perubahan"}
        </button>
      </div>
    </form>
  );
}
