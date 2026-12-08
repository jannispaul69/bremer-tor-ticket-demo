-- Paket B (08.12.2026): Newsletter-Vorlagen, Freigetränk für neue Abonnenten, Einlöse-PIN je Haus.

-- Gespeicherte Newsletter-Vorlagen. area_id null = für alle Häuser.
create table if not exists public.newsletter_templates (
  id               uuid primary key default gen_random_uuid(),
  area_id          uuid references public.areas(id) on delete cascade,
  name             text not null,
  subject          text not null,
  body             text not null,
  created_by_name  text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
alter table public.newsletter_templates enable row level security;

-- Freigetränk je Haus: an/aus und PIN fürs Personal (4 bis 6 Ziffern; leer = nur eingeloggtes Personal löst ein).
alter table public.areas
  add column if not exists nl_drink boolean not null default true,
  add column if not exists drink_pin text check (drink_pin is null or drink_pin ~ '^[0-9]{4,6}$');

-- Ein Freigetränk je Abonnent und Haus (bei „alle Häuser“ je Haus eins). Einmal einlösbar, 3 Monate gültig.
create table if not exists public.drink_vouchers (
  id               uuid primary key default gen_random_uuid(),
  subscriber_id    uuid not null references public.newsletter_subscribers(id) on delete cascade,
  area_id          uuid not null references public.areas(id),
  token            text not null unique default encode(gen_random_bytes(16), 'hex'),
  valid_until      timestamptz not null default now() + interval '3 months',
  redeemed_at      timestamptz,
  redeemed_by      text,                     -- Name/E-Mail des Personals oder „PIN“
  pin_fails        int not null default 0,
  pin_locked_until timestamptz,
  created_at       timestamptz not null default now(),
  unique (subscriber_id, area_id)
);
create index if not exists drink_vouchers_area_idx on public.drink_vouchers(area_id, created_at desc);
alter table public.drink_vouchers enable row level security;

-- Einlösen: atomar, nur einmal. Ergebnis: ok | schon | abgelaufen | unbekannt
create or replace function public.redeem_drink(p_token text, p_by text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v drink_vouchers;
begin
  select * into v from drink_vouchers where token = p_token for update;
  if not found then return jsonb_build_object('result', 'unbekannt'); end if;
  if v.redeemed_at is not null then return jsonb_build_object('result', 'schon', 'redeemed_at', v.redeemed_at); end if;
  if v.valid_until < now() then return jsonb_build_object('result', 'abgelaufen'); end if;
  update drink_vouchers set redeemed_at = now(), redeemed_by = left(p_by, 120), pin_fails = 0 where id = v.id;
  return jsonb_build_object('result', 'ok', 'redeemed_at', now());
end $$;
revoke execute on function public.redeem_drink(text, text) from public, anon, authenticated;
