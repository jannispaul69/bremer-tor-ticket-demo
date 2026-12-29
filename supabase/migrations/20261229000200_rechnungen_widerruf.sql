-- Rechnungen mit MwSt.-Ausweis und Rechnungsnummern je Firma, elektronische Widerrufsfunktion (§ 356a BGB).
-- Rechnungen sind je Firma AUSGESCHALTET (invoices_enabled = false), bis Steuersätze und Angaben geprüft sind.

-- Firmen, die im Shop verkaufen. Zuordnung zum Haus über areas.legal_entity = legal_entities.name.
create table if not exists public.legal_entities (
  id               uuid primary key default gen_random_uuid(),
  name             text not null unique,
  street           text not null,
  zip              text not null,
  city             text not null,
  managing_director text,
  register_court   text,
  register_no      text,
  vat_id           text,
  tax_number       text,
  email            text,
  phone            text,
  invoice_prefix   text not null unique check (invoice_prefix ~ '^[A-Z0-9]{2,6}$'),
  invoices_enabled boolean not null default false,
  updated_at       timestamptz not null default now(),
  -- Ohne Steuernummer oder USt-IdNr. ist eine Rechnung nicht vollständig (§ 14 Abs. 4 Nr. 2 UStG)
  check (not invoices_enabled or coalesce(vat_id, tax_number) is not null)
);
insert into public.legal_entities (name, street, zip, city, managing_director, register_court, register_no, vat_id, email, phone, invoice_prefix) values
  ('Bremer Tor Gefken GmbH', 'Luxemburger Weg 2a', '28816', 'Stuhr', 'Jörn Gefken', 'Amtsgericht Walsrode', 'HRB 204984', 'DE297023802', 'info@bremer-tor.de', '0421 806780', 'BTG'),
  ('Bremer Tor Hudson UG (haftungsbeschränkt)', 'Luxemburger Weg 2a', '28816', 'Stuhr', 'Jörn Gefken', 'Amtsgericht Walsrode', 'HRB 213876', null, 'info@hudson-bremen.de', '0421 8067871', 'HUD')
on conflict (name) do nothing;

-- MwSt.-Satz: 19 % als vorsichtiger Standard. 7 % nur setzen, wenn der Steuerberater zustimmt (z. B. Konzerte, § 12 Abs. 2 Nr. 7a UStG).
alter table public.events add column if not exists vat_rate int not null default 19;
alter table public.addons add column if not exists vat_rate int not null default 19;
do $$ begin
  alter table public.events add constraint events_vat_chk check (vat_rate in (7, 19));
  alter table public.addons add constraint addons_vat_chk check (vat_rate in (7, 19));
exception when duplicate_object then null; end $$;

-- Rechnungsanschrift (nur wenn eine Rechnung auf eine Firma gewünscht ist): {company, street, zip, city, vat_id}
alter table public.orders add column if not exists billing jsonb;

create table if not exists public.invoice_counters (
  entity_id uuid not null references public.legal_entities(id),
  year      int not null,
  last_no   int not null default 0,
  primary key (entity_id, year)
);

create table if not exists public.invoices (
  id           uuid primary key default gen_random_uuid(),
  entity_id    uuid not null references public.legal_entities(id),
  order_id     uuid not null references public.orders(id),
  area_id      uuid not null references public.areas(id),
  kind         text not null check (kind in ('invoice', 'credit')),
  ref_id       uuid references public.invoices(id),      -- Stornorechnung -> ursprüngliche Rechnung
  invoice_no   text not null unique,
  issued_on    date not null,
  gross_cents  int not null,                              -- Stornorechnung: negativ
  net_cents    int not null,
  tax_cents    int not null,
  data         jsonb not null,                            -- vollständiger, eingefrorener Inhalt
  replaced_at  timestamptz,                               -- vollständig storniert und durch neue Rechnung ersetzt
  created_at   timestamptz not null default now(),
  check ((kind = 'credit') = (ref_id is not null))
);
create unique index if not exists invoices_active_order_idx on public.invoices(order_id) where kind = 'invoice' and replaced_at is null;
create index if not exists invoices_area_idx on public.invoices(area_id, issued_on);
create index if not exists invoices_order_idx on public.invoices(order_id);
create index if not exists invoices_ref_idx on public.invoices(ref_id) where ref_id is not null;

-- Ausgestellte Rechnungen sind unveränderlich (GoBD). Nur "ersetzt" darf einmalig gesetzt werden.
create or replace function public.invoices_immutable() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then raise exception 'INVOICE_IMMUTABLE'; end if;
  if (to_jsonb(new) - 'replaced_at') is distinct from (to_jsonb(old) - 'replaced_at') or old.replaced_at is not null then
    raise exception 'INVOICE_IMMUTABLE';
  end if;
  return new;
end $$;
drop trigger if exists invoices_immutable on public.invoices;
create trigger invoices_immutable before update or delete on public.invoices for each row execute function public.invoices_immutable();

create or replace function public.next_invoice_no(p_entity uuid, p_day date) returns text
language plpgsql security definer set search_path = public as $$
declare v_no int; v_prefix text; v_year int := extract(year from p_day)::int;
begin
  select invoice_prefix into v_prefix from legal_entities where id = p_entity;
  insert into invoice_counters as c (entity_id, year, last_no) values (p_entity, v_year, 1)
    on conflict (entity_id, year) do update set last_no = c.last_no + 1 returning last_no into v_no;
  return v_prefix || '-' || v_year || '-' || lpad(v_no::text, 5, '0');
end $$;

-- Rechnung ausstellen: Nummer und Rechnung entstehen in einer Transaktion (keine Lücken). Mehrfacher Aufruf liefert dieselbe Rechnung.
create or replace function public.issue_invoice(p_order_id uuid, p_entity_id uuid, p_gross int, p_net int, p_tax int, p_data jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_order public.orders; v_id uuid; v_day date := (now() at time zone 'Europe/Berlin')::date;
begin
  select * into v_order from orders where id = p_order_id for update;
  if v_order.id is null then raise exception 'ORDER_NOT_FOUND'; end if;
  select id into v_id from invoices where order_id = p_order_id and kind = 'invoice' and replaced_at is null;
  if v_id is not null then return v_id; end if;
  if v_order.status <> 'paid' then raise exception 'ORDER_NOT_PAID'; end if;
  if not exists (select 1 from legal_entities where id = p_entity_id and invoices_enabled) then raise exception 'INVOICES_DISABLED'; end if;
  if p_gross <= 0 or p_gross <> p_net + p_tax then raise exception 'INVALID_TOTALS'; end if;
  insert into invoices (entity_id, order_id, area_id, kind, invoice_no, issued_on, gross_cents, net_cents, tax_cents, data)
  values (p_entity_id, p_order_id, v_order.area_id, 'invoice', next_invoice_no(p_entity_id, v_day), v_day, p_gross, p_net, p_tax, p_data)
  returning id into v_id;
  return v_id;
end $$;

-- Storno- oder Teilstornorechnung (Beträge negativ). p_replace = Original ist damit ersetzt, danach darf neu ausgestellt werden.
create or replace function public.issue_credit(p_invoice_id uuid, p_expected int, p_gross int, p_net int, p_tax int, p_data jsonb, p_replace boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_inv public.invoices; v_id uuid; v_left int; v_day date := (now() at time zone 'Europe/Berlin')::date;
begin
  select * into v_inv from invoices where id = p_invoice_id and kind = 'invoice' for update;
  if v_inv.id is null or v_inv.replaced_at is not null then raise exception 'INVOICE_NOT_FOUND'; end if;
  select v_inv.gross_cents + coalesce(sum(gross_cents), 0) into v_left from invoices where ref_id = v_inv.id;
  if v_left <> p_expected then raise exception 'INVOICE_CHANGED'; end if;  -- parallel schon storniert
  if p_gross >= 0 or -p_gross > v_left or p_gross <> p_net + p_tax then raise exception 'INVALID_TOTALS'; end if;
  insert into invoices (entity_id, order_id, area_id, kind, ref_id, invoice_no, issued_on, gross_cents, net_cents, tax_cents, data)
  values (v_inv.entity_id, v_inv.order_id, v_inv.area_id, 'credit', v_inv.id, next_invoice_no(v_inv.entity_id, v_day), v_day, p_gross, p_net, p_tax, p_data)
  returning id into v_id;
  if p_replace then update invoices set replaced_at = now() where id = v_inv.id; end if;
  return v_id;
end $$;

-- Gutscheine, die eine andere Firma eingelöst hat als die, die sie verkauft hat: Grundlage für die interne Abrechnung.
create or replace function public.report_voucher_settlement(p_from timestamptz, p_to timestamptz)
returns table (sold_by text, redeemed_by text, orders bigint, amount_cents bigint)
language sql stable security definer set search_path = public as $$
  select coalesce(s.legal_entity, s.name), coalesce(r.legal_entity, r.name), count(*), sum(o.voucher_cents)
    from orders o join vouchers v on v.id = o.voucher_id join areas s on s.id = v.area_id join areas r on r.id = o.area_id
   where o.status = 'paid' and o.voucher_cents > 0 and o.paid_at >= p_from and o.paid_at < p_to
     and coalesce(s.legal_entity, s.name) <> coalesce(r.legal_entity, r.name)
   group by 1, 2 order by 1, 2
$$;

-- Widerrufe über die Schaltfläche "Vertrag widerrufen" (§ 356a BGB)
create table if not exists public.withdrawals (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  contract_ref text not null,
  email        text not null,
  order_id     uuid references public.orders(id),
  area_id      uuid references public.areas(id),
  mail_ok      boolean not null default false,
  handled_at   timestamptz,
  handled_by   text,
  created_at   timestamptz not null default now()
);
create index if not exists withdrawals_created_idx on public.withdrawals(created_at desc);

alter table public.legal_entities   enable row level security;
alter table public.invoice_counters enable row level security;
alter table public.invoices         enable row level security;
alter table public.withdrawals      enable row level security;

revoke execute on function public.next_invoice_no(uuid, date) from public, anon, authenticated;
revoke execute on function public.issue_invoice(uuid, uuid, int, int, int, jsonb) from public, anon, authenticated;
revoke execute on function public.issue_credit(uuid, int, int, int, int, jsonb, boolean) from public, anon, authenticated;
revoke execute on function public.report_voucher_settlement(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.issue_invoice(uuid, uuid, int, int, int, jsonb) to service_role;
grant execute on function public.issue_credit(uuid, int, int, int, int, jsonb, boolean) to service_role;
grant execute on function public.report_voucher_settlement(timestamptz, timestamptz) to service_role;
