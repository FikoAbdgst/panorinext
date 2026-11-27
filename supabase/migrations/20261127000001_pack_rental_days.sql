-- =============================================================================
-- PanoriCam - Sewa premium per hari
-- Pembeli memilih jumlah hari (default 1). Harga paket = harga per hari.
-- =============================================================================

alter table public.transactions
  add column if not exists duration_days integer not null default 1;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'transactions_duration_days_positive'
      and conrelid = 'public.transactions'::regclass
  ) then
    alter table public.transactions
      add constraint transactions_duration_days_positive
      check (duration_days > 0);
  end if;
end
$$;

alter table public.premium_access
  add column if not exists duration_days integer;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'premium_access_duration_days_positive'
      and conrelid = 'public.premium_access'::regclass
  ) then
    alter table public.premium_access
      add constraint premium_access_duration_days_positive
      check (duration_days is null or duration_days > 0);
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- set_transaction_defaults: amount = harga per hari x jumlah hari.
-- ---------------------------------------------------------------------------
create or replace function public.set_transaction_defaults()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_price numeric(10, 2);
  v_days integer;
begin
  if num_nonnulls(new.frame_id, new.pack_id) <> 1 then
    raise exception 'Transaksi harus memiliki tepat satu frame atau pack';
  end if;

  if new.pack_id is not null then
    v_days := coalesce(new.duration_days, 1);
    if v_days < 1 or v_days > 365 then
      raise exception 'Jumlah hari sewa harus antara 1 sampai 365 hari';
    end if;

    select p.price into v_price
    from public.packs p
    where p.id = new.pack_id
      and p.is_active = true;

    if v_price is null then
      raise exception 'Paket tidak ditemukan atau tidak aktif';
    end if;

    new.duration_days := v_days;
    new.amount := v_price * v_days;
  else
    select f.price into v_price
    from public.frames f
    where f.id = new.frame_id;

    if v_price is null then
      raise exception 'Frame tidak ditemukan';
    end if;

    new.duration_days := 1;
    new.amount := v_price;
  end if;

  new.status := 'pending';
  new.approved_at := null;

  loop
    new.order_id :=
      'ORD'
      || to_char(now(), 'YYYYMMDD')
      || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    exit when not exists (
      select 1 from public.transactions t where t.order_id = new.order_id
    );
  end loop;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- approve_transaction_with_code(): bawa jumlah hari sewa ke premium_access.
-- ---------------------------------------------------------------------------
create or replace function public.approve_transaction_with_code(p_transaction_id bigint)
returns table (
  access_id bigint,
  room_code text,
  pack_id bigint,
  pack_name text,
  first_used_at timestamptz,
  expires_at timestamptz,
  revoked_at timestamptz
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_transaction public.transactions%rowtype;
  v_access public.premium_access%rowtype;
  v_pack_name text;
begin
  select * into v_transaction
  from public.transactions t
  where t.id = p_transaction_id
  for update;

  if not found then
    raise exception 'Transaksi tidak ditemukan';
  end if;

  if v_transaction.status = 'rejected' then
    raise exception 'Transaksi sudah ditolak';
  end if;

  update public.transactions
  set status = 'approved',
      approved_at = coalesce(approved_at, now())
  where id = p_transaction_id;

  if v_transaction.pack_id is null then
    return;
  end if;

  select * into v_access
  from public.premium_access a
  where a.transaction_id = p_transaction_id;

  if not found then
    insert into public.premium_access (
      transaction_id,
      pack_id,
      code,
      customer_name,
      whatsapp_number,
      duration_days
    )
    values (
      p_transaction_id,
      v_transaction.pack_id,
      public.generate_premium_code(),
      v_transaction.customer_name,
      v_transaction.whatsapp_number,
      coalesce(v_transaction.duration_days, 1)
    )
    returning * into v_access;
  elsif v_access.duration_days is null then
    update public.premium_access a
    set duration_days = coalesce(v_transaction.duration_days, 1)
    where a.id = v_access.id
    returning * into v_access;
  end if;

  select p.name into v_pack_name
  from public.packs p
  where p.id = v_access.pack_id;

  return query
    select
      v_access.id,
      v_access.code,
      v_access.pack_id,
      v_pack_name,
      v_access.first_used_at,
      v_access.expires_at,
      v_access.revoked_at;
end;
$$;

-- ---------------------------------------------------------------------------
-- redeem_premium_code(): masa aktif memakai jumlah hari yang dibeli.
-- ---------------------------------------------------------------------------
create or replace function public.redeem_premium_code(p_code text)
returns table (
  access_id bigint,
  pack_id bigint,
  pack_name text,
  room_code text,
  first_used_at timestamptz,
  expires_at timestamptz,
  session_token uuid
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_access public.premium_access%rowtype;
  v_pack public.packs%rowtype;
  v_normalized text;
  v_days integer;
begin
  v_normalized := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));

  if length(v_normalized) <> 8 then
    return;
  end if;

  select * into v_access
  from public.premium_access a
  where a.code = v_normalized
  for update;

  if not found or v_access.revoked_at is not null then
    return;
  end if;

  select * into v_pack
  from public.packs p
  where p.id = v_access.pack_id
    and p.is_active = true;

  if not found then
    return;
  end if;

  if v_access.first_used_at is null then
    v_days := coalesce(v_access.duration_days, v_pack.duration_days, 1);

    update public.premium_access a
    set first_used_at = now(),
        expires_at = now() + make_interval(days => v_days),
        duration_days = coalesce(a.duration_days, v_days),
        session_token = coalesce(a.session_token, gen_random_uuid())
    where a.id = v_access.id
    returning * into v_access;
  elsif v_access.expires_at is null or v_access.expires_at <= now() then
    return;
  elsif v_access.session_token is null then
    update public.premium_access a
    set session_token = gen_random_uuid()
    where a.id = v_access.id
    returning * into v_access;
  end if;

  return query
    select
      v_access.id,
      v_access.pack_id,
      v_pack.name,
      v_access.code,
      v_access.first_used_at,
      v_access.expires_at,
      v_access.session_token;
end;
$$;

revoke all on function public.redeem_premium_code(text) from public;
grant execute on function public.redeem_premium_code(text) to service_role;

revoke all on function public.approve_transaction_with_code(bigint) from public;
grant execute on function public.approve_transaction_with_code(bigint) to service_role;
