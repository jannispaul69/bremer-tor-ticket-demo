-- VIP-Service mit Tisch-QR-Codes
-- Ecken und Tische gehören fest zu einem Haus (Bereich): Der QR-Aufkleber bleibt auf dem Tisch und gilt für jede Veranstaltung.
-- Je Veranstaltung wird festgelegt, ob der VIP-Service läuft und was bestellt werden kann (Karte, optional nur für bestimmte Ecken).
-- Gäste scannen den Code, bestellen oder rufen den Betreuer. Betreuung und Tresen sehen die Aufträge live in der VIP-App (/vip).

-- off = kein VIP-Service, auto = rund um die Veranstaltung (ab 2 Std. vor Einlass bis 3 Std. nach Ende), open = jetzt offen
alter table public.events
  add column if not exists vip_mode text not null default 'off' check (vip_mode in ('off', 'auto', 'open'));

create table public.vip_zones (
  id              uuid primary key default gen_random_uuid(),
  area_id         uuid not null references public.areas(id),
  name            text not null,                 -- z. B. "VIP-Lounge Empore"
  note            text,                          -- Hinweis für das Personal, z. B. "Treppe links neben der Bühne"
  sort            int not null default 0,
  active          boolean not null default true,
  created_at      timestamptz not null default now()
);
create index vip_zones_area_idx on public.vip_zones(area_id, sort);

create table public.vip_tables (
  id              uuid primary key default gen_random_uuid(),
  zone_id         uuid not null references public.vip_zones(id) on delete cascade,
  area_id         uuid not null references public.areas(id),
  label           text not null,                 -- z. B. "Tisch 4"
  seats           int,
  token           text not null unique default encode(gen_random_bytes(10), 'hex'),  -- steht im QR-Code
  active          boolean not null default true,
  sort            int not null default 0,
  created_at      timestamptz not null default now()
);
create index vip_tables_zone_idx on public.vip_tables(zone_id, sort);

create table public.vip_menu_items (
  id              uuid primary key default gen_random_uuid(),
  event_id        uuid not null references public.events(id) on delete cascade,
  area_id         uuid not null references public.areas(id),
  category        text,                          -- z. B. "Champagner", "Longdrinks", "Alkoholfrei"
  name            text not null,
  description     text,
  price_cents     int not null default 0 check (price_cents >= 0),
  zone_ids        uuid[] not null default '{}',  -- leer = in allen Ecken bestellbar
  active          boolean not null default true,
  sort            int not null default 0,
  created_at      timestamptz not null default now()
);
create index vip_menu_event_idx on public.vip_menu_items(event_id, sort);

-- Aufträge vom Tisch: Bestellung, Betreuer rufen oder Rechnung
create table public.vip_requests (
  id              uuid primary key default gen_random_uuid(),
  event_id        uuid not null references public.events(id) on delete cascade,
  area_id         uuid not null references public.areas(id),
  zone_id         uuid not null references public.vip_zones(id),
  table_id        uuid not null references public.vip_tables(id),
  kind            text not null check (kind in ('order', 'call', 'bill')),
  items           jsonb not null default '[]',   -- [{id, name, qty, price_cents}] Preise zum Zeitpunkt der Bestellung
  total_cents     int not null default 0,
  note            text,
  guest_key       text,                          -- anonymer Schlüssel aus dem Cookie des Gastes (zeigt ihm den Status)
  status          text not null default 'new' check (status in ('new', 'accepted', 'done', 'cancelled')),
  created_at      timestamptz not null default now(),
  accepted_at     timestamptz,
  accepted_by     uuid,
  accepted_name   text,
  done_at         timestamptz
);
create index vip_requests_event_idx on public.vip_requests(event_id, status, created_at);
create index vip_requests_table_idx on public.vip_requests(table_id, created_at);

alter table public.vip_zones      enable row level security;
alter table public.vip_tables     enable row level security;
alter table public.vip_menu_items enable row level security;
alter table public.vip_requests   enable row level security;
-- Gäste lesen und schreiben nur über die App (Server mit Prüfung von Tisch-Code und Veranstaltung), Personal sieht seine Bereiche.
create policy vip_zones_staff  on public.vip_zones      for select using (public.staff_area_ok(area_id));
create policy vip_tables_staff on public.vip_tables     for select using (public.staff_area_ok(area_id));
create policy vip_menu_staff   on public.vip_menu_items for select using (public.staff_area_ok(area_id));
create policy vip_req_staff    on public.vip_requests   for select using (public.staff_area_ok(area_id));
