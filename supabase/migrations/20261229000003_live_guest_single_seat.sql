-- =============================================================================
-- PanoriCam - Live Photobooth: kursi tamu sekali klaim
--
--   guest_token_hash : hash token perangkat tamu pertama yang masuk. Disimpan
--                      agar tamu yang sama tetap bisa reconnect/reload, tapi
--                      tamu lain dengan kode room yang sama ditolak.
--   guest_claimed_at : waktu kursi tamu pertama kali diklaim.
-- =============================================================================

alter table public.live_rooms
  add column if not exists guest_token_hash text,
  add column if not exists guest_claimed_at timestamptz;

comment on column public.live_rooms.guest_token_hash is
  'Hash token tamu pertama yang mengklaim room; tamu lain ditolak.';

comment on column public.live_rooms.guest_claimed_at is
  'Waktu kursi tamu pertama kali diklaim.';
