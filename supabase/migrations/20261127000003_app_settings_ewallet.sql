-- =============================================================================
-- PanoriCam - E-wallet pindah ke pengaturan umum
--
-- Nomor dan nama pemilik e-wallet kini satu rumah dengan gambar QRIS di
-- app_settings, supaya data pembayaran tidak terpecah antar halaman.
-- =============================================================================

alter table public.app_settings
  add column if not exists ewallet_number text not null default '',
  add column if not exists ewallet_name   text not null default '';

-- Bawa nilai lama dari print_settings sekali, supaya admin tidak kehilangan
-- data e-wallet yang sudah terisi.
update public.app_settings as s
set ewallet_number = p.ewallet_number,
    ewallet_name   = p.ewallet_name
from public.print_settings as p
where s.id
  and p.id
  and s.ewallet_number = ''
  and p.ewallet_number <> '';
