-- Bremer Tor Tickets: Zugriffsrechte (Row Level Security)
-- Grundsatz: Der Browser (anon/authenticated) darf nur öffentliche Shopdaten lesen und eigene Bestellungen sehen.
-- Alles Schreibende (Bestellung, Zahlung, Einlass, Verwaltung) läuft über den Server mit dem service_role-Schlüssel,
-- nachdem die App die Berechtigung geprüft hat. Mitarbeitende lesen zusätzlich die Daten ihrer Bereiche.

alter table public.areas             enable row level security;
alter table public.events            enable row level security;
alter table public.ticket_categories enable row level security;
alter table public.addons            enable row level security;
alter table public.packages          enable row level security;
alter table public.customers         enable row level security;
alter table public.discount_codes    enable row level security;
alter table public.vouchers          enable row level security;
alter table public.orders            enable row level security;
alter table public.order_items       enable row level security;
alter table public.tickets           enable row level security;
alter table public.ticket_transfers  enable row level security;
alter table public.scans             enable row level security;
alter table public.leads             enable row level security;
alter table public.staff             enable row level security;

-- Hilfsfunktionen
create or replace function public.staff_area_ok(p_area uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff s where s.user_id = auth.uid()
                  and (s.role = 'admin' or cardinality(s.area_ids) = 0 or p_area = any(s.area_ids)))
$$;

create or replace function public.my_customer_id() returns uuid
language sql stable security definer set search_path = public as $$
  select c.id from customers c
   where c.user_id = auth.uid()
      or lower(c.email) = lower((select email from auth.users where id = auth.uid()))
   order by (c.user_id = auth.uid()) desc nulls last limit 1
$$;

-- Öffentlich lesbar
create policy areas_public on public.areas for select using (active);
create policy events_public on public.events for select using (status <> 'draft' or public.staff_area_ok(area_id));
create policy cats_public on public.ticket_categories for select using (
  exists (select 1 from events e where e.id = event_id and (e.status <> 'draft' or public.staff_area_ok(e.area_id))));
create policy addons_public on public.addons for select using (active or public.staff_area_ok(area_id));
create policy packages_public on public.packages for select using (
  exists (select 1 from events e where e.id = event_id and (e.status <> 'draft' or public.staff_area_ok(e.area_id))));

-- Eigene Daten (eingeloggte Kundschaft)
create policy customers_self on public.customers for select using (id = public.my_customer_id());
create policy orders_self on public.orders for select using (customer_id = public.my_customer_id() or public.staff_area_ok(area_id));
create policy items_self on public.order_items for select using (
  exists (select 1 from orders o where o.id = order_id and o.customer_id = public.my_customer_id()) or public.staff_area_ok(area_id));
create policy tickets_self on public.tickets for select using (
  exists (select 1 from orders o where o.id = order_id and o.customer_id = public.my_customer_id()) or public.staff_area_ok(area_id));
create policy vouchers_self on public.vouchers for select using (
  exists (select 1 from orders o where o.id = order_id and o.customer_id = public.my_customer_id()) or public.staff_area_ok(area_id));

-- Nur Mitarbeitende
create policy discount_staff on public.discount_codes for select using (public.staff_area_ok(area_id));
create policy scans_staff on public.scans for select using (public.staff_area_ok(area_id));
create policy transfers_staff on public.ticket_transfers for select using (
  exists (select 1 from tickets t where t.id = ticket_id and public.staff_area_ok(t.area_id)));
create policy leads_staff on public.leads for select using (area_id is null or public.staff_area_ok(area_id));
create policy staff_self on public.staff for select using (user_id = auth.uid());
-- Mitarbeitende sehen Kundschaft, die in ihren Bereichen bestellt hat
create policy customers_staff on public.customers for select using (
  exists (select 1 from orders o where o.customer_id = customers.id and public.staff_area_ok(o.area_id)));

-- Schreibende Funktionen nur für den Server
revoke execute on function public.create_order(jsonb) from public, anon, authenticated;
revoke execute on function public.finalize_order(uuid, text, text, text) from public, anon, authenticated;
revoke execute on function public.release_order(uuid, public.order_status) from public, anon, authenticated;
revoke execute on function public.expire_orders() from public, anon, authenticated;
revoke execute on function public.cancel_paid_order(uuid) from public, anon, authenticated;
revoke execute on function public.check_in(text, uuid, text, uuid, text) from public, anon, authenticated;
revoke execute on function public.undo_check_in(text, uuid) from public, anon, authenticated;
revoke execute on function public.transfer_ticket(text, text, text, uuid) from public, anon, authenticated;
revoke execute on function public.report_overview(uuid[], timestamptz, timestamptz) from public, anon, authenticated;
revoke execute on function public.report_events(uuid[]) from public, anon, authenticated;
revoke execute on function public.report_entry_curve(uuid) from public, anon, authenticated;
grant execute on function public.create_order(jsonb) to service_role;
grant execute on function public.finalize_order(uuid, text, text, text) to service_role;
grant execute on function public.release_order(uuid, public.order_status) to service_role;
grant execute on function public.expire_orders() to service_role;
grant execute on function public.cancel_paid_order(uuid) to service_role;
grant execute on function public.check_in(text, uuid, text, uuid, text) to service_role;
grant execute on function public.undo_check_in(text, uuid) to service_role;
grant execute on function public.transfer_ticket(text, text, text, uuid) to service_role;
grant execute on function public.report_overview(uuid[], timestamptz, timestamptz) to service_role;
grant execute on function public.report_events(uuid[]) to service_role;
grant execute on function public.report_entry_curve(uuid) to service_role;
grant execute on function public.category_availability(uuid) to anon, authenticated, service_role;
revoke execute on function public.report_customers(uuid[], boolean, text, int, int) from anon, authenticated;
grant execute on function public.report_customers(uuid[], boolean, text, int, int) to service_role;
