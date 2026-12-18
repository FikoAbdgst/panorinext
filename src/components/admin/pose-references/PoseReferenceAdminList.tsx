"use client";

import { useMemo, useState } from "react";

import type { PoseReferenceRow } from "@/lib/pose-references/types";
import { getPoseReferencePublicUrl } from "@/lib/pose-references/url";

import { PoseReferenceCreateModal } from "./PoseReferenceCreateModal";
import { PoseReferenceEditModal } from "./PoseReferenceEditModal";
import { RemovePoseReferenceButton } from "./RemovePoseReferenceButton";

type StatusFilter = "all" | "active" | "inactive";

export function PoseReferenceAdminList({
  references,
}: {
  references: PoseReferenceRow[];
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [editing, setEditing] = useState<PoseReferenceRow | null>(null);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return references.filter((reference) => {
      if (term) {
        const haystack = `${reference.title} ${reference.category ?? ""}`.toLowerCase();
        if (!haystack.includes(term)) {
          return false;
        }
      }
      if (statusFilter === "active" && !reference.is_active) {
        return false;
      }
      if (statusFilter === "inactive" && reference.is_active) {
        return false;
      }
      return true;
    });
  }, [references, search, statusFilter]);

  const hasFilters = search.trim() !== "" || statusFilter !== "all";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari judul atau kategori..."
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
        <PoseReferenceCreateModal />
      </div>

      {filtered.length === 0 ? (
        <p className="admin-empty">
          {references.length === 0
            ? "Belum ada referensi pose. Tambahkan referensi pertama Anda."
            : hasFilters
              ? "Tidak ada referensi yang cocok dengan filter."
              : "Belum ada referensi pose."}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table>
            <thead>
              <tr>
                <th className="px-4 py-3">Preview</th>
                <th className="px-4 py-3">Judul</th>
                <th className="px-4 py-3">Kategori</th>
                <th className="px-4 py-3">Urutan</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((reference) => (
                <tr key={reference.id} className="align-middle">
                  <td className="px-4 py-3">
                    <span className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-lg border border-neutral-200 bg-neutral-50">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={getPoseReferencePublicUrl(reference.image_path)}
                        alt={reference.title}
                        className="h-full w-full object-cover"
                      />
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-neutral-800">
                      {reference.title}
                    </div>
                    <div className="text-xs text-neutral-400">
                      #{reference.id}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-neutral-600">
                    {reference.category || "—"}
                  </td>
                  <td className="px-4 py-3 tabular-nums text-neutral-600">
                    {reference.sort_order}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        reference.is_active
                          ? "bg-green-100 text-green-800"
                          : "bg-neutral-100 text-neutral-500"
                      }`}
                    >
                      {reference.is_active ? "Aktif" : "Nonaktif"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-4">
                      <button
                        type="button"
                        onClick={() => setEditing(reference)}
                        className="text-sm font-medium text-[#BF3131] underline"
                      >
                        Edit
                      </button>
                      <RemovePoseReferenceButton
                        id={reference.id}
                        title={reference.title}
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
        Menampilkan {filtered.length} dari {references.length} referensi.
      </p>

      {editing ? (
        <PoseReferenceEditModal
          key={editing.id}
          reference={editing}
          open
          onClose={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}
