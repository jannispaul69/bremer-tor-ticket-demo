-- Push-Nachrichten (Web Push) für VIP-Betreuung und Tresen: ein Eintrag je Gerät/Browser.
-- Auch bei gesperrtem Handy, wenn die VIP-App einmal Benachrichtigungen erlaubt hat (iPhone: App zum Home-Bildschirm hinzufügen).
create table public.push_subscriptions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null,
  endpoint        text not null unique,
  p256dh          text not null,
  auth            text not null,
  zone_ids        uuid[] not null default '{}',  -- leer = alle Ecken der eigenen Bereiche
  kinds           text[] not null default '{order,call,bill}',
  device          text,
  created_at      timestamptz not null default now(),
  last_used_at    timestamptz
);
create index push_subscriptions_user_idx on public.push_subscriptions(user_id);
alter table public.push_subscriptions enable row level security;
create policy push_self on public.push_subscriptions for select using (user_id = auth.uid());
