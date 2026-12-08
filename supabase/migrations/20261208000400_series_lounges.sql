-- Paket C (08.12.2026): Veranstaltungsreihen (Wiederholungen) und VIP-Lounges.

-- ---------------------------------------------------------------- Reihen
-- Eine Reihe fasst wiederkehrende Termine zusammen (z. B. jeden Sonntag Frühschoppen).
-- Jeder Termin bleibt ein eigenes Event (eigene Tickets, Kontingente, Auswertung) und kann einzeln geändert werden.
create table if not exists public.event_series (
  id          uuid primary key default gen_random_uuid(),
  area_id     uuid not null references public.areas(id),
  label       text not null,             -- z. B. "jeden Sonntag"
  rule        jsonb not null default '{}',
  created_at  timestamptz not null default now()
);
alter table public.event_series enable row level security;
alter table public.events add column if not exists series_id uuid references public.event_series(id) on delete set null;
create index if not exists events_series_idx on public.events(series_id, starts_at);

-- ---------------------------------------------------------------- Lounges
-- Eine VIP-Lounge ist ein besonderer VIP-Tisch (kind = 'lounge') mit Bildern, Beschreibung, Bedingungen und Preisen.
-- So funktionieren Tisch-QR, VIP-Service und Reservierungen wie gewohnt. Lounges erscheinen nur bei Events, denen sie zugeordnet sind.
alter table public.vip_tables
  add column if not exists kind          text not null default 'table' check (kind in ('table', 'lounge')),
  add column if not exists images        text[] not null default '{}',
  add column if not exists conditions    text,
  add column if not exists rent_cents    int not null default 0 check (rent_cents >= 0),
  add column if not exists booking_mode  text not null default 'online' check (booking_mode in ('online', 'request'));
alter table public.event_table_offers
  add column if not exists rent_cents    int check (rent_cents is null or rent_cents >= 0),
  add column if not exists booking_mode  text check (booking_mode is null or booking_mode in ('online', 'request'));

drop function if exists public.event_tables(uuid);
create or replace function public.event_tables(p_event_id uuid)
returns table(table_id uuid, label text, seats int, description text, zone_id uuid, zone_name text, zone_sort int, sort int,
              min_spend_cents int, deposit_cents int, available boolean,
              kind text, images text[], conditions text, rent_cents int, booking_mode text)
language sql stable security definer set search_path = public as $$
  select t.id, t.label, t.seats, t.description, z.id, z.name, z.sort, t.sort,
         coalesce(x.min_spend_cents, t.min_spend_cents), coalesce(x.deposit_cents, t.deposit_cents),
         not public.table_taken(e.id, t.id),
         t.kind, t.images, t.conditions, coalesce(x.rent_cents, t.rent_cents), coalesce(x.booking_mode, t.booking_mode)
    from events e
    join vip_tables t on t.area_id = e.area_id and t.active
    join vip_zones z on z.id = t.zone_id and z.active
    left join event_table_offers x on x.event_id = e.id and x.table_id = t.id
   where e.id = p_event_id and e.status = 'published'
     and ((t.kind = 'table' and e.table_booking and coalesce(x.active, t.bookable))
       or (t.kind = 'lounge' and coalesce(x.active, false)))
   order by z.sort, t.sort, t.label
$$;

-- Reservierung: Lounges auch ohne Tischreservierung am Event; Lounges „nur auf Anfrage“ nicht online.
create or replace function public.create_table_order(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_ev events; v_t vip_tables; v_offer record; v_customer customers; v_order orders; v_res table_reservations;
        v_email text := lower(trim(p->'customer'->>'email')); v_guests int := coalesce((p->>'guests')::int, 0);
        v_name text; v_zone text;
begin
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'INVALID_EMAIL'; end if;
  select * into v_ev from events where id = (p->>'event_id')::uuid;
  if v_ev.id is null or v_ev.status <> 'published' then raise exception 'TABLES_NOT_BOOKABLE'; end if;
  if v_ev.starts_at < now() - interval '1 hour' then raise exception 'SALES_ENDED'; end if;
  -- Tisch sperren: zwei gleichzeitige Buchungen desselben Tisches laufen nacheinander
  select * into v_t from vip_tables where id = (p->>'table_id')::uuid and area_id = v_ev.area_id for update;
  if v_t.id is null then raise exception 'TABLE_NOT_FOUND'; end if;
  select * into v_offer from event_tables(v_ev.id) where table_id = v_t.id;
  if v_offer.table_id is null then raise exception 'TABLE_NOT_FOUND'; end if;
  if not v_offer.available then raise exception 'TABLE_TAKEN'; end if;
  if v_offer.booking_mode = 'request' then raise exception 'REQUEST_ONLY'; end if;
  if v_guests < 1 or v_guests > coalesce(v_t.seats, 30) then raise exception 'INVALID_GUESTS'; end if;

  insert into customers as c (email, first_name, last_name, phone, marketing_optin, optin_at, user_id, first_source)
  values (v_email, p->'customer'->>'first_name', p->'customer'->>'last_name', p->'customer'->>'phone',
          coalesce((p->'customer'->>'marketing_optin')::boolean, false),
          case when coalesce((p->'customer'->>'marketing_optin')::boolean, false) then now() end,
          nullif(p->>'user_id', '')::uuid, coalesce(p->'utm'->>'source', p->>'channel'))
  on conflict (lower(email)) do update set
    first_name = coalesce(excluded.first_name, c.first_name), last_name = coalesce(excluded.last_name, c.last_name),
    phone = coalesce(excluded.phone, c.phone), user_id = coalesce(c.user_id, excluded.user_id),
    marketing_optin = c.marketing_optin or excluded.marketing_optin,
    optin_at = case when not c.marketing_optin and excluded.marketing_optin then now() else c.optin_at end
  returning * into v_customer;

  v_name := nullif(trim(coalesce(v_customer.first_name, '') || ' ' || coalesce(v_customer.last_name, '')), '');
  select name into v_zone from vip_zones where id = v_t.zone_id;

  insert into orders (area_id, customer_id, utm_source, utm_medium, utm_campaign, utm_content, referrer, channel, consent_marketing,
                      subtotal_cents, total_cents)
  values (v_ev.area_id, v_customer.id, p->'utm'->>'source', p->'utm'->>'medium', p->'utm'->>'campaign', p->'utm'->>'content',
          left(p->>'referrer', 500), p->>'channel', coalesce((p->'customer'->>'marketing_optin')::boolean, false),
          v_offer.deposit_cents, v_offer.deposit_cents)
  returning * into v_order;

  insert into order_items (order_id, area_id, kind, event_id, name, quantity, unit_price_cents, total_cents)
  values (v_order.id, v_ev.area_id, 'table', v_ev.id,
          case when v_t.kind = 'lounge' then 'VIP-Lounge ' || v_t.label else 'Tischreservierung ' || v_t.label || ' (' || v_zone || ')' end || ' · ' || v_ev.title ||
            case when v_offer.deposit_cents > 0 then ' · Anzahlung' else '' end,
          1, v_offer.deposit_cents, v_offer.deposit_cents);

  insert into table_reservations (event_id, area_id, table_id, order_id, customer_id, name, email, phone, guests, note, min_spend_cents, deposit_cents)
  values (v_ev.id, v_ev.area_id, v_t.id, v_order.id, v_customer.id, coalesce(v_name, v_email), v_email, v_customer.phone, v_guests,
          left(nullif(trim(p->>'note'), ''), 500), v_offer.min_spend_cents, v_offer.deposit_cents)
  returning * into v_res;

  if v_order.total_cents = 0 then
    perform finalize_order(v_order.id, 'none', 'ohne Anzahlung', null);
    select * into v_order from orders where id = v_order.id;
  end if;

  return jsonb_build_object('order_id', v_order.id, 'order_no', v_order.order_no, 'access_token', v_order.access_token,
                            'total_cents', v_order.total_cents, 'status', v_order.status, 'reservation_id', v_res.id);
end $$;

revoke execute on function public.create_table_order(jsonb) from public, anon, authenticated;
grant execute on function public.create_table_order(jsonb) to service_role;
