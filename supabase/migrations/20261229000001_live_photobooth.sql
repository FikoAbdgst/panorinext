-- =============================================================================
-- PanoriCam - Live Photobooth jarak jauh (2 peserta)
--
--   live_rooms   : room undangan yang dibuat host. Host token disimpan sebagai
--                  hash SHA-256; token asli hanya dikembalikan sekali ke host.
--   live_results : hasil photostrip yang bisa dibagikan lewat token acak.
--                  Berlaku 7 hari; file disimpan di bucket privat `live-results`.
--
-- Semua akses tabel dan storage dilakukan lewat Route Handler server memakai
-- service role (RLS aktif tanpa policy publik).
-- =============================================================================

create table if not exists public.live_rooms (
  id              uuid primary key default gen_random_uuid(),
  code            text not null unique,
  host_token_hash text not null,
  frame_id        bigint references public.frames (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  expires_at      timestamptz not null default (now() + interval '24 hours'),
  constraint live_rooms_code_format check (code ~ '^[A-HJ-NP-Z2-9]{6}$')
);

comment on table public.live_rooms is
  'Room live photobooth. Kode 6 karakter dibagikan ke tamu; host memegang host token.';

create index if not exists live_rooms_expires_at_idx
  on public.live_rooms (expires_at);

drop trigger if exists live_rooms_set_updated_at on public.live_rooms;
create trigger live_rooms_set_updated_at
  before update on public.live_rooms
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- live_results
-- ---------------------------------------------------------------------------
create table if not exists public.live_results (
  id          uuid primary key default gen_random_uuid(),
  token       text not null unique,
  room_code   text not null,
  frame_id    bigint references public.frames (id) on delete set null,
  frame_name  text not null,
  image_path  text not null,
  width       integer not null check (width > 0),
  height      integer not null check (height > 0),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default (now() + interval '7 days')
);

comment on table public.live_results is
  'Hasil photostrip live. Link publik memakai token acak dan kedaluwarsa 7 hari.';

create index if not exists live_results_expires_at_idx
  on public.live_results (expires_at);

create index if not exists live_results_room_code_idx
  on public.live_results (room_code);

-- ---------------------------------------------------------------------------
-- RLS: hanya service role yang boleh mengakses tabel.
-- ---------------------------------------------------------------------------
alter table public.live_rooms enable row level security;
alter table public.live_results enable row level security;

revoke all on table public.live_rooms from anon, authenticated;
revoke all on table public.live_results from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Storage bucket privat `live-results`
--   results/{token}.png : photostrip final
--   Tidak ada policy publik; upload memakai signed upload URL dan baca lewat
--   signed URL yang dibuat server.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('live-results', 'live-results', false, 15728640,
   array['image/png', 'image/jpeg'])
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit     = excluded.file_size_limit,
      allowed_mime_types  = excluded.allowed_mime_types;
