import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

export type SortableAdminTable =
  | "booth_backgrounds"
  | "pose_references"
  | "stickers"
  | "flipbook_frames"
  | "packs"
  | "print_products"
  | "print_shipping_zones";

/**
 * Urutan tampil untuk data baru: satu angka di atas urutan terbesar yang ada
 * (atau 0 jika tabel masih kosong). Dipakai saat membuat data agar admin tidak
 * perlu mengisi kolom urutan manual.
 */
export async function getNextSortOrder(
  table: SortableAdminTable,
): Promise<number> {
  const supabase = createAdminClient();
  let max: number | null = null;

  if (table === "booth_backgrounds") {
    const { data } = await supabase
      .from("booth_backgrounds")
      .select("sort_order")
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    max = data?.sort_order ?? null;
  } else if (table === "pose_references") {
    const { data } = await supabase
      .from("pose_references")
      .select("sort_order")
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    max = data?.sort_order ?? null;
  } else if (table === "stickers") {
    const { data } = await supabase
      .from("stickers")
      .select("sort_order")
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    max = data?.sort_order ?? null;
  } else if (table === "flipbook_frames") {
    const { data } = await supabase
      .from("flipbook_frames")
      .select("sort_order")
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    max = data?.sort_order ?? null;
  } else if (table === "packs") {
    const { data } = await supabase
      .from("packs")
      .select("sort_order")
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    max = data?.sort_order ?? null;
  } else if (table === "print_products") {
    const { data } = await supabase
      .from("print_products")
      .select("sort_order")
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    max = data?.sort_order ?? null;
  } else {
    const { data } = await supabase
      .from("print_shipping_zones")
      .select("sort_order")
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    max = data?.sort_order ?? null;
  }

  return max === null ? 0 : max + 1;
}
