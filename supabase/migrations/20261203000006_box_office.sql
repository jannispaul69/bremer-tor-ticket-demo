-- Abendkasse: Verkauf vor Ort mit Kassenschichten (Wechselgeld, Kassensturz), Zahlung bar, Kartenterminal oder online (Stripe).
create table public.pos_shifts (
  id                 uuid primary key default gen_random_uuid(),
  area_id            uuid not null references public.areas(id),
  register_name      text not null default 'Kasse 1',
  opened_by          uuid not null references auth.users(id),
  opened_at          timestamptz not null default now(),
  opening_cash_cents int not null default 0 check (opening_cash_cents >= 0),
  closed_at          timestamptz,
  closed_by          uuid references auth.users(id),
  counted_cash_cents int,
  expected_cash_cents int,
  note               text
);
create index pos_shifts_area_idx on public.pos_shifts(area_id, opened_at desc);
create index pos_shifts_open_idx on public.pos_shifts(opened_by) where closed_at is null;

alter table public.orders
  add column if not exists sold_by uuid references auth.users(id),
  add column if not exists shift_id uuid references public.pos_shifts(id),
  add column if not exists cash_given_cents int,
  add column if not exists refunded_at timestamptz,
  add column if not exists refunded_by uuid references auth.users(id);
create index if not exists orders_shift_idx on public.orders(shift_id) where shift_id is not null;

alter table public.pos_shifts enable row level security;
create policy pos_shifts_staff on public.pos_shifts for select using (public.staff_area_ok(area_id));

-- Verkaufszeitraum: Die Abendkasse darf auch nach Ende des Online-Vorverkaufs verkaufen, bis die Veranstaltung vorbei ist.
create or replace function public.assert_on_sale(e public.events) returns void
language plpgsql stable as $$
begin
  if e.id is null or e.status <> 'published' then raise exception 'EVENT_NOT_ON_SALE'; end if;
  if coalesce(current_setting('btt.box_office', true), '') = 'on' then
    if coalesce(e.ends_at, e.starts_at + interval '8 hours') < now() then raise exception 'SALES_ENDED'; end if;
    return;
  end if;
  if e.sales_start_at is not null and e.sales_start_at > now() then raise exception 'SALES_NOT_STARTED'; end if;
  if coalesce(e.sales_end_at, e.ends_at, e.starts_at + interval '6 hours') < now() then raise exception 'SALES_ENDED'; end if;
end $$;

-- ---------------------------------------------------------------------------
-- Verkauf an der Abendkasse (atomar): Bestellung anlegen, der Schicht zuordnen, bei Barzahlung sofort Tickets ausstellen.
-- p: {"shift_id","user_id","method":"bar"|"karte"|"online","cash_given_cents", "items":[...wie create_order],
--     "discount_code", "customer": {"email","first_name","last_name"} | null, "holder_name"}
-- Ohne E-Mail läuft der Verkauf auf den Sammelkunden "Gast Abendkasse".
-- ---------------------------------------------------------------------------
create or replace function public.pos_sale(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_shift  public.pos_shifts;
  v_res    jsonb;
  v_order  public.orders;
  v_method text := p->>'method';
  v_cust   jsonb := p->'customer';
  v_holder text := nullif(trim(p->>'holder_name'), '');
begin
  select * into v_shift from pos_shifts where id = (p->>'shift_id')::uuid for update;
  if v_shift.id is null or v_shift.closed_at is not null then raise exception 'SHIFT_CLOSED'; end if;
  if v_method not in ('bar', 'karte', 'online') then raise exception 'INVALID_METHOD'; end if;
  if v_cust is null or nullif(trim(v_cust->>'email'), '') is null then
    v_cust := jsonb_build_object('email', 'abendkasse@kasse.invalid', 'first_name', 'Gast', 'last_name', 'Abendkasse');
  end if;

  perform set_config('btt.box_office', 'on', true);
  v_res := public.create_order(jsonb_build_object(
    'customer', v_cust, 'items', p->'items', 'discount_code', p->>'discount_code', 'channel', 'Abendkasse'));
  perform set_config('btt.box_office', '', true);

  select * into v_order from orders where id = (v_res->>'order_id')::uuid;
  if v_order.area_id <> v_shift.area_id then raise exception 'WRONG_AREA'; end if;

  update orders set shift_id = v_shift.id, sold_by = (p->>'user_id')::uuid, payment_provider = 'kasse',
         cash_given_cents = case when v_method = 'bar' then (p->>'cash_given_cents')::int end,
         expires_at = now() + interval '30 minutes'
   where id = v_order.id;

  if v_order.status <> 'paid' and v_method = 'bar' then
    perform public.finalize_order(v_order.id, 'kasse', 'bar', null);
  end if;
  if v_holder is not null then update tickets set holder_name = left(v_holder, 80) where order_id = v_order.id; end if;

  select * into v_order from orders where id = v_order.id;
  return jsonb_build_object('order_id', v_order.id, 'order_no', v_order.order_no, 'access_token', v_order.access_token,
                            'total_cents', v_order.total_cents, 'status', v_order.status);
end $$;

-- Kassenstand einer Schicht: Wechselgeld + Barverkäufe (stornierte Barverkäufe sind zurückgezahlt und zählen nicht)
create or replace function public.pos_shift_summary(p_shift uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'opening_cash_cents', s.opening_cash_cents,
    'bar_cents',    coalesce(sum(o.total_cents) filter (where o.status = 'paid' and o.payment_method = 'bar'), 0),
    'karte_cents',  coalesce(sum(o.total_cents) filter (where o.status = 'paid' and o.payment_method = 'karte'), 0),
    'online_cents', coalesce(sum(o.total_cents) filter (where o.status = 'paid' and o.payment_method not in ('bar', 'karte')), 0),
    'total_cents',  coalesce(sum(o.total_cents) filter (where o.status = 'paid'), 0),
    'sales',        count(o.id) filter (where o.status = 'paid'),
    'refunds',      count(o.id) filter (where o.status = 'refunded'),
    'refund_cents', coalesce(sum(o.total_cents) filter (where o.status = 'refunded'), 0),
    'tickets',      (select count(*) from tickets t join orders o2 on o2.id = t.order_id where o2.shift_id = s.id and o2.status = 'paid'),
    'expected_cash_cents', s.opening_cash_cents + coalesce(sum(o.total_cents) filter (where o.status = 'paid' and o.payment_method = 'bar'), 0))
  from pos_shifts s left join orders o on o.shift_id = s.id
  where s.id = p_shift group by s.id
$$;

revoke execute on function public.pos_sale(jsonb) from public, anon, authenticated;
revoke execute on function public.pos_shift_summary(uuid) from public, anon, authenticated;
grant execute on function public.pos_sale(jsonb) to service_role;
grant execute on function public.pos_shift_summary(uuid) to service_role;
