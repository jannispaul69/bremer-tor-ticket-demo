-- Bremer Tor Tickets: Grundschema
-- Ein gemeinsamer Shop, jede Veranstaltung und jeder Verkauf gehört genau zu einem Bereich (areas).
-- Alle Geldbeträge in Cent (integer), alle Zeitpunkte als timestamptz.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Bereiche (Hudson Eventloft, Seebühne Bremen, Bremer Tor Event, Bremer Tor, Brinkumer 3Days)
-- ---------------------------------------------------------------------------
create table public.areas (
  id              uuid primary key default gen_random_uuid(),
  slug            text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name            text not null,
  legal_entity    text,                      -- Firma dahinter (für Rechnungen/Auszahlung), z. B. "Bremer Tor Gefken GmbH"
  tagline         text,
  city            text,
  accent          text not null default '#C9CCD1',
  logo_url        text,
  contact_email   text,
  ticket_prefix   text not null unique check (ticket_prefix ~ '^[A-Z0-9]{2,4}$'),
  -- Tracking je Bereich: {"meta_pixel_id":..., "tiktok_pixel_id":..., "ga4_id":..., "gads_id":..., "gads_label":..., "gtm_id":...}
  tracking        jsonb not null default '{}'::jsonb,
  active          boolean not null default true,
  sort            int not null default 0,
  created_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Veranstaltungen
-- ---------------------------------------------------------------------------
create type public.event_status as enum ('draft', 'published', 'cancelled');

create table public.events (
  id              uuid primary key default gen_random_uuid(),
  area_id         uuid not null references public.areas(id),
  slug            text not null unique check (slug ~ '^[a-z0-9-]+$'),
  title           text not null,
  subtitle        text,
  description     text,
  category        text,                      -- Party, Konzert, Essen & Genuss, Ausflug ...
  image_url       text,
  venue           text,
  city            text,
  starts_at       timestamptz not null,
  doors_at        timestamptz,
  ends_at         timestamptz,
  sales_start_at  timestamptz,
  sales_end_at    timestamptz,
  status          public.event_status not null default 'draft',
  min_age         int,
  max_per_order   int not null default 10 check (max_per_order between 1 and 100),
  ticket_seq      int not null default 0,    -- fortlaufende Ticketnummer je Veranstaltung
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index events_area_idx on public.events(area_id, starts_at);

create table public.ticket_categories (
  id              uuid primary key default gen_random_uuid(),
  event_id        uuid not null references public.events(id) on delete cascade,
  name            text not null,
  description     text,
  price_cents     int not null check (price_cents >= 0),
  capacity        int not null check (capacity >= 0),
  sort            int not null default 0,
  active          boolean not null default true
);
create index ticket_categories_event_idx on public.ticket_categories(event_id);

-- Zusatzleistungen (Upsells): Garderobe, Getränkemarken, Parkticket ...
-- event_id null = gilt für alle Veranstaltungen des Bereichs.
create table public.addons (
  id              uuid primary key default gen_random_uuid(),
  area_id         uuid not null references public.areas(id),
  event_id        uuid references public.events(id) on delete cascade,
  name            text not null,
  description     text,
  price_cents     int not null check (price_cents >= 0),
  capacity        int,                       -- null = unbegrenzt
  per_ticket      boolean not null default false, -- true: höchstens 1 je Ticket
  sort            int not null default 0,
  active          boolean not null default true
);
create index addons_area_idx on public.addons(area_id);

-- Pakete: n Tickets einer Kategorie + enthaltene Zusatzleistungen zum Festpreis
create table public.packages (
  id              uuid primary key default gen_random_uuid(),
  event_id        uuid not null references public.events(id) on delete cascade,
  category_id     uuid not null references public.ticket_categories(id),
  name            text not null,
  description     text,
  price_cents     int not null check (price_cents >= 0),
  ticket_count    int not null check (ticket_count between 1 and 50),
  included_addon_ids uuid[] not null default '{}',
  capacity        int,                       -- Anzahl Pakete, null = nur durch Kategorie begrenzt
  active          boolean not null default true,
  sort            int not null default 0
);

-- ---------------------------------------------------------------------------
-- Kunden
-- ---------------------------------------------------------------------------
create table public.customers (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid unique references auth.users(id) on delete set null,
  email           text not null,
  first_name      text,
  last_name       text,
  phone           text,
  zip             text,
  city            text,
  marketing_optin boolean not null default false,
  optin_at        timestamptz,
  first_source    text,
  created_at      timestamptz not null default now()
);
create unique index customers_email_idx on public.customers (lower(email));

-- ---------------------------------------------------------------------------
-- Rabattcodes und Wertgutscheine
-- ---------------------------------------------------------------------------
create table public.discount_codes (
  id              uuid primary key default gen_random_uuid(),
  area_id         uuid not null references public.areas(id),
  event_id        uuid references public.events(id) on delete cascade,
  code            text not null unique check (code = upper(code)),
  percent_off     int check (percent_off between 1 and 100),
  amount_off_cents int check (amount_off_cents > 0),
  max_uses        int,
  uses            int not null default 0,
  valid_until     timestamptz,
  active          boolean not null default true,
  check ((percent_off is null) <> (amount_off_cents is null))
);

create type public.voucher_status as enum ('pending', 'active', 'used', 'cancelled');

create table public.vouchers (
  id              uuid primary key default gen_random_uuid(),
  code            text not null unique,
  -- Gutscheine gelten nur im Bereich, in dem sie verkauft wurden (saubere Abrechnung je Firma).
  area_id         uuid not null references public.areas(id),
  initial_cents   int not null check (initial_cents > 0),
  balance_cents   int not null check (balance_cents >= 0),
  status          public.voucher_status not null default 'pending',
  recipient_name  text,
  message         text,
  order_id        uuid,                      -- Bestellung, mit der er gekauft wurde (FK unten)
  expires_at      timestamptz,               -- gesetzliche Frist: 3 Jahre zum Jahresende
  created_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Bestellungen
-- Eine Bestellung gehört immer zu genau einem Bereich. Der Warenkorb im Shop
-- teilt sich deshalb automatisch je Bereich auf (Annahme: getrennte Firmen = getrennte Zahlungsempfänger).
-- ---------------------------------------------------------------------------
create type public.order_status as enum ('pending', 'paid', 'cancelled', 'refunded', 'expired');

create sequence public.order_no_seq start 100001;

create table public.orders (
  id              uuid primary key default gen_random_uuid(),
  order_no        text not null unique default ('BTT-' || nextval('public.order_no_seq')),
  area_id         uuid not null references public.areas(id),
  customer_id     uuid not null references public.customers(id),
  status          public.order_status not null default 'pending',
  subtotal_cents  int not null default 0,
  discount_cents  int not null default 0,
  voucher_cents   int not null default 0,   -- mit Wertgutschein bezahlt
  total_cents     int not null default 0,   -- noch zu zahlen
  discount_code_id uuid references public.discount_codes(id),
  voucher_id      uuid references public.vouchers(id),
  payment_provider text,
  payment_method  text,
  payment_ref     text,
  access_token    text not null default encode(gen_random_bytes(24), 'hex'),
  -- Tracking / Herkunft
  utm_source      text,
  utm_medium      text,
  utm_campaign    text,
  utm_content     text,
  referrer        text,
  channel         text,
  consent_marketing boolean not null default false,
  expires_at      timestamptz not null default now() + interval '20 minutes',
  paid_at         timestamptz,
  created_at      timestamptz not null default now()
);
create index orders_area_idx on public.orders(area_id, created_at);
create index orders_customer_idx on public.orders(customer_id);
create index orders_status_idx on public.orders(status, expires_at);

alter table public.vouchers add constraint vouchers_order_fk foreign key (order_id) references public.orders(id);

create type public.item_kind as enum ('ticket', 'addon', 'package', 'voucher');

create table public.order_items (
  id              uuid primary key default gen_random_uuid(),
  order_id        uuid not null references public.orders(id) on delete cascade,
  area_id         uuid not null references public.areas(id),
  kind            public.item_kind not null,
  event_id        uuid references public.events(id),
  category_id     uuid references public.ticket_categories(id),
  addon_id        uuid references public.addons(id),
  package_id      uuid references public.packages(id),
  voucher_id      uuid references public.vouchers(id),
  name            text not null,
  quantity        int not null check (quantity > 0),
  unit_price_cents int not null check (unit_price_cents >= 0),
  total_cents     int not null
);
create index order_items_order_idx on public.order_items(order_id);
create index order_items_event_idx on public.order_items(event_id);

-- ---------------------------------------------------------------------------
-- Tickets (fortlaufend nummeriert je Veranstaltung)
-- ---------------------------------------------------------------------------
create type public.ticket_status as enum ('valid', 'cancelled');

create table public.tickets (
  id              uuid primary key default gen_random_uuid(),
  ticket_no       text not null unique,      -- z. B. BT-1231-00042-6
  area_id         uuid not null references public.areas(id),
  event_id        uuid not null references public.events(id),
  order_id        uuid not null references public.orders(id),
  category_id     uuid not null references public.ticket_categories(id),
  package_id      uuid references public.packages(id),
  holder_name     text not null,
  price_cents     int not null,
  addon_names     text[] not null default '{}',
  status          public.ticket_status not null default 'valid',
  checked_in_at   timestamptz,
  checked_in_by   uuid,
  checked_in_device text,
  created_at      timestamptz not null default now()
);
create index tickets_event_idx on public.tickets(event_id);
create index tickets_order_idx on public.tickets(order_id);
create index tickets_area_idx on public.tickets(area_id);

-- Umschreiben (Ticket auf andere Person übertragen)
create table public.ticket_transfers (
  id              uuid primary key default gen_random_uuid(),
  ticket_id       uuid not null references public.tickets(id) on delete cascade,
  from_name       text not null,
  to_name         text not null,
  to_email        text,
  by_user         uuid,
  created_at      timestamptz not null default now()
);

-- Jeder Scan wird protokolliert, auch ungültige.
create type public.scan_result as enum ('ok', 'already_used', 'invalid', 'wrong_event', 'cancelled');

create table public.scans (
  id              uuid primary key default gen_random_uuid(),
  ticket_id       uuid references public.tickets(id),
  event_id        uuid references public.events(id),
  area_id         uuid references public.areas(id),
  raw             text,
  result          public.scan_result not null,
  device          text,
  scanned_by      uuid,
  scanned_at      timestamptz not null default now()
);
create index scans_event_idx on public.scans(event_id, scanned_at);

-- ---------------------------------------------------------------------------
-- Anfragen für Feiern & Gruppen (Firmenfeiern)
-- ---------------------------------------------------------------------------
create type public.lead_status as enum ('new', 'in_progress', 'offer_sent', 'won', 'lost');

create table public.leads (
  id              uuid primary key default gen_random_uuid(),
  area_id         uuid references public.areas(id),   -- null = noch nicht zugeordnet
  occasion        text,
  preferred_date  date,
  guests          int,
  name            text not null,
  company         text,
  email           text not null,
  phone           text,
  extras          text[] not null default '{}',
  message         text,
  status          public.lead_status not null default 'new',
  note            text,
  utm_source      text,
  created_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Mitarbeitende (Verwaltung + Einlass)
-- role: admin = alles, manager = Verwaltung der zugewiesenen Bereiche, scanner = nur Einlass
-- area_ids leer = alle Bereiche
-- ---------------------------------------------------------------------------
create type public.staff_role as enum ('admin', 'manager', 'scanner');

create table public.staff (
  user_id         uuid primary key references auth.users(id) on delete cascade,
  name            text,
  role            public.staff_role not null default 'scanner',
  area_ids        uuid[] not null default '{}',
  created_at      timestamptz not null default now()
);

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger events_touch before update on public.events for each row execute function public.touch_updated_at();
