-- Repair per-item notes on projects created before the note column existed.
-- Symptom this fixes: guests type a note (e.g. "Nhiều đá, 2 gói đường") but the
-- note never shows in admin/staff views because:
--   1) public.order_items had no `note` column, and
--   2) an older 6-argument public.place_order() overload silently dropped notes.
--
-- Safe to run more than once.

alter table public.order_items add column if not exists note text;

-- The app always calls place_order with p_ttl_minutes, so keep only the
-- note-aware 7-argument definition to avoid PostgREST overload ambiguity.
drop function if exists public.place_order(text, text, text, jsonb, text, uuid);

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
