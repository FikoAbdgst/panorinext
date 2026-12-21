import "server-only";

import { connection } from "next/server";

import type {
  CatalogFilters,
  CatalogFrame,
  FrameAccessType,
  FrameSlot,
} from "@/lib/frames/types";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  isSupabaseAdminConfigured,
  warnSupabaseNotConfigured,
} from "@/lib/supabase/config";

export type CategoryOption = {
  id: number;
  name: string;
  icon: string | null;
};

export type FrameRow = {
  id: number;
  name: string;
  slug: string;
  image_path: string | null;
  description: string | null;
  price: number;
  access_type: FrameAccessType;
  used: number;
  width: number;
  height: number;
  slots: FrameSlot[];
  category_id: number | null;
};

export type FrameListRow = FrameRow & {
  category_name: string | null;
};

export type TopFrameRow = {
  id: number;
  name: string;
  image_path: string | null;
  price: number;
  access_type: FrameAccessType;
  used: number;
  width: number;
  height: number;
  slots: FrameSlot[];
  category_icon: string | null;
  category_name: string | null;
};

const FRAME_COLUMNS =
  "id, name, slug, image_path, description, price, access_type, used, width, height, slots, category_id";
const FRAME_COLUMNS_LEGACY =
  "id, name, slug, image_path, price, access_type, used, width, height, slots, category_id";

/** Sebelum migrasi teks otomatis dijalankan, kolom description belum ada. */
export function isMissingDescriptionColumn(message?: string | null): boolean {
  return Boolean(message && /description/i.test(message) && /does not exist/i.test(message));
}

function withDescription<T extends { description?: string | null }>(
  frame: T,
): T & { description: string | null } {
  return { ...frame, description: frame.description ?? null };
}

export async function listCategories(
  orderBy: "name" | "idDesc" = "name",
): Promise<CategoryOption[]> {
  await connection();
  if (!isSupabaseAdminConfigured()) {
    warnSupabaseNotConfigured();
    return [];
  }
  const supabase = createAdminClient();
  const { data, error } =
    orderBy === "idDesc"
      ? await supabase
          .from("categories")
          .select("id, name, icon")
          .order("id", { ascending: false })
      : await supabase
          .from("categories")
          .select("id, name, icon")
          .order("name", { ascending: true });
  if (error) {
    throw new Error(`Gagal memuat kategori: ${error.message}`);
  }
  return data ?? [];
}

export async function getCategoryById(
  id: number,
): Promise<CategoryOption | null> {
  await connection();
  if (!isSupabaseAdminConfigured()) {
    warnSupabaseNotConfigured();
    return null;
  }
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("categories")
    .select("id, name, icon")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    throw new Error(`Gagal memuat kategori: ${error.message}`);
  }
  return data ?? null;
}

export async function listFrames(): Promise<FrameListRow[]> {
  await connection();
  if (!isSupabaseAdminConfigured()) {
    warnSupabaseNotConfigured();
    return [];
  }
  const supabase = createAdminClient();
  type OptionalDescriptionFrame = Omit<FrameRow, "description"> & {
    description?: string | null;
  };
  const categoriesPromise = listCategories();
  const primary = await supabase
    .from("frames")
    .select(FRAME_COLUMNS)
    .order("created_at", { ascending: false });
  let rows: OptionalDescriptionFrame[] = [];
  let fetchError: string | null = null;
  if (!primary.error) {
    rows = (primary.data ?? []) as OptionalDescriptionFrame[];
  } else if (isMissingDescriptionColumn(primary.error.message)) {
    const fallback = await supabase
      .from("frames")
      .select(FRAME_COLUMNS_LEGACY)
      .order("created_at", { ascending: false });
    if (fallback.error) {
      fetchError = fallback.error.message;
    } else {
      rows = (fallback.data ?? []) as OptionalDescriptionFrame[];
    }
  } else {
    fetchError = primary.error.message;
  }
  const categories = await categoriesPromise;
  if (fetchError) {
    throw new Error(`Gagal memuat frame: ${fetchError}`);
  }
  const categoryNames = new Map(categories.map((item) => [item.id, item.name]));
  return rows.map((frame) => {
    const normalized = withDescription(frame);
    return {
      ...normalized,
      category_name:
        normalized.category_id !== null ? categoryNames.get(normalized.category_id) ?? null : null,
    };
  });
}

export async function listTopFrames(limit = 3): Promise<TopFrameRow[]> {
  await connection();
  if (!isSupabaseAdminConfigured()) {
    warnSupabaseNotConfigured();
    return [];
  }
  const supabase = createAdminClient();
  const [framesResult, categories] = await Promise.all([
    supabase
        .from("frames")
        .select(
          "id, name, image_path, price, access_type, used, width, height, slots, category_id",
        )
        .eq("access_type", "free")
        .order("used", { ascending: false })
        .limit(limit),
    listCategories(),
  ]);
  if (framesResult.error) {
    throw new Error(`Gagal memuat frame unggulan: ${framesResult.error.message}`);
  }
  const categoryMap = new Map(categories.map((item) => [item.id, item]));
  return (framesResult.data ?? []).map((frame) => {
    const category =
      frame.category_id !== null ? categoryMap.get(frame.category_id) : undefined;
    return {
      id: frame.id,
      name: frame.name,
      image_path: frame.image_path,
      price: frame.price,
      access_type: frame.access_type,
      used: frame.used,
      width: frame.width,
      height: frame.height,
      slots: frame.slots ?? [],
      category_icon: category?.icon ?? null,
      category_name: category?.name ?? null,
    };
  });
}

export async function getFrameById(id: number): Promise<FrameRow | null> {
  await connection();
  if (!isSupabaseAdminConfigured()) {
    warnSupabaseNotConfigured();
    return null;
  }
  const supabase = createAdminClient();
  type OptionalDescriptionFrame = Omit<FrameRow, "description"> & {
    description?: string | null;
  };
  const primary = await supabase
    .from("frames")
    .select(FRAME_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  let data: OptionalDescriptionFrame | null = null;
  let fetchError: string | null = null;
  if (!primary.error) {
    data = (primary.data ?? null) as OptionalDescriptionFrame | null;
  } else if (isMissingDescriptionColumn(primary.error.message)) {
    const fallback = await supabase
      .from("frames")
      .select(FRAME_COLUMNS_LEGACY)
      .eq("id", id)
      .maybeSingle();
    if (fallback.error) {
      fetchError = fallback.error.message;
    } else {
      data = (fallback.data ?? null) as OptionalDescriptionFrame | null;
    }
  } else {
    fetchError = primary.error.message;
  }
  if (fetchError) {
    throw new Error(`Gagal memuat frame: ${fetchError}`);
  }
  return data ? withDescription(data) : null;
}

/**
 * Verifikasi transaksi berbayar untuk guard `/booth`.
 * `transactions` hanya bisa dibaca admin, jadi query ini memakai service role.
 */
export async function getApprovedTransaction(
  orderId: string,
  frameId: number,
): Promise<{ id: number; order_id: string; status: string } | null> {
  await connection();
  if (!isSupabaseAdminConfigured()) {
    warnSupabaseNotConfigured();
    return null;
  }
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("transactions")
    .select("id, order_id, status")
    .eq("order_id", orderId)
    .eq("frame_id", frameId)
    .eq("status", "approved")
    .maybeSingle();
  if (error) {
    throw new Error(`Gagal memverifikasi transaksi: ${error.message}`);
  }
  return data ?? null;
}

type CatalogFrameQueryRow = {
  id: number;
  name: string;
  description: string | null;
  image_path: string | null;
  price: number;
  access_type: FrameAccessType;
  used: number;
  width: number;
  height: number;
  slots: FrameSlot[];
  category_id: number | null;
  created_at: string;
};

export async function listCatalogFrames(
  filters: CatalogFilters,
): Promise<CatalogFrame[]> {
  await connection();
  if (!isSupabaseAdminConfigured()) {
    warnSupabaseNotConfigured();
    return [];
  }
  const supabase = createAdminClient();

  const categoriesPromise = listCategories();
  let query = supabase
    .from("frames")
    .select(
      "id, name, description, image_path, price, access_type, used, width, height, slots, category_id, created_at",
    )
    .eq("access_type", "free");
  if (filters.categoryId) {
    query = query.eq("category_id", filters.categoryId);
  }
  if (filters.freeOnly) {
    query = query.eq("access_type", "free");
  }
  const primary = await query;
  let rows: CatalogFrameQueryRow[] = [];
  let fetchError: string | null = null;
  if (!primary.error) {
    rows = (primary.data ?? []) as CatalogFrameQueryRow[];
  } else if (isMissingDescriptionColumn(primary.error.message)) {
    let legacyQuery = supabase
      .from("frames")
      .select(
        "id, name, image_path, price, access_type, used, width, height, slots, category_id, created_at",
      )
      .eq("access_type", "free");
    if (filters.categoryId) {
      legacyQuery = legacyQuery.eq("category_id", filters.categoryId);
    }
    if (filters.freeOnly) {
      legacyQuery = legacyQuery.eq("access_type", "free");
    }
    const fallback = await legacyQuery;
    if (fallback.error) {
      fetchError = fallback.error.message;
    } else {
      rows = (fallback.data ?? []).map((frame) => ({
        ...frame,
        description: null,
      }));
    }
  } else {
    fetchError = primary.error.message;
  }
  const categories = await categoriesPromise;
  if (fetchError) {
    throw new Error(`Gagal memuat frame: ${fetchError}`);
  }

  const categoryMap = new Map(categories.map((item) => [item.id, item]));

  if (filters.sortPopular) {
    rows.sort((a, b) => b.used - a.used);
  } else {
    rows.sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );
  }

  return rows
    .map((frame) => {
      const category =
        frame.category_id !== null ? categoryMap.get(frame.category_id) : undefined;
      return {
        id: frame.id,
        name: frame.name,
        description: frame.description ?? null,
        image_path: frame.image_path,
        price: frame.price,
        access_type: frame.access_type,
        used: frame.used,
        width: frame.width,
        height: frame.height,
        slots: frame.slots ?? [],
        category_icon: category?.icon ?? null,
        category_name: category?.name ?? null,
      };
    })
    .filter((frame) =>
      filters.slots ? frame.slots.length === filters.slots : true,
    );
}

/** ID kategori yang benar-benar dipakai oleh minimal satu frame. */
export async function listFrameCategoryIds(): Promise<number[]> {
  await connection();
  if (!isSupabaseAdminConfigured()) {
    warnSupabaseNotConfigured();
    return [];
  }
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("frames")
    .select("category_id")
    .eq("access_type", "free");
  if (error) {
    throw new Error(`Gagal memuat kategori frame: ${error.message}`);
  }
  const ids = new Set<number>();
  for (const row of data ?? []) {
    if (row.category_id !== null) ids.add(row.category_id);
  }
  return [...ids];
}

/** Daftar jumlah slot unik yang ada di seluruh frame, urut menaik. */
export async function listFrameSlotCounts(): Promise<number[]> {
  await connection();
  if (!isSupabaseAdminConfigured()) {
    warnSupabaseNotConfigured();
    return [];
  }
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("frames")
    .select("id, slots")
    .eq("access_type", "free");
  if (error) {
    throw new Error(`Gagal memuat jumlah slot: ${error.message}`);
  }
  const counts = new Set<number>();
  for (const row of data ?? []) {
    counts.add((row.slots ?? []).length);
  }
  return [...counts].sort((a, b) => a - b);
}
