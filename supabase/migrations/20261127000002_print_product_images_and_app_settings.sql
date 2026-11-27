-- =============================================================================
-- PanoriCam - Foto produk cetak + pengaturan umum (QRIS)
--
--   print_products.image_path  foto contoh produk, diunggah admin
--   app_settings               pengaturan lintas fitur (gambar QRIS)
--
-- Bucket baru:
--   print-products  publik, foto contoh produk cetak (tulis admin)
--   general         publik, aset pengaturan umum seperti QRIS (tulis admin)
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Foto contoh produk cetak
-- ---------------------------------------------------------------------------
alter table public.print_products
  add column if not exists image_path text;

-- ---------------------------------------------------------------------------
-- app_settings: satu baris pengaturan umum.
-- ---------------------------------------------------------------------------
create table if not exists public.app_settings (
  id               boolean primary key default true check (id),
  qris_image_path  text,
  updated_at       timestamptz not null default now()
);

insert into public.app_settings (id)
values (true)
on conflict (id) do nothing;

drop trigger if exists app_settings_set_updated_at on public.app_settings;
create trigger app_settings_set_updated_at
  before update on public.app_settings
  for each row execute function public.set_updated_at();

alter table public.app_settings enable row level security;

drop policy if exists app_settings_admin_all on public.app_settings;
create policy app_settings_admin_all
  on public.app_settings for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Storage buckets
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('print-products', 'print-products', true, 5242880,
   array['image/png', 'image/jpeg', 'image/webp']),
  ('general', 'general', true, 5242880,
   array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit     = excluded.file_size_limit,
      allowed_mime_types  = excluded.allowed_mime_types;

drop policy if exists print_products_bucket_read_public on storage.objects;
create policy print_products_bucket_read_public
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'print-products');

drop policy if exists print_products_bucket_admin_write on storage.objects;
create policy print_products_bucket_admin_write
  on storage.objects for all
  to authenticated
  using (bucket_id = 'print-products' and public.is_admin())
  with check (bucket_id = 'print-products' and public.is_admin());

drop policy if exists general_bucket_read_public on storage.objects;
create policy general_bucket_read_public
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'general');

drop policy if exists general_bucket_admin_write on storage.objects;
create policy general_bucket_admin_write
  on storage.objects for all
  to authenticated
  using (bucket_id = 'general' and public.is_admin())
  with check (bucket_id = 'general' and public.is_admin());
