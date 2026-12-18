-- =============================================================================
-- PanoriCam - Sumber testimoni: photobooth atau flipbook
--   source: 'booth' (default, data lama) atau 'flipbook'
-- =============================================================================

alter table public.testimonials
  add column if not exists source text not null default 'booth';

alter table public.testimonials
  drop constraint if exists testimonials_source_check;

alter table public.testimonials
  add constraint testimonials_source_check
  check (source in ('booth', 'flipbook'));

create index if not exists testimonials_source_idx
  on public.testimonials (source);
