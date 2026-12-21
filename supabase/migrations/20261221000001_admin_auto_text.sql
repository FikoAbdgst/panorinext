-- =============================================================================
-- Teks otomatis admin
--   frames.description  = deskripsi katalog frame (di-generate dari nama/kategori)
--   testimonials.caption = caption galeri/testimoni untuk landing page
-- =============================================================================

alter table public.frames
  add column if not exists description text;

alter table public.testimonials
  add column if not exists caption text;

comment on column public.frames.description is
  'Deskripsi singkat frame untuk katalog publik.';
comment on column public.testimonials.caption is
  'Caption galeri/testimoni yang ditampilkan di landing page.';
