-- =============================================================================
-- Frame buatan user
--   Frame katalog tetap dikurasi admin (`is_public = true`).
--   Frame hasil desain user disimpan tersembunyi (`is_public = false`) agar
--   bisa dipakai kamera lewat /booth?frame_id=... tanpa masuk katalog.
--   `expires_at` dipakai pembersihan berkala untuk frame user yang lama.
-- =============================================================================

alter table public.frames
  add column if not exists is_public boolean not null default true,
  add column if not exists expires_at timestamptz;
create index if not exists frames_is_public_idx
  on public.frames (is_public)
  where is_public;
create index if not exists frames_expires_at_idx
  on public.frames (expires_at)
  where expires_at is not null;
comment on column public.frames.is_public is
  'false = frame buatan user, tampil lewat link saja dan tidak masuk katalog.';
comment on column public.frames.expires_at is
  'Batas waktu frame user disimpan. NULL = frame katalog permanen.';
