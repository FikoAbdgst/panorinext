"use client";

import { useMemo, useState } from "react";

import type { BackgroundRow } from "@/lib/backgrounds/types";
import { getBackgroundPublicUrl } from "@/lib/backgrounds/url";

import { BackgroundCreateModal } from "./BackgroundCreateModal";
import { BackgroundEditModal } from "./BackgroundEditModal";
import { RemoveBackgroundButton } from "./RemoveBackgroundButton";

type StatusFilter = "all" | "active" | "inactive";

export function BackgroundAdminList({
  backgrounds,
}: {
  backgrounds: BackgroundRow[];
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [editing, setEditing] = useState<BackgroundRow | null>(null);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return backgrounds.filter((background) => {
      if (term && !background.name.toLowerCase().includes(term)) {
        return false;
      }
      if (statusFilter === "active" && !background.is_active) {
        return false;
      }
      if (statusFilter === "inactive" && background.is_active) {
        return false;
      }
      return true;
    });
  }, [backgrounds, search, statusFilter]);

  const hasFilters = search.trim() !== "" || statusFilter !== "all";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari latar..."
            className="w-full max-w-xs rounded-lg border border-neutral-300 px-3 py-2 text-sm"
          />
          <select
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value as StatusFilter)
            }
            className="admin-inline-control rounded-lg border border-neutral-300 px-3 py-2 text-sm"
          >
            <option value="all">Semua Status</option>
            <option value="active">Aktif</option>
            <option value="inactive">Nonaktif</option>
          </select>
        </div>
        <BackgroundCreateModal />
      </div>

      {filtered.length === 0 ? (
        <p className="admin-empty">
          {backgrounds.length === 0
            ? "Belum ada latar booth. Tambahkan foto latar pertama Anda."
            : hasFilters
              ? "Tidak ada latar yang cocok dengan filter."
              : "Belum ada latar booth."}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table>
            <thead>
              <tr>
                <th className="px-4 py-3">Preview</th>
                <th className="px-4 py-3">Nama</th>
                <th className="px-4 py-3">Urutan</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((background) => (
                <tr key={background.id} className="align-middle">
                  <td className="px-4 py-3">
                    <span className="flex h-14 w-20 items-center justify-center overflow-hidden rounded-lg border border-neutral-200 bg-neutral-50">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={getBackgroundPublicUrl(background.image_path)}
                        alt={background.name}
                        className="h-full w-full object-cover"
                      />
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-neutral-800">
                      {background.name}
                    </div>
                    <div className="text-xs text-neutral-400">
                      #{background.id}
                    </div>
                  </td>
                  <td className="px-4 py-3 tabular-nums text-neutral-600">
                    {background.sort_order}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        background.is_active
                          ? "bg-green-100 text-green-800"
                          : "bg-neutral-100 text-neutral-500"
                      }`}
                    >
                      {background.is_active ? "Aktif" : "Nonaktif"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-4">
                      <button
                        type="button"
                        onClick={() => setEditing(background)}
                        className="text-sm font-medium text-[#BF3131] underline"
                      >
                        Edit
                      </button>
                      <RemoveBackgroundButton
                        id={background.id}
                        name={background.name}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-xs text-neutral-500">
        Menampilkan {filtered.length} dari {backgrounds.length} latar.
      </p>

      {editing ? (
        <BackgroundEditModal
          key={editing.id}
          background={editing}
          open
          onClose={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}
