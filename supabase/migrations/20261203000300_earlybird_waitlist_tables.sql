-- Early-Bird-Preise, Warteliste bei ausverkauften Veranstaltungen und Tischreservierung mit Mindestverzehr.
-- create_order und finalize_order bleiben unverändert: Early Bird wird über eine eigene Ticketkategorie mit Zeitfenster
-- und Kontingent abgebildet und per Trigger auf order_items geprüft, Tischreservierungen laufen über create_table_order.

-- ===========================================================================
-- 1. Early Bird und Verkaufszeitraum je Ticketkategorie
-- ===========================================================================
-- sale_starts_at / sale_ends_at: Kategorie ist nur in diesem Zeitraum buchbar (leer = immer, solange das Event im Verkauf ist).
-- early_bird_for: Diese Kategorie ist der Early-Bird-Preis der angegebenen regulären Kategorie.
--   Zeitbasiert: sale_ends_at. Mengenbasiert: capacity (die ersten n Tickets).
--   Early-Bird-Tickets zählen ins Kontingent der regulären Kategorie (der Saal wird nicht größer).
alter table public.ticket_categories
  add column if not exists sale_starts_at timestamptz,
  add column if not exists sale_ends_at   timestamptz,
  add column if not exists early_bird_for uuid references public.ticket_categories(id) on delete cascade;
create index if not exists ticket_categories_eb_idx on public.ticket_categories(early_bird_for);

-- Verkauft/reserviert inklusive der Early-Bird-Tickets, die zu dieser Kategorie gehören
create or replace function public.category_taken(p_category_id uuid) returns int
language sql stable as $$
  select coalesce(sum(case when oi.kind = 'ticket' then oi.quantity
                           when oi.kind = 'package' then oi.quantity * p.ticket_count end), 0)::int
  from public.order_items oi
  join public.orders o on o.id = oi.order_id
  left join public.packages p on p.id = oi.package_id
  where oi.kind in ('ticket', 'package')
    and coalesce(oi.category_id, p.category_id) in (
      select c.id from public.ticket_categories c where c.id = p_category_id or c.early_bird_for = p_category_id)
    and (o.status = 'paid' or (o.status = 'pending' and o.expires_at > now()))
$$;

-- Angebot je Kategorie für Shop, Kasse und Verwaltung:
-- state = on_sale | soon (Zeitfenster noch nicht offen) | ended (Zeitfenster vorbei) | sold_out | inactive
create or replace function public.category_offer(p_event_id uuid)
returns table(category_id uuid, available int, state text, early_bird_for uuid, sale_starts_at timestamptz, sale_ends_at timestamptz)
language sql stable security definer set search_path = public as $$
  with base as (
    select c.*, greatest(c.capacity - public.category_taken(c.id), 0) as own_free,
           (select greatest(r.capacity - public.category_taken(r.id), 0) from ticket_categories r where r.id = c.early_bird_for) as parent_free
      from ticket_categories c join events e on e.id = c.event_id
     where c.event_id = p_event_id and e.status = 'published'
  ), calc as (
    select b.*, least(b.own_free, coalesce(b.parent_free, b.own_free)) as free from base b
  )
  select id,
         case when not active or (sale_starts_at is not null and sale_starts_at > now())
                   or (sale_ends_at is not null and sale_ends_at <= now()) then 0 else free end,
         case when not active then 'inactive'
              when sale_starts_at is not null and sale_starts_at > now() then 'soon'
              when sale_ends_at is not null and sale_ends_at <= now() then 'ended'
              when free <= 0 then 'sold_out'
              else 'on_sale' end,
         early_bird_for, sale_starts_at, sale_ends_at
    from calc
$$;

-- Bisherige Schnittstelle (Shop, Kasse, Verwaltung): berücksichtigt jetzt Zeitfenster und Early-Bird-Kontingent
create or replace function public.category_availability(p_event_id uuid)
returns table(category_id uuid, available int)
language sql stable security definer set search_path = public as $$
  select o.category_id, o.available from public.category_offer(p_event_id) o
$$;

-- Prüfung beim Bestellen (Shop und Abendkasse laufen beide über create_order -> order_items)
create or replace function public.order_items_check_category() returns trigger
language plpgsql security definer set search_path = public as $$
declare c ticket_categories; r ticket_categories; v_n int;
begin
  if new.kind not in ('ticket', 'package') or new.category_id is null then return new; end if;
  select * into c from ticket_categories where id = new.category_id;
  if c.sale_starts_at is not null and c.sale_starts_at > now() then raise exception 'CATEGORY_NOT_STARTED:%', c.name; end if;
  if c.sale_ends_at is not null and c.sale_ends_at <= now() then raise exception 'CATEGORY_ENDED:%', c.name; end if;
  if c.early_bird_for is not null then
    -- reguläre Kategorie sperren: parallele Käufe werden nacheinander gegen das gemeinsame Kontingent geprüft
    select * into r from ticket_categories where id = c.early_bird_for for update;
    v_n := case when new.kind = 'package' then new.quantity * coalesce((select ticket_count from packages where id = new.package_id), 1)
                else new.quantity end;
    if public.category_taken(r.id) + v_n > r.capacity then raise exception 'SOLD_OUT:%', c.name; end if;
  end if;
  return new;
end $$;
drop trigger if exists order_items_check_category on public.order_items;
create trigger order_items_check_category before insert on public.order_items
  for each row execute function public.order_items_check_category();

-- ===========================================================================
-- 2. Warteliste
-- ===========================================================================
-- waiting = wartet, notified = per E-Mail informiert (hat 12 Std. Vorrang), bought = hat gekauft, cancelled = abgemeldet/entfernt
create table if not exists public.waitlist (
  id              uuid primary key default gen_random_uuid(),
  event_id        uuid not null references public.events(id) on delete cascade,
  area_id         uuid not null references public.areas(id),
  category_id     uuid references public.ticket_categories(id) on delete set null,  -- null = egal welche Kategorie
  email           text not null,
  name            text,
  phone           text,
  quantity        int not null default 1 check (quantity between 1 and 10),
  status          text not null default 'waiting' check (status in ('waiting', 'notified', 'bought', 'cancelled')),
  token           text not null unique default encode(gen_random_bytes(16), 'hex'),
  notified_at     timestamptz,
  notify_count    int not null default 0,
  created_at      timestamptz not null default now()
);
create index if not exists waitlist_event_idx on public.waitlist(event_id, status, created_at);
create unique index if not exists waitlist_once_idx on public.waitlist(event_id, lower(email)) where status in ('waiting', 'notified');
alter table public.waitlist enable row level security;
create policy waitlist_staff on public.waitlist for select using (public.staff_area_ok(area_id));

-- Eintragen. Gibt Position und Token zurück. Doppelte Einträge derselben E-Mail werden aktualisiert.
create or replace function public.waitlist_join(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_ev events; v_email text := lower(trim(p->>'email')); v_cat uuid := nullif(p->>'category_id', '')::uuid;
        v_row waitlist; v_qty int := least(greatest(coalesce((p->>'quantity')::int, 1), 1), 10);
begin
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'INVALID_EMAIL'; end if;
  select * into v_ev from events where id = (p->>'event_id')::uuid;
  if v_ev.id is null or v_ev.status <> 'published' or v_ev.starts_at < now() - interval '2 hours' then raise exception 'EVENT_NOT_ON_SALE'; end if;
  if v_cat is not null and not exists (select 1 from ticket_categories where id = v_cat and event_id = v_ev.id) then v_cat := null; end if;
  update waitlist set quantity = v_qty, category_id = v_cat, name = coalesce(nullif(trim(p->>'name'), ''), name),
                      phone = coalesce(nullif(trim(p->>'phone'), ''), phone)
   where event_id = v_ev.id and lower(email) = v_email and status in ('waiting', 'notified')
   returning * into v_row;
  if v_row.id is null then
    insert into waitlist (event_id, area_id, category_id, email, name, phone, quantity)
    values (v_ev.id, v_ev.area_id, v_cat, v_email, left(nullif(trim(p->>'name'), ''), 80), left(nullif(trim(p->>'phone'), ''), 40), v_qty)
    returning * into v_row;
  end if;
  return jsonb_build_object('id', v_row.id, 'token', v_row.token, 'status', v_row.status,
    'position', (select count(*) from waitlist w where w.event_id = v_ev.id and w.status = 'waiting' and w.created_at <= v_row.created_at));
end $$;

-- Freie Plätze an die Warteliste vergeben: Wer vorne steht und hineinpasst, wird informiert.
-- Informierte haben 12 Std. Vorrang (ihre Menge wird von den freien Plätzen abgezogen), danach ist der Platz wieder frei für alle.
-- Gibt die neu zu benachrichtigenden Einträge zurück; die App verschickt die E-Mails.
create or replace function public.waitlist_process(p_event_id uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_ev record; v_w waitlist; v_free int; v_cat_free jsonb; v_hold int; v_out jsonb := '[]'::jsonb; v_cf int;
begin
  for v_ev in
    select e.id, e.title, e.slug, e.starts_at from events e
     where e.status = 'published' and (p_event_id is null or e.id = p_event_id)
       and coalesce(e.sales_end_at, e.ends_at, e.starts_at + interval '6 hours') > now()
       and exists (select 1 from waitlist w where w.event_id = e.id and w.status = 'waiting')
     for update of e
  loop
    select coalesce(jsonb_object_agg(o.category_id, o.available), '{}'::jsonb) into v_cat_free
      from category_offer(v_ev.id) o;
    -- frei im ganzen Event: reguläre Kategorien (Early Bird zählt dort schon mit)
    select coalesce(sum(o.available), 0) into v_free from category_offer(v_ev.id) o where o.early_bird_for is null;
    select coalesce(sum(quantity), 0) into v_hold from waitlist
     where event_id = v_ev.id and status = 'notified' and notified_at > now() - interval '12 hours';
    v_free := v_free - v_hold;
    for v_w in select * from waitlist where event_id = v_ev.id and status = 'waiting' order by created_at for update loop
      exit when v_free <= 0;
      v_cf := case when v_w.category_id is null then v_free else least(v_free, coalesce((v_cat_free->>v_w.category_id::text)::int, 0)) end;
      if v_w.quantity <= v_cf then
        update waitlist set status = 'notified', notified_at = now(), notify_count = notify_count + 1 where id = v_w.id;
        v_free := v_free - v_w.quantity;
        if v_w.category_id is not null then
          v_cat_free := jsonb_set(v_cat_free, array[v_w.category_id::text], to_jsonb((v_cat_free->>v_w.category_id::text)::int - v_w.quantity));
        end if;
        v_out := v_out || jsonb_build_object('id', v_w.id, 'email', v_w.email, 'name', v_w.name, 'quantity', v_w.quantity, 'token', v_w.token,
                   'event_title', v_ev.title, 'event_slug', v_ev.slug, 'starts_at', v_ev.starts_at,
                   'category', (select name from ticket_categories where id = v_w.category_id));
      end if;
    end loop;
  end loop;
  return v_out;
end $$;

-- ===========================================================================
-- 3. Tischreservierung mit Mindestverzehr
-- ===========================================================================
-- Tische sind die VIP-Tische des Hauses (vip_tables). Standardwerte je Tisch, je Veranstaltung überschreibbar.
alter table public.vip_tables
  add column if not exists min_spend_cents int not null default 0 check (min_spend_cents >= 0),
  add column if not exists deposit_cents   int not null default 0 check (deposit_cents >= 0),
  add column if not exists bookable        boolean not null default true,
  add column if not exists description     text;

alter table public.events
  add column if not exists table_booking boolean not null default false;

create table if not exists public.event_table_offers (
  event_id        uuid not null references public.events(id) on delete cascade,
  table_id        uuid not null references public.vip_tables(id) on delete cascade,
  min_spend_cents int not null default 0 check (min_spend_cents >= 0),
  deposit_cents   int not null default 0 check (deposit_cents >= 0),
  active          boolean not null default true,
  primary key (event_id, table_id)
);
alter table public.event_table_offers enable row level security;
create policy table_offers_staff on public.event_table_offers for select using (
  exists (select 1 from events e where e.id = event_id and public.staff_area_ok(e.area_id)));

alter type public.item_kind add value if not exists 'table';

-- pending = Anzahlung offen, confirmed = bestätigt, arrived = Gäste sind da, cancelled = storniert/abgelaufen
create table if not exists public.table_reservations (
  id              uuid primary key default gen_random_uuid(),
  event_id        uuid not null references public.events(id) on delete cascade,
  area_id         uuid not null references public.areas(id),
  table_id        uuid not null references public.vip_tables(id),
  order_id        uuid references public.orders(id),        -- null = von Hand eingetragen (Telefon, E-Mail)
  customer_id     uuid references public.customers(id),
  name            text not null,
  email           text,
  phone           text,
  guests          int not null check (guests between 1 and 100),
  note            text,
  min_spend_cents int not null default 0,
  deposit_cents   int not null default 0,                    -- wird auf den Verzehr angerechnet
  status          text not null default 'pending' check (status in ('pending', 'confirmed', 'arrived', 'cancelled')),
  source          text not null default 'shop' check (source in ('shop', 'manual')),
  internal_note   text,
  created_at      timestamptz not null default now(),
  confirmed_at    timestamptz,
  arrived_at      timestamptz,
  cancelled_at    timestamptz
);
create index if not exists table_res_event_idx on public.table_reservations(event_id, status);
create index if not exists table_res_order_idx on public.table_reservations(order_id);
alter table public.table_reservations enable row level security;
create policy table_res_staff on public.table_reservations for select using (public.staff_area_ok(area_id));

-- Belegt = bestätigt/da, oder Anzahlung läuft noch (Bestellung offen und nicht abgelaufen)
create or replace function public.table_taken(p_event_id uuid, p_table_id uuid) returns boolean
language sql stable as $$
  select exists (
    select 1 from table_reservations r left join orders o on o.id = r.order_id
     where r.event_id = p_event_id and r.table_id = p_table_id
       and (r.status in ('confirmed', 'arrived') or (r.status = 'pending' and o.status = 'pending' and o.expires_at > now())))
$$;

-- Tische einer Veranstaltung für den Shop
create or replace function public.event_tables(p_event_id uuid)
returns table(table_id uuid, label text, seats int, description text, zone_id uuid, zone_name text, zone_sort int, sort int,
              min_spend_cents int, deposit_cents int, available boolean)
language sql stable security definer set search_path = public as $$
  select t.id, t.label, t.seats, t.description, z.id, z.name, z.sort, t.sort,
         coalesce(x.min_spend_cents, t.min_spend_cents), coalesce(x.deposit_cents, t.deposit_cents),
         not public.table_taken(e.id, t.id)
    from events e
    join vip_tables t on t.area_id = e.area_id and t.active
    join vip_zones z on z.id = t.zone_id and z.active
    left join event_table_offers x on x.event_id = e.id and x.table_id = t.id
   where e.id = p_event_id and e.table_booking and e.status = 'published'
     and coalesce(x.active, t.bookable)
   order by z.sort, t.sort, t.label
$$;

-- Reservierung anlegen. p: {event_id, table_id, guests, note, customer{email, first_name, last_name, phone, marketing_optin},
--                           user_id, utm{...}, referrer, channel}
create or replace function public.create_table_order(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_ev events; v_t vip_tables; v_offer record; v_customer customers; v_order orders; v_res table_reservations;
        v_email text := lower(trim(p->'customer'->>'email')); v_guests int := coalesce((p->>'guests')::int, 0);
        v_name text; v_zone text;
begin
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'INVALID_EMAIL'; end if;
  select * into v_ev from events where id = (p->>'event_id')::uuid;
  if v_ev.id is null or v_ev.status <> 'published' or not v_ev.table_booking then raise exception 'TABLES_NOT_BOOKABLE'; end if;
  if v_ev.starts_at < now() - interval '1 hour' then raise exception 'SALES_ENDED'; end if;
  -- Tisch sperren: zwei gleichzeitige Buchungen desselben Tisches laufen nacheinander
  select * into v_t from vip_tables where id = (p->>'table_id')::uuid and area_id = v_ev.area_id for update;
  if v_t.id is null then raise exception 'TABLE_NOT_FOUND'; end if;
  select * into v_offer from event_tables(v_ev.id) where table_id = v_t.id;
  if v_offer.table_id is null then raise exception 'TABLE_NOT_FOUND'; end if;
  if not v_offer.available then raise exception 'TABLE_TAKEN'; end if;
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
          'Tischreservierung ' || v_t.label || ' (' || v_zone || ') · ' || v_ev.title ||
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

-- Reservierung und Warteliste folgen dem Status der Bestellung
create or replace function public.orders_status_sync() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = old.status then return new; end if;
  if new.status = 'paid' then
    update table_reservations set status = 'confirmed', confirmed_at = now() where order_id = new.id and status = 'pending';
    update waitlist w set status = 'bought'
      from customers c
     where c.id = new.customer_id and lower(w.email) = lower(c.email) and w.status in ('waiting', 'notified')
       and w.event_id in (select oi.event_id from order_items oi where oi.order_id = new.id and oi.kind in ('ticket', 'package'));
  elsif new.status in ('cancelled', 'expired', 'refunded') then
    update table_reservations set status = 'cancelled', cancelled_at = now() where order_id = new.id and status in ('pending', 'confirmed');
  end if;
  return new;
end $$;
drop trigger if exists orders_status_sync on public.orders;
create trigger orders_status_sync after update of status on public.orders
  for each row execute function public.orders_status_sync();

revoke execute on function public.create_table_order(jsonb) from public, anon, authenticated;
revoke execute on function public.waitlist_process(uuid) from public, anon, authenticated;
revoke execute on function public.waitlist_join(jsonb) from public, anon, authenticated;
grant execute on function public.create_table_order(jsonb) to service_role;
grant execute on function public.waitlist_process(uuid) to service_role;
grant execute on function public.waitlist_join(jsonb) to service_role;
