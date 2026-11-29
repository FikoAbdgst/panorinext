"use client";

import { useMemo, useState } from "react";

import type { StickerRow } from "@/lib/stickers/types";
import { getStickerPublicUrl } from "@/lib/stickers/url";

import { RemoveStickerButton } from "./RemoveStickerButton";
import { StickerCreateModal } from "./StickerCreateModal";
import { StickerEditModal } from "./StickerEditModal";

type StatusFilter = "all" | "active" | "inactive";

export function StickerAdminList({ stickers }: { stickers: StickerRow[] }) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [editing, setEditing] = useState<StickerRow | null>(null);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return stickers.filter((sticker) => {
      if (term && !sticker.name.toLowerCase().includes(term)) {
        return false;
      }
      if (statusFilter === "active" && !sticker.is_active) {
        return false;
      }
      if (statusFilter === "inactive" && sticker.is_active) {
        return false;
      }
      return true;
    });
  }, [stickers, search, statusFilter]);

  const hasFilters = search.trim() !== "" || statusFilter !== "all";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari sticker..."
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
        <StickerCreateModal />
      </div>

      {filtered.length === 0 ? (
        <p className="admin-empty">
          {stickers.length === 0
            ? "Belum ada sticker. Tambahkan sticker pertama Anda."
            : hasFilters
              ? "Tidak ada sticker yang cocok dengan filter."
              : "Belum ada sticker."}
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
              {filtered.map((sticker) => (
                <tr key={sticker.id} className="align-middle">
                  <td className="px-4 py-3">
                    <span className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-lg border border-neutral-200 bg-neutral-50 text-2xl">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={getStickerPublicUrl(sticker.image_path)}
                        alt={sticker.name}
                        className="h-full w-full object-contain p-1"
                      />
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-neutral-800">
                      {sticker.name}
                    </div>
                    <div className="text-xs text-neutral-400">
                      #{sticker.id}
                    </div>
                  </td>
                  <td className="px-4 py-3 tabular-nums text-neutral-600">
                    {sticker.sort_order}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        sticker.is_active
                          ? "bg-green-100 text-green-800"
                          : "bg-neutral-100 text-neutral-500"
                      }`}
                    >
                      {sticker.is_active ? "Aktif" : "Nonaktif"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-4">
                      <button
                        type="button"
                        onClick={() => setEditing(sticker)}
                        className="text-sm font-medium text-[#BF3131] underline"
                      >
                        Edit
                      </button>
                      <RemoveStickerButton id={sticker.id} name={sticker.name} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-xs text-neutral-500">
        Menampilkan {filtered.length} dari {stickers.length} sticker.
      </p>

      {editing ? (
        <StickerEditModal
          key={editing.id}
          sticker={editing}
          open
          onClose={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}
