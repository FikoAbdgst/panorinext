"use client";

import { useActionState, useEffect, useRef, useState } from "react";

import {
  createStickerImageUploadUrlAction,
  type StickerFormState,
} from "@/app/admin/(panel)/stickers/actions";
import { ImageUploadField } from "@/components/admin/ImageUploadField";
import { STORAGE_BUCKETS } from "@/lib/constants";
import type { StickerKind, StickerRow } from "@/lib/stickers/types";
import { getStickerPublicUrl } from "@/lib/stickers/url";

const INITIAL_STATE: StickerFormState = { status: "idle" };

const INPUT_CLASS =
  "w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-[#BF3131] focus:outline-none focus:ring-2 focus:ring-[#BF3131]/15";

const PRIMARY_BTN =
  "inline-flex items-center justify-center rounded-lg bg-[#BF3131] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#a52929] disabled:opacity-60";

const SECONDARY_BTN =
  "inline-flex items-center justify-center rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium text-neutral-700 transition hover:bg-neutral-50";

const EMOJI_SUGGESTIONS = ["❤️", "✨", "⭐", "🌸", "🎉", "😎", "🔥", "🌈", "📸", "🦋"];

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
  const [kind, setKind] = useState<StickerKind>(sticker?.kind ?? "emoji");
  const [glyph, setGlyph] = useState(sticker?.glyph ?? "");
  const [category, setCategory] = useState(sticker?.category ?? "");
  const [sortOrder, setSortOrder] = useState(String(sticker?.sort_order ?? 0));
  const [isActive, setIsActive] = useState(sticker?.is_active ?? true);

  const previewUrl =
    sticker?.kind === "image" && sticker.image_path
      ? getStickerPublicUrl(sticker.image_path)
      : null;

  return (
    <form action={formAction} className="space-y-4">
      {mode === "edit" && sticker ? (
        <input type="hidden" name="id" value={sticker.id} />
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-neutral-700">Nama sticker</span>
          <input
            type="text"
            name="name"
            required
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Contoh: Hati pink"
            className={INPUT_CLASS}
          />
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-neutral-700">Kategori</span>
          <input
            type="text"
            name="category"
            maxLength={40}
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            placeholder="Love, Party, Nature…"
            className={INPUT_CLASS}
            list="sticker-category-options"
          />
          <span className="text-[11px] text-neutral-500">
            Dipakai untuk mengelompokkan sticker di editor.
          </span>
        </label>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-neutral-700">
          Tipe sticker
        </legend>
        <div className="flex flex-wrap gap-2">
          {(
            [
              { value: "emoji", label: "Emoji", hint: "Tanpa upload" },
              { value: "image", label: "Gambar", hint: "PNG / WebP" },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={kind === option.value}
              onClick={() => setKind(option.value)}
              className={`flex min-w-32 flex-col items-start gap-0.5 rounded-lg border px-3 py-2 text-left transition ${
                kind === option.value
                  ? "border-[#BF3131] bg-[#FEF3E2]"
                  : "border-neutral-300 bg-white hover:bg-neutral-50"
              }`}
            >
              <span className="text-sm font-semibold text-neutral-900">
                {option.label}
              </span>
              <span className="text-[11px] text-neutral-500">{option.hint}</span>
            </button>
          ))}
        </div>
        <input type="hidden" name="kind" value={kind} />
      </fieldset>

      {kind === "emoji" ? (
        <div className="space-y-2">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-neutral-700">Emoji</span>
            <input
              type="text"
              name="glyph"
              maxLength={12}
              value={glyph}
              onChange={(event) => setGlyph(event.target.value)}
              placeholder="Tempel satu emoji, mis. ❤️"
              className={`${INPUT_CLASS} max-w-40 text-center text-2xl`}
            />
          </label>
          <div className="flex flex-wrap gap-1.5">
            {EMOJI_SUGGESTIONS.map((option) => (
              <button
                key={option}
                type="button"
                aria-label={`Pakai emoji ${option}`}
                onClick={() => setGlyph(option)}
                className={`flex h-10 w-10 items-center justify-center rounded-lg border text-xl transition ${
                  glyph === option
                    ? "border-[#BF3131] bg-[#FEF3E2]"
                    : "border-neutral-200 bg-white hover:bg-neutral-50"
                }`}
              >
                {option}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <ImageUploadField
          name="image_path"
          label="Gambar sticker"
          hint="Pakai PNG transparan, atau centang hapus latar otomatis untuk membuang background polos."
          bucket={STORAGE_BUCKETS.stickers}
          initialPath={sticker?.image_path ?? null}
          initialUrl={previewUrl}
          requestUpload={createStickerImageUploadUrlAction}
          removeBackground
        />
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-neutral-700">Urutan</span>
          <input
            type="number"
            name="sort_order"
            min={0}
            max={9999}
            value={sortOrder}
            onChange={(event) => setSortOrder(event.target.value)}
            className={INPUT_CLASS}
          />
          <span className="text-[11px] text-neutral-500">
            Angka kecil tampil lebih dulu.
          </span>
        </label>

        <label className="flex items-center gap-2.5 self-end rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2.5 text-sm">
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
      </div>

      <datalist id="sticker-category-options">
        {["Love", "Sparkle", "Nature", "Party", "Fun", "Frame", "Label"].map(
          (option) => (
            <option key={option} value={option} />
          ),
        )}
      </datalist>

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
