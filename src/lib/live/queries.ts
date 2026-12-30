import "server-only";

import { FRAME_STANDARD_SIZE, STORAGE_BUCKETS } from "@/lib/constants";
import type { FrameSlot } from "@/lib/frames/types";
import { getFramePublicUrl } from "@/lib/frames/url";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  isSupabaseAdminConfigured,
  warnSupabaseNotConfigured,
} from "@/lib/supabase/config";
import type { Tables } from "@/lib/supabase/database.types";

import { LIVE_RESULT_TTL_DAYS } from "./config";
import { normalizeRoomCode } from "./tokens";
import type { LiveFrame } from "./types";

export type LiveRoomRow = Tables<"live_rooms">;
export type LiveResultRow = Tables<"live_results">;

/** Room dianggap kedaluwarsa setelah melewati `expires_at`. */
export function isLiveRoomExpired(expiresAt: string): boolean {
  return new Date(expiresAt).getTime() <= Date.now();
}

/**
 * Kode room sekali pakai: begitu photostrip berhasil disimpan, room ditandai
 * selesai dan kode tidak bisa dipakai masuk atau menjepret lagi.
 */
export function isLiveRoomCompleted(
  room: Pick<LiveRoomRow, "completed_at" | "result_token">,
): boolean {
  return Boolean(room.completed_at || room.result_token);
}

/**
 * Frame live = semua frame photostrip yang punya minimal 1 slot (gratis
 * maupun premium, jumlah slot genap maupun ganjil). Tiap putaran mengisi 1
 * slot berisi foto host + tamu, jadi jumlah putaran sama dengan jumlah slot.
 */
export async function listLiveFrames(): Promise<LiveFrame[]> {
  if (!isSupabaseAdminConfigured()) {
    warnSupabaseNotConfigured();
    return [];
  }
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("frames")
    .select("id, name, image_path, width, height, slots, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(`Gagal memuat frame live: ${error.message}`);
  }

  return (data ?? [])
    .map((row) => {
      const slots = (row.slots ?? []) as FrameSlot[];
      if (!row.image_path || slots.length === 0) {
        return null;
      }
      return {
        id: row.id,
        name: row.name,
        imageUrl: getFramePublicUrl(row.image_path),
        width: row.width || FRAME_STANDARD_SIZE.width,
        height: row.height || FRAME_STANDARD_SIZE.height,
        slots,
        roundCount: slots.length,
      } satisfies LiveFrame;
    })
    .filter((frame): frame is LiveFrame => frame !== null);
}

export async function getLiveFrameById(id: number): Promise<LiveFrame | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  const frames = await listLiveFrames();
  return frames.find((frame) => frame.id === id) ?? null;
}

export async function getLiveRoomByCode(
  rawCode: string,
): Promise<LiveRoomRow | null> {
  if (!isSupabaseAdminConfigured()) {
    warnSupabaseNotConfigured();
    return null;
  }
  const code = normalizeRoomCode(rawCode);
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("live_rooms")
    .select("*")
    .eq("code", code)
    .maybeSingle();
  if (error) {
    throw new Error(`Gagal memuat room live: ${error.message}`);
  }
  return data ?? null;
}

export async function createLiveRoomRow(input: {
  code: string;
  hostTokenHash: string;
  frameId: number | null;
  expiresAt: string;
}): Promise<LiveRoomRow | null> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("live_rooms")
    .insert({
      code: input.code,
      host_token_hash: input.hostTokenHash,
      frame_id: input.frameId,
      expires_at: input.expiresAt,
    })
    .select("*")
    .single();
  if (error) {
    // 23505 = unique violation; pemanggil mencoba kode lain.
    if (error.code === "23505") return null;
    throw new Error(`Gagal membuat room live: ${error.message}`);
  }
  return data;
}

export async function updateLiveRoomFrame(
  code: string,
  frameId: number,
): Promise<void> {
  const supabase = createAdminClient();
  const { error } = await supabase
    .from("live_rooms")
    .update({ frame_id: frameId })
    .eq("code", normalizeRoomCode(code));
  if (error) {
    throw new Error(`Gagal menyimpan frame live: ${error.message}`);
  }
}

/**
 * Tutup room karena host keluar sebelum photostrip selesai. `completed_at`
 * diisi tanpa `result_token`; kondisi ini membedakan room yang ditutup host
 * dari room yang selesai dengan hasil. Hanya berhasil sekali.
 */
export async function closeLiveRoom(code: string): Promise<boolean> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("live_rooms")
    .update({ completed_at: new Date().toISOString() })
    .eq("code", normalizeRoomCode(code))
    .is("completed_at", null)
    .select("id")
    .maybeSingle();
  if (error) {
    throw new Error(`Gagal menutup room live: ${error.message}`);
  }
  return Boolean(data);
}

/**
 * Tandai room selesai secara atomik. Hanya berhasil sekali (saat
 * `completed_at` masih null); pemanggil berikutnya mendapat `false`.
 */
export async function markLiveRoomCompleted(
  code: string,
  resultToken: string,
): Promise<boolean> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("live_rooms")
    .update({
      completed_at: new Date().toISOString(),
      result_token: resultToken,
    })
    .eq("code", normalizeRoomCode(code))
    .is("completed_at", null)
    .select("id")
    .maybeSingle();
  if (error) {
    throw new Error(`Gagal menandai room live selesai: ${error.message}`);
  }
  return Boolean(data);
}

/**
 * Klaim kursi tamu secara atomik. Hanya berhasil bila belum ada tamu lain
 * yang mengklaim dan room belum selesai.
 */
export async function claimLiveRoomGuest(
  code: string,
  guestTokenHash: string,
): Promise<boolean | "unavailable"> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("live_rooms")
    .update({
      guest_token_hash: guestTokenHash,
      guest_claimed_at: new Date().toISOString(),
    })
    .eq("code", normalizeRoomCode(code))
    .is("guest_token_hash", null)
    .is("completed_at", null)
    .select("id")
    .maybeSingle();
  if (error) {
    // Kolom kursi tamu belum ada (migrasi live_guest_single_seat belum
    // diterapkan). Jangan blokir tamu; pemanggil tetap boleh menerbitkan
    // token tanpa mengunci kursi.
    const missingColumn =
      error.code === "42703" ||
      error.code === "PGRST204" ||
      /guest_token_hash|guest_claimed_at/.test(error.message);
    if (missingColumn) {
      console.warn(
        "[live] kolom kursi tamu belum ada; jalankan migrasi 20261229000003_live_guest_single_seat.sql:",
        error.message,
      );
      return "unavailable";
    }
    throw new Error(`Gagal mengklaim kursi tamu live: ${error.message}`);
  }
  return Boolean(data);
}

export async function getLiveResultByToken(
  token: string,
): Promise<LiveResultRow | null> {
  if (!isSupabaseAdminConfigured()) {
    warnSupabaseNotConfigured();
    return null;
  }
  const supabase = createAdminClient();
  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from("live_results")
    .select("*")
    .eq("token", token)
    .gt("expires_at", nowIso)
    .maybeSingle();
  if (error) {
    throw new Error(`Gagal memuat hasil live: ${error.message}`);
  }
  return data ?? null;
}

export async function createLiveResultRow(input: {
  token: string;
  roomCode: string;
  frameId: number | null;
  frameName: string;
  imagePath: string;
  width: number;
  height: number;
  expiresAt: string;
}): Promise<LiveResultRow> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("live_results")
    .insert({
      token: input.token,
      room_code: input.roomCode,
      frame_id: input.frameId,
      frame_name: input.frameName,
      image_path: input.imagePath,
      width: input.width,
      height: input.height,
      expires_at: input.expiresAt,
    })
    .select("*")
    .single();
  if (error) {
    throw new Error(`Gagal menyimpan hasil live: ${error.message}`);
  }
  return data;
}

/**
 * Pembersihan malas (lazy cleanup): dipanggil sesekali dari route handler.
 * Hapus hasil kedaluwarsa beserta file storage-nya, lalu room yang sudah lewat
 * masa berlaku. Tidak pernah melempar error ke pemanggil.
 */
export async function cleanupExpiredLiveData(): Promise<void> {
  if (!isSupabaseAdminConfigured()) return;
  try {
    const supabase = createAdminClient();
    const nowIso = new Date().toISOString();

    const { data: expiredResults } = await supabase
      .from("live_results")
      .select("id, image_path")
      .lt("expires_at", nowIso)
      .limit(50);

    if (expiredResults && expiredResults.length > 0) {
      const paths = expiredResults
        .map((row) => row.image_path)
        .filter((path): path is string => Boolean(path));
      if (paths.length > 0) {
        await supabase.storage
          .from(STORAGE_BUCKETS.liveResults)
          .remove(paths)
          .catch(() => undefined);
      }
      const ids = expiredResults.map((row) => row.id);
      await supabase.from("live_results").delete().in("id", ids);
    }

    // Room yang belum selesai dihapus setelah TTL 24 jam. Room yang sudah
    // selesai disimpan sampai masa berlaku hasilnya habis supaya link kode
    // lama tetap mengarah ke halaman hasil/kedaluwarsa.
    await supabase
      .from("live_rooms")
      .delete()
      .lt("expires_at", nowIso)
      .is("completed_at", null);

    const completedBeforeIso = new Date(
      Date.now() - LIVE_RESULT_TTL_DAYS * 24 * 60 * 60 * 1000,
    ).toISOString();
    await supabase
      .from("live_rooms")
      .delete()
      .lt("completed_at", completedBeforeIso);
  } catch {
    // Cleanup bersifat best-effort; jangan ganggu alur utama.
  }
}
