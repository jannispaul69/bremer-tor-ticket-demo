-- Newsletter (mit Double-Opt-in), Erinnerungsmails vor dem Event und Versandprotokoll.
-- Kalender-Import und Wallet-Tickets brauchen keine eigenen Tabellen (werden aus Veranstaltung und Ticket erzeugt).

-- Erinnerung: Stunden vor Beginn (0 = keine Erinnerung). Versand über den täglichen Cron /api/cron/reminders.
alter table public.events
  add column if not exists remind_hours int not null default 24 check (remind_hours between 0 and 168);

-- Newsletter-Empfänger. area_ids = gewünschte Häuser, leer = alle Häuser.
-- Status: pending (Bestätigungsmail verschickt), confirmed (Double-Opt-in bestätigt), unsubscribed.
create table public.newsletter_subscribers (
  id               uuid primary key default gen_random_uuid(),
  email            text not null,
  first_name       text,
  area_ids         uuid[] not null default '{}',
  status           text not null default 'pending' check (status in ('pending', 'confirmed', 'unsubscribed')),
  token            text not null unique default encode(gen_random_bytes(16), 'hex'),
  source           text,                       -- formular, checkout, haus:<slug>, verwaltung
  created_at       timestamptz not null default now(),
  requested_at     timestamptz not null default now(),
  confirmed_at     timestamptz,
  unsubscribed_at  timestamptz
);
create unique index newsletter_subscribers_email_idx on public.newsletter_subscribers (lower(email));

-- Newsletter-Aussendungen. area_id null = alle Häuser.
create table public.newsletter_campaigns (
  id               uuid primary key default gen_random_uuid(),
  area_id          uuid references public.areas(id),
  subject          text not null,
  body             text not null,
  event_ids        uuid[] not null default '{}',   -- vorgestellte Veranstaltungen (Karten mit Ticket-Link)
  status           text not null default 'sent' check (status in ('draft', 'sending', 'sent')),
  recipients       int not null default 0,
  created_by       uuid,
  created_by_name  text,
  created_at       timestamptz not null default now(),
  sent_at          timestamptz
);
create index newsletter_campaigns_area_idx on public.newsletter_campaigns(area_id, created_at desc);

-- Welche Bestellung für welche Veranstaltung schon erinnert wurde
create table public.reminder_log (
  order_id         uuid not null references public.orders(id) on delete cascade,
  event_id         uuid not null references public.events(id) on delete cascade,
  sent_at          timestamptz not null default now(),
  primary key (order_id, event_id)
);

-- Versandprotokoll aller Mails. html nur im Testmodus (ohne echten Versand), damit man die Mail ansehen kann.
create table public.mail_log (
  id               uuid primary key default gen_random_uuid(),
  kind             text not null,              -- order, reminder, newsletter, optin, other
  area_id          uuid references public.areas(id),
  to_email         text not null,
  subject          text not null,
  ref_id           uuid,
  ok               boolean not null default true,
  dry_run          boolean not null default false,
  html             text,
  created_at       timestamptz not null default now()
);
create index mail_log_created_idx on public.mail_log(created_at desc);
create index mail_log_kind_idx on public.mail_log(kind, created_at desc);

alter table public.newsletter_subscribers enable row level security;
alter table public.newsletter_campaigns   enable row level security;
alter table public.reminder_log           enable row level security;
alter table public.mail_log               enable row level security;
-- Nur über den Server (service_role) nach Rechteprüfung in der App. Personal liest Aussendungen seiner Bereiche.
create policy nl_campaigns_staff on public.newsletter_campaigns for select using (area_id is not null and public.staff_area_ok(area_id));

-- Empfänger eines Segments: bestätigt und Haus gewählt (oder alle Häuser). p_area null = alle bestätigten.
create or replace function public.newsletter_recipients(p_area uuid)
returns table (id uuid, email text, first_name text, token text)
language sql stable security definer set search_path = public as $$
  select s.id, s.email, s.first_name, s.token
  from public.newsletter_subscribers s
  where s.status = 'confirmed'
    and (p_area is null or cardinality(s.area_ids) = 0 or p_area = any(s.area_ids))
  order by s.confirmed_at;
$$;

-- Zahlen je Haus für die Verwaltung (bestätigt / offen / abgemeldet). p_areas = sichtbare Häuser.
create or replace function public.newsletter_stats(p_areas uuid[])
returns table (status text, n bigint)
language sql stable security definer set search_path = public as $$
  select s.status, count(*)
  from public.newsletter_subscribers s
  where cardinality(s.area_ids) = 0 or s.area_ids && p_areas
  group by s.status;
$$;

-- Fällige Erinnerungen: bezahlte Bestellungen mit gültigen Tickets für Veranstaltungen, die innerhalb von
-- remind_hours (+ p_slack_hours, weil der Cron nur einmal täglich läuft) beginnen und noch nicht erinnert wurden.
-- Wer erst innerhalb des Erinnerungsfensters gekauft hat, bekommt keine (er hat gerade die Bestätigung erhalten).
create or replace function public.due_reminders(p_slack_hours int default 12)
returns table (order_id uuid, event_id uuid)
language sql stable security definer set search_path = public as $$
  select distinct o.id, e.id
  from public.orders o
  join public.tickets t on t.order_id = o.id and t.status = 'valid'
  join public.events e on e.id = t.event_id
  join public.customers c on c.id = o.customer_id
  where o.status = 'paid'
    and e.status = 'published'
    and e.remind_hours > 0
    and e.starts_at > now()
    and e.starts_at <= now() + make_interval(hours => e.remind_hours + p_slack_hours)
    and (o.paid_at is null or o.paid_at < e.starts_at - make_interval(hours => e.remind_hours))
    and c.email not like '%.invalid'
    and not exists (select 1 from public.reminder_log r where r.order_id = o.id and r.event_id = e.id);
$$;

-- Empfängerliste für die Verwaltung: wer eines der Häuser oder alle Häuser gewählt hat
create or replace function public.newsletter_list(p_areas uuid[], p_status text default null, p_limit int default 100)
returns setof public.newsletter_subscribers
language sql stable security definer set search_path = public as $$
  select s.* from public.newsletter_subscribers s
  where (cardinality(s.area_ids) = 0 or s.area_ids && p_areas)
    and (p_status is null or s.status = p_status)
  order by s.created_at desc
  limit least(greatest(p_limit, 1), 1000);
$$;

revoke all on function public.newsletter_list(uuid[], text, int) from public, anon, authenticated;
revoke all on function public.newsletter_recipients(uuid) from public, anon, authenticated;
revoke all on function public.newsletter_stats(uuid[]) from public, anon, authenticated;
revoke all on function public.due_reminders(int) from public, anon, authenticated;
grant execute on function public.newsletter_recipients(uuid) to service_role;
grant execute on function public.newsletter_stats(uuid[]) to service_role;
grant execute on function public.due_reminders(int) to service_role;
grant execute on function public.newsletter_list(uuid[], text, int) to service_role;
