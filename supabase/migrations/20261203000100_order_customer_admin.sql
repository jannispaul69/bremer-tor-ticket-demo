-- Bestellungen und Kunden in der Verwaltung öffnen und bearbeiten:
-- interne Notizen, Merkmale (Tags), Teilerstattungen, einzelne Tickets stornieren und ein Verlauf aller Änderungen.

alter table public.orders
  add column if not exists internal_note   text,
  add column if not exists refunded_cents  int not null default 0 check (refunded_cents >= 0);

alter table public.customers
  add column if not exists note       text,
  add column if not exists tags       text[] not null default '{}',
  add column if not exists updated_at timestamptz;

-- Verlauf: wer hat wann was an einer Bestellung oder einem Kunden geändert.
-- area_id = null nur bei Änderungen am Kunden selbst (Kundendaten gelten bereichsübergreifend).
create table if not exists public.admin_log (
  id          uuid primary key default gen_random_uuid(),
  area_id     uuid references public.areas(id),
  order_id    uuid references public.orders(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete cascade,
  action      text not null,          -- z. B. note, resend, refund, ticket_cancel, ticket_rename, customer_edit
  detail      text,
  by_user     uuid,
  by_name     text,
  created_at  timestamptz not null default now()
);
create index if not exists admin_log_order_idx on public.admin_log(order_id, created_at desc);
create index if not exists admin_log_customer_idx on public.admin_log(customer_id, created_at desc);

alter table public.admin_log enable row level security;
create policy admin_log_staff on public.admin_log for select using (
  (area_id is not null and public.staff_area_ok(area_id))
  or (area_id is null and exists (select 1 from public.staff s where s.user_id = auth.uid() and ('admin' = any(s.roles) or cardinality(s.area_ids) = 0))));

-- Einzelnes Ticket stornieren. Sind danach alle Tickets der Bestellung storniert und gibt es keine Gutscheine,
-- gilt die Bestellung als erstattet. Die Rückzahlung selbst läuft beim Zahlungsanbieter.
create or replace function public.cancel_ticket(p_ticket_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.tickets; v_left int;
begin
  select * into t from tickets where id = p_ticket_id for update;
  if t.id is null then raise exception 'TICKET_NOT_FOUND'; end if;
  if t.status = 'cancelled' then return jsonb_build_object('already', true); end if;
  update tickets set status = 'cancelled' where id = t.id;
  select count(*) into v_left from tickets where order_id = t.order_id and status = 'valid';
  if v_left = 0 and not exists (select 1 from vouchers where order_id = t.order_id and status <> 'cancelled') then
    update orders set status = 'refunded' where id = t.order_id and status = 'paid';
  end if;
  return jsonb_build_object('ticket_no', t.ticket_no, 'order_id', t.order_id, 'valid_left', v_left);
end $$;

-- Stornierte Tickets wieder gültig machen (z. B. versehentlich storniert)
create or replace function public.restore_ticket(p_ticket_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t public.tickets;
begin
  select * into t from tickets where id = p_ticket_id for update;
  if t.id is null then raise exception 'TICKET_NOT_FOUND'; end if;
  update tickets set status = 'valid' where id = t.id;
  update orders set status = 'paid' where id = t.order_id and status = 'refunded';
end $$;

revoke execute on function public.cancel_ticket(uuid) from public, anon, authenticated;
revoke execute on function public.restore_ticket(uuid) from public, anon, authenticated;
grant execute on function public.cancel_ticket(uuid) to service_role;
grant execute on function public.restore_ticket(uuid) to service_role;
