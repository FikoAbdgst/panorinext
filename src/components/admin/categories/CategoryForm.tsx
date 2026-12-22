"use client";

import { useActionState, useEffect, useRef, useState } from "react";

import type { CategoryFormState } from "@/app/admin/(panel)/categories/actions";
import { AiFillButton } from "@/components/admin/AiFillButton";

type CategoryFormCategory = {
  id: number;
  name: string;
};

type CategoryFormProps = {
  mode: "create" | "edit";
  action: (state: CategoryFormState, formData: FormData) => Promise<CategoryFormState>;
  category?: CategoryFormCategory;
  onSuccess?: () => void;
};

const INITIAL_STATE: CategoryFormState = { status: "idle" };

export function CategoryForm({ mode, action, category, onSuccess }: CategoryFormProps) {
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

  const [name, setName] = useState(category?.name ?? "");

  return (
    <form action={formAction} className="space-y-5">
      {state.status === "error" && state.message ? (
        <p className="rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700">
          {state.message}
        </p>
      ) : null}

      <div className="flex flex-col gap-1 text-sm">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <label
            htmlFor="category-name"
            className="font-medium text-neutral-700"
          >
            Nama Kategori
          </label>
          <AiFillButton
            resource="category"
            fields={["name"]}
            context={() => ({ name })}
            label="Saran nama AI"
            onFill={(values) => {
              if (values.name) setName(values.name.slice(0, 255));
            }}
          />
        </div>
        <input
          id="category-name"
          name="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
          maxLength={255}
          className="rounded-lg border border-neutral-300 px-3 py-2"
          placeholder="mis. Aesthetic"
        />
      </div>

      <button
        type="submit"
        disabled={isPending}
        className="rounded-lg bg-[#BF3131] px-5 py-2 font-medium text-white hover:bg-[#a52929] disabled:opacity-60"
      >
        {isPending
          ? "Menyimpan..."
          : mode === "create"
            ? "Simpan Kategori"
            : "Perbarui Kategori"}
      </button>
    </form>
  );
}
