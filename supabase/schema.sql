-- Supabase schema for Reindeering II: Giao thời.
-- Run once in the Supabase SQL Editor. All data access happens on the server
-- with the service role key, so RLS is enabled with no public policies.

create extension if not exists pgcrypto;

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete cascade,
  name text not null,
  description text,
  image_url text,
  is_available boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.tickets (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  ticket_no integer not null,
  guest_name text not null,
  phone text,
  email text,
  note text,
  source_key text,
  group_index integer,
  checked_in_at timestamptz,
  ordered_at timestamptz,
  order_id uuid,
  reserved_at timestamptz,
  reservation_token text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_no integer not null,
  guest_name text not null,
  seat text not null,
  status text not null default 'new' check (status in ('new', 'done', 'delivered')),
  guest_token text not null unique,
  created_at timestamptz not null default now(),
  done_at timestamptz,
  delivered_at timestamptz
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  ticket_id uuid not null unique,
  ticket_code text not null,
  menu_item_id uuid,
  item_name text not null,
  item_image_url text,
  quantity integer not null default 1,
  note text,
  created_at timestamptz not null default now()
);

create table if not exists public.settings (
  key text primary key,
  value text not null
);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

-- Migration-safe: add columns on projects created from an older schema.
alter table public.tickets add column if not exists ticket_no integer default 0;
alter table public.tickets add column if not exists email text;
alter table public.tickets add column if not exists source_key text;
alter table public.tickets add column if not exists group_index integer;
alter table public.orders add column if not exists order_no integer default 0;
alter table public.order_items add column if not exists note text;

create index if not exists idx_tickets_code on public.tickets (code);
create index if not exists idx_tickets_reservation on public.tickets (reservation_token);
create index if not exists idx_tickets_ticket_no on public.tickets (ticket_no);
create index if not exists idx_tickets_source_group
  on public.tickets (source_key, group_index) where source_key is not null;
create index if not exists idx_menu_category on public.menu_items (category_id);
create index if not exists idx_order_items_order on public.order_items (order_id);
create index if not exists idx_orders_order_no on public.orders (order_no);

alter table public.categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.tickets enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.settings enable row level security;
alter table public.push_subscriptions enable row level security;

-- Sequences for sequential numbering (reset-safe for test data).
create sequence if not exists public.orders_order_no_seq start 1 increment 1;
create sequence if not exists public.ticket_code_seq start 1 increment 1;

-- Reserve tickets temporarily while a guest picks drinks (15 minutes default).
-- Returns { ok: true, tickets: [...] } or { ok: false, invalid: [...] }.
create or replace function public.reserve_tickets(
  p_codes text[],
  p_token text,
  p_ttl_minutes integer default 15
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
  v_ticket public.tickets%rowtype;
  v_invalid jsonb := '[]'::jsonb;
  v_cutoff timestamptz := now() - make_interval(mins => p_ttl_minutes);
  v_result jsonb;
begin
  foreach v_code in array p_codes loop
    select * into v_ticket from public.tickets where code = v_code for update;

    if not found then
      v_invalid := v_invalid || jsonb_build_object('code', v_code, 'reason', 'NOT_FOUND');
    elsif v_ticket.ordered_at is not null then
      v_invalid := v_invalid || jsonb_build_object('code', v_code, 'reason', 'ALREADY_ORDERED');
    elsif v_ticket.checked_in_at is null then
      v_invalid := v_invalid || jsonb_build_object('code', v_code, 'reason', 'NOT_CHECKED_IN');
    elsif v_ticket.reserved_at is not null
          and v_ticket.reserved_at >= v_cutoff
          and v_ticket.reservation_token is distinct from p_token then
      v_invalid := v_invalid || jsonb_build_object('code', v_code, 'reason', 'RESERVED');
    end if;
  end loop;

  if jsonb_array_length(v_invalid) > 0 then
    return jsonb_build_object('ok', false, 'invalid', v_invalid);
  end if;

  update public.tickets
  set reserved_at = now(), reservation_token = p_token, updated_at = now()
  where code = any (p_codes);

  select jsonb_build_object(
    'ok', true,
    'tickets', coalesce(jsonb_agg(to_jsonb(t) order by t.code), '[]'::jsonb)
  )
  into v_result
  from public.tickets t
  where t.reservation_token = p_token;

  return v_result;
end;
$$;

-- Create N tickets from guest details. Returns array of ticket rows.
create or replace function public.create_tickets(
  p_guest_name text,
  p_phone text,
  p_email text,
  p_note text,
  p_quantity integer default 1
)
returns setof public.tickets
language plpgsql
security definer
set search_path = public
as $$
declare
  v_i integer;
  v_next integer;
  v_ticket public.tickets%rowtype;
begin
  select coalesce(max(ticket_no), 0) into v_next from public.tickets;

  for v_i in 1..greatest(1, least(50, p_quantity)) loop
    v_next := v_next + 1;

    insert into public.tickets
      (id, code, ticket_no, guest_name, phone, email, note, source_key, group_index,
       created_at, updated_at)
    values
      (gen_random_uuid(),
       'RDR-' || lpad(v_next::text, 3, '0'),
       v_next,
       trim(p_guest_name),
       nullif(trim(p_phone), ''),
       nullif(trim(p_email), ''),
       nullif(trim(p_note), ''),
       null,
       v_i - 1,
       now(),
       now())
    returning * into v_ticket;

    return next v_ticket;
  end loop;
end;
$$;

-- Import ticket groups keyed by source_key (idempotent re-import).
-- Input: jsonb array of {sourceKey, guestName, phone, email, note, quantity}.
-- Returns {inserted, updated, skipped, groups:[{sourceKey, codes:[]}], errors:[]}.
create or replace function public.import_ticket_groups(p_rows jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row jsonb;
  v_source_key text;
  v_guest_name text;
  v_phone text;
  v_email text;
  v_note text;
  v_quantity integer;
  v_next integer;
  v_i integer;
  v_existing_count integer;
  v_inserted integer := 0;
  v_skipped integer := 0;
  v_groups jsonb := '[]'::jsonb;
  v_errors jsonb := '[]'::jsonb;
  v_codes jsonb;
  v_code text;
begin
  select coalesce(max(ticket_no), 0) into v_next from public.tickets;

  for v_row in select * from jsonb_array_elements(p_rows) loop
    v_source_key := nullif(trim(coalesce(v_row->>'sourceKey', '')), '');
    v_guest_name := trim(coalesce(v_row->>'guestName', ''));
    v_phone := nullif(trim(coalesce(v_row->>'phone', '')), '');
    v_email := nullif(trim(coalesce(v_row->>'email', '')), '');
    v_note := nullif(trim(coalesce(v_row->>'note', '')), '');
    v_quantity := greatest(1, least(50, coalesce((v_row->>'quantity')::integer, 1)));

    if v_guest_name = '' then
      v_skipped := v_skipped + 1;
      v_errors := v_errors || jsonb_build_object('error', 'thiếu tên khách');
      continue;
    end if;

    -- Idempotent: if source_key already has tickets, return existing codes.
    if v_source_key is not null then
      select count(*) into v_existing_count
      from public.tickets where source_key = v_source_key;
      if v_existing_count > 0 then
        select coalesce(jsonb_agg(code order by group_index), '[]'::jsonb)
        into v_codes
        from public.tickets where source_key = v_source_key;
        v_groups := v_groups || jsonb_build_object('sourceKey', v_source_key, 'codes', v_codes);
        continue;
      end if;
    end if;

    v_codes := '[]'::jsonb;
    for v_i in 1..v_quantity loop
      v_next := v_next + 1;
      v_code := 'RDR-' || lpad(v_next::text, 3, '0');

      insert into public.tickets
        (id, code, ticket_no, guest_name, phone, email, note, source_key, group_index,
         created_at, updated_at)
      values
        (gen_random_uuid(), v_code, v_next, v_guest_name, v_phone, v_email, v_note,
         v_source_key, v_i - 1, now(), now());

      v_codes := v_codes || to_jsonb(v_code);
      v_inserted := v_inserted + 1;
    end loop;

    v_groups := v_groups || jsonb_build_object('sourceKey', v_source_key, 'codes', v_codes);
  end loop;

  return jsonb_build_object(
    'inserted', v_inserted,
    'updated', 0,
    'skipped', v_skipped,
    'groups', v_groups,
    'errors', v_errors
  );
end;
$$;

-- Atomic order creation: lock tickets, write order + items, mark tickets used.
-- order_no is assigned from the sequence inside this transaction.
create or replace function public.place_order(
  p_guest_name text,
  p_seat text,
  p_token text,
  p_items jsonb,
  p_guest_token text,
  p_order_id uuid,
  p_ttl_minutes integer default 15
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reserved_count integer;
  v_item_count integer;
  v_distinct_count integer;
  v_updated integer;
  v_ticket public.tickets%rowtype;
  v_order_no integer;
begin
  if trim(coalesce(p_guest_name, '')) = '' or trim(coalesce(p_seat, '')) = '' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_ITEMS',
      'message', 'Vui lòng nhập tên và chỗ ngồi.');
  end if;

  -- Lock up-front so two simultaneous requests with one token cannot create two orders.
  select count(*) into v_reserved_count
  from (
    select 1 from public.tickets
    where reservation_token = p_token
      and reserved_at >= now() - make_interval(mins => p_ttl_minutes)
      and ordered_at is null
    for update
  ) locked;

  if v_reserved_count = 0 then
    return jsonb_build_object(
      'ok', false,
      'error', 'RESERVATION_EXPIRED',
      'message', 'Phiên đặt nước đã hết hạn. Vui lòng tải lại trang và nhập lại mã vé.'
    );
  end if;

  select count(*), count(distinct upper(trim(e->>'code')))
  into v_item_count, v_distinct_count
  from jsonb_array_elements(p_items) e;

  if v_item_count <> v_reserved_count or v_item_count <> v_distinct_count then
    return jsonb_build_object(
      'ok', false,
      'error', 'INVALID_ITEMS',
      'message', 'Vui lòng chọn đúng một món nước cho mỗi mã vé.'
    );
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_items) e
    left join public.menu_items m
      on m.id = case
        when e->>'menuItemId' ~ '^[0-9a-fA-F-]{36}$'
        then (e->>'menuItemId')::uuid
        else null
      end
      and m.is_available = true
    where m.id is null
  ) then
    return jsonb_build_object(
      'ok', false,
      'error', 'ITEM_UNAVAILABLE',
      'message', 'Có món vừa được cập nhật hoặc tạm hết. Vui lòng chọn món khác.'
    );
  end if;

  for v_ticket in
    select * from public.tickets
    where reservation_token = p_token
      and reserved_at >= now() - make_interval(mins => p_ttl_minutes)
      and ordered_at is null
    for update
  loop
    if not exists (
      select 1 from jsonb_array_elements(p_items) e
      where upper(trim(e->>'code')) = v_ticket.code
    ) then
      return jsonb_build_object(
        'ok', false,
        'error', 'INVALID_ITEMS',
        'message', 'Vui lòng chọn đúng một món nước cho mỗi mã vé.'
      );
    end if;
  end loop;

  select nextval('public.orders_order_no_seq') into v_order_no;

  insert into public.orders (id, order_no, guest_name, seat, status, guest_token, created_at)
  values (p_order_id, v_order_no, trim(p_guest_name), trim(p_seat), 'new', p_guest_token, now());

  insert into public.order_items
    (order_id, ticket_id, ticket_code, menu_item_id, item_name, item_image_url, quantity, note, created_at)
  select p_order_id, t.id, t.code, m.id, m.name, m.image_url, 1,
         nullif(btrim(e->>'note'), ''), now()
  from jsonb_array_elements(p_items) e
  join public.tickets t
    on t.code = upper(trim(e->>'code'))
   and t.reservation_token = p_token
  join public.menu_items m
    on m.id = case
      when e->>'menuItemId' ~ '^[0-9a-fA-F-]{36}$'
      then (e->>'menuItemId')::uuid
      else null
    end
  where m.is_available = true;

  update public.tickets
  set ordered_at = now(),
      order_id = p_order_id,
      reserved_at = null,
      reservation_token = null,
      updated_at = now()
  where reservation_token = p_token and ordered_at is null;

  get diagnostics v_updated = row_count;
  if v_updated <> v_reserved_count then
    raise exception 'TICKET_CHANGED';
  end if;

  return jsonb_build_object('ok', true, 'orderId', p_order_id);
end;
$$;

-- Undo one ticket's order (admin correction). Deletes an orphaned order too.
create or replace function public.reset_ticket_order(p_ticket_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order_id uuid;
  v_remaining integer;
  v_deleted boolean := false;
begin
  select order_id into v_order_id from public.tickets where id = p_ticket_id for update;
  if not found then
    return jsonb_build_object('orderId', null, 'orderDeleted', false);
  end if;

  delete from public.order_items where ticket_id = p_ticket_id;

  update public.tickets
  set ordered_at = null, order_id = null, reserved_at = null,
      reservation_token = null, updated_at = now()
  where id = p_ticket_id;

  if v_order_id is not null then
    select count(*) into v_remaining from public.order_items where order_id = v_order_id;
    if v_remaining = 0 then
      delete from public.orders where id = v_order_id;
      v_deleted := true;
    end if;
  end if;

  return jsonb_build_object('orderId', v_order_id, 'orderDeleted', v_deleted);
end;
$$;

-- Public bucket for menu images. Change SUPABASE_STORAGE_BUCKET if renamed.
insert into storage.buckets (id, name, public)
values ('menu-images', 'menu-images', true)
on conflict (id) do nothing;
