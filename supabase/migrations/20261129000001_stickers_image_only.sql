-- Sticker booth hanya berupa gambar; kategori dan sticker emoji tidak dipakai.
delete from public.stickers
where kind <> 'image'
   or image_path is null
   or length(btrim(image_path)) = 0;

alter table public.stickers
  alter column kind set default 'image';

alter table public.stickers
  drop constraint if exists stickers_kind_check;

alter table public.stickers
  add constraint stickers_image_only_check
  check (kind = 'image');

alter table public.stickers
  drop column if exists category;

alter table public.stickers
  alter column image_path set not null;

alter table public.stickers
  drop constraint if exists stickers_payload_check;

alter table public.stickers
  add constraint stickers_payload_check
  check (length(btrim(image_path)) > 0);
