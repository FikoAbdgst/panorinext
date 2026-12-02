-- =============================================================================
-- PanoriCam - Area bolong pada overlay sampul flipbook
--
-- `cutouts` menyimpan area bolong (dalam piksel PNG asli) yang akan
-- dikosongkan pada sampul. Setiap area punya kotak pembungkus `x/y/w/h` plus
-- `mask` berisi bentuk aslinya, jadi areanya bebas dan tidak harus kotak.
-- Area ini tampil kosong di layar, dan menjadi transparan saat PNG sampul
-- diunduh supaya bisa dilubangi saat dicetak.
-- =============================================================================

alter table public.flipbook_frame_assets
  add column if not exists cutouts jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'flipbook_frame_assets_cutouts_is_array'
  ) then
    alter table public.flipbook_frame_assets
      add constraint flipbook_frame_assets_cutouts_is_array
      check (jsonb_typeof(cutouts) = 'array');
  end if;
end $$;

comment on column public.flipbook_frame_assets.cutouts is
  'Area bolong pada sampul, dalam piksel PNG asli: [{ "x": int, "y": int, "w": int, "h": int, "mask"?: string }]. `mask` = bitmask run-length base36 bentuk areanya (bebas, tidak harus kotak); tanpa mask area dianggap kotak penuh.';
