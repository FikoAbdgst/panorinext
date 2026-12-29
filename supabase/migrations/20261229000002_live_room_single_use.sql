-- =============================================================================
-- PanoriCam - Live Photobooth: kode room sekali pakai
--
--   completed_at : diisi setelah photostrip berhasil diunggah ke storage.
--                  Setelah terisi, token LiveKit tidak diterbitkan lagi untuk
--                  kode ini dan halaman room mengarahkan ke hasil.
--   result_token : token hasil live (/live/hasil/{token}) milik room ini.
-- =============================================================================

alter table public.live_rooms
  add column if not exists completed_at timestamptz,
  add column if not exists result_token text;

comment on column public.live_rooms.completed_at is
  'Diisi setelah hasil photostrip berhasil disimpan; kode room tidak bisa dipakai lagi.';

comment on column public.live_rooms.result_token is
  'Token hasil live (/live/hasil/{token}) untuk room yang sudah selesai.';

create index if not exists live_rooms_result_token_idx
  on public.live_rooms (result_token);
