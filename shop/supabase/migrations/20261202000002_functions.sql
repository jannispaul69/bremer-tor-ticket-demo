-- Bremer Tor Tickets: Geschäftslogik in der Datenbank
-- Alles, was Geld, Kontingente oder Ticketnummern betrifft, läuft hier atomar ab,
-- damit es auch bei vielen gleichzeitigen Käufen keine Überbuchung und keine doppelten Nummern gibt.

-- Prüfziffer wie in der Demo: Quersumme aller Ziffern mod 10
create or replace function public.ticket_check_digit(p text) returns int
language sql immutable as $$
  select coalesce(sum(d::int), 0)::int % 10
  from regexp_split_to_table(regexp_replace(p, '\D', '', 'g'), '') as d
  where d <> ''
$$;

-- Verkaufte bzw. reservierte Menge einer Ticketkategorie (bezahlt + offene, nicht abgelaufene Bestellungen)
create or replace function public.category_taken(p_category_id uuid) returns int
language sql stable as $$
  select coalesce(sum(case when oi.kind = 'ticket' then oi.quantity
                           when oi.kind = 'package' then oi.quantity * p.ticket_count end), 0)::int
  from public.order_items oi
  join public.orders o on o.id = oi.order_id
  left join public.packages p on p.id = oi.package_id
  where (oi.category_id = p_category_id or p.category_id = p_category_id)
    and (o.status = 'paid' or (o.status = 'pending' and o.expires_at > now()))
$$;

create or replace function public.addon_taken(p_addon_id uuid) returns int
language sql stable as $$
  select coalesce(sum(oi.quantity), 0)::int
  from public.order_items oi join public.orders o on o.id = oi.order_id
  where oi.addon_id = p_addon_id
    and (o.status = 'paid' or (o.status = 'pending' and o.expires_at > now()))
$$;

create or replace function public.package_taken(p_package_id uuid) returns int
language sql stable as $$
  select coalesce(sum(oi.quantity), 0)::int
  from public.order_items oi join public.orders o on o.id = oi.order_id
  where oi.package_id = p_package_id
    and (o.status = 'paid' or (o.status = 'pending' and o.expires_at > now()))
$$;

-- Öffentliche Verfügbarkeit für den Shop (ohne Verkaufszahlen preiszugeben: nur "verfügbar" gedeckelt)
create or replace function public.category_availability(p_event_id uuid)
returns table(category_id uuid, available int)
language sql stable security definer set search_path = public as $$
  select c.id, greatest(c.capacity - public.category_taken(c.id), 0)
  from public.ticket_categories c
  join public.events e on e.id = c.event_id
  where c.event_id = p_event_id and e.status = 'published'
$$;

create or replace function public.gen_code(p_len int) returns text
language sql volatile as $$
  -- ohne 0/O/1/I, damit Codes am Telefon diktierbar sind
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
  from generate_series(1, p_len)
$$;

-- ---------------------------------------------------------------------------
-- Bestellung anlegen
-- p jsonb:
-- {
--   "customer": {"email","first_name","last_name","phone","zip","city","marketing_optin"},
--   "items": [ {"type":"ticket","category_id","quantity"},
--              {"type":"addon","addon_id","event_id","quantity"},
--              {"type":"package","package_id","quantity"},
--              {"type":"voucher","area_id","amount_cents","quantity","recipient_name","message"} ],
--   "discount_code": "...", "voucher_code": "...",
--   "utm": {"source","medium","campaign","content"}, "referrer": "...", "channel": "...",
--   "user_id": uuid|null
-- }
-- ---------------------------------------------------------------------------
create or replace function public.create_order(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_customer   public.customers;
  v_order      public.orders;
  v_area_id    uuid;
  v_item       jsonb;
  v_qty        int;
  v_cat        public.ticket_categories;
  v_ev         public.events;
  v_addon      public.addons;
  v_pkg        public.packages;
  v_subtotal   int := 0;
  v_discountable int := 0;
  v_discount   int := 0;
  v_voucher_amt int := 0;
  v_dc         public.discount_codes;
  v_v          public.vouchers;
  v_tickets_per_event jsonb := '{}'::jsonb;
  v_email      text := lower(trim(p->'customer'->>'email'));
  v_amount     int;
  v_new_voucher_id uuid;
begin
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'INVALID_EMAIL';
  end if;
  if jsonb_typeof(p->'items') <> 'array' or jsonb_array_length(p->'items') = 0 then
    raise exception 'EMPTY_CART';
  end if;

  -- Kunde anlegen oder aktualisieren (E-Mail ist der Schlüssel)
  insert into public.customers as c (email, first_name, last_name, phone, zip, city, marketing_optin, optin_at, user_id, first_source)
  values (v_email, p->'customer'->>'first_name', p->'customer'->>'last_name', p->'customer'->>'phone',
          p->'customer'->>'zip', p->'customer'->>'city', coalesce((p->'customer'->>'marketing_optin')::boolean, false),
          case when coalesce((p->'customer'->>'marketing_optin')::boolean, false) then now() end,
          nullif(p->>'user_id', '')::uuid, coalesce(p->'utm'->>'source', p->>'channel'))
  on conflict (lower(email)) do update set
    first_name = coalesce(excluded.first_name, c.first_name),
    last_name  = coalesce(excluded.last_name, c.last_name),
    phone      = coalesce(excluded.phone, c.phone),
    zip        = coalesce(excluded.zip, c.zip),
    city       = coalesce(excluded.city, c.city),
    user_id    = coalesce(c.user_id, excluded.user_id),
    marketing_optin = c.marketing_optin or excluded.marketing_optin,
    optin_at   = case when not c.marketing_optin and excluded.marketing_optin then now() else c.optin_at end
  returning * into v_customer;

  -- Bereich bestimmen und sicherstellen, dass alles zu genau einem Bereich gehört
  for v_item in select * from jsonb_array_elements(p->'items') loop
    declare v_item_area uuid;
    begin
      case v_item->>'type'
        when 'ticket'  then select e.area_id into v_item_area from ticket_categories c join events e on e.id = c.event_id where c.id = (v_item->>'category_id')::uuid;
        when 'addon'   then select area_id into v_item_area from addons where id = (v_item->>'addon_id')::uuid;
        when 'package' then select e.area_id into v_item_area from packages k join events e on e.id = k.event_id where k.id = (v_item->>'package_id')::uuid;
        when 'voucher' then select id into v_item_area from areas where id = (v_item->>'area_id')::uuid and active;
        else raise exception 'UNKNOWN_ITEM';
      end case;
      if v_item_area is null then raise exception 'ITEM_NOT_FOUND'; end if;
      if v_area_id is null then v_area_id := v_item_area;
      elsif v_area_id <> v_item_area then raise exception 'MIXED_AREAS';
      end if;
    end;
  end loop;

  insert into public.orders (area_id, customer_id, utm_source, utm_medium, utm_campaign, utm_content, referrer, channel, consent_marketing)
  values (v_area_id, v_customer.id, p->'utm'->>'source', p->'utm'->>'medium', p->'utm'->>'campaign', p->'utm'->>'content',
          left(p->>'referrer', 500), p->>'channel', coalesce((p->'customer'->>'marketing_optin')::boolean, false))
  returning * into v_order;

  for v_item in select * from jsonb_array_elements(p->'items') loop
    v_qty := coalesce((v_item->>'quantity')::int, 0);
    if v_qty < 1 or v_qty > 100 then raise exception 'INVALID_QUANTITY'; end if;

    if v_item->>'type' = 'ticket' then
      -- Kategorie sperren, damit parallele Käufe sauber nacheinander geprüft werden
      select * into v_cat from ticket_categories where id = (v_item->>'category_id')::uuid for update;
      select * into v_ev from events where id = v_cat.event_id;
      perform public.assert_on_sale(v_ev);
      if not v_cat.active then raise exception 'CATEGORY_INACTIVE'; end if;
      if public.category_taken(v_cat.id) + v_qty > v_cat.capacity then raise exception 'SOLD_OUT:%', v_cat.name; end if;
      v_tickets_per_event := jsonb_set(v_tickets_per_event, array[v_ev.id::text], to_jsonb(coalesce((v_tickets_per_event->>v_ev.id::text)::int, 0) + v_qty));
      insert into order_items (order_id, area_id, kind, event_id, category_id, name, quantity, unit_price_cents, total_cents)
      values (v_order.id, v_area_id, 'ticket', v_ev.id, v_cat.id, v_ev.title || ' · ' || v_cat.name, v_qty, v_cat.price_cents, v_cat.price_cents * v_qty);
      v_subtotal := v_subtotal + v_cat.price_cents * v_qty;
      v_discountable := v_discountable + v_cat.price_cents * v_qty;

    elsif v_item->>'type' = 'package' then
      select * into v_pkg from packages where id = (v_item->>'package_id')::uuid for update;
      select * into v_cat from ticket_categories where id = v_pkg.category_id for update;
      select * into v_ev from events where id = v_pkg.event_id;
      perform public.assert_on_sale(v_ev);
      if not v_pkg.active then raise exception 'PACKAGE_INACTIVE'; end if;
      if public.category_taken(v_cat.id) + v_qty * v_pkg.ticket_count > v_cat.capacity then raise exception 'SOLD_OUT:%', v_pkg.name; end if;
      if v_pkg.capacity is not null and public.package_taken(v_pkg.id) + v_qty > v_pkg.capacity then raise exception 'SOLD_OUT:%', v_pkg.name; end if;
      v_tickets_per_event := jsonb_set(v_tickets_per_event, array[v_ev.id::text], to_jsonb(coalesce((v_tickets_per_event->>v_ev.id::text)::int, 0) + v_qty * v_pkg.ticket_count));
      insert into order_items (order_id, area_id, kind, event_id, category_id, package_id, name, quantity, unit_price_cents, total_cents)
      values (v_order.id, v_area_id, 'package', v_ev.id, v_cat.id, v_pkg.id, v_ev.title || ' · ' || v_pkg.name, v_qty, v_pkg.price_cents, v_pkg.price_cents * v_qty);
      v_subtotal := v_subtotal + v_pkg.price_cents * v_qty;
      v_discountable := v_discountable + v_pkg.price_cents * v_qty;

    elsif v_item->>'type' = 'addon' then
      select * into v_addon from addons where id = (v_item->>'addon_id')::uuid for update;
      if not v_addon.active then raise exception 'ADDON_INACTIVE'; end if;
      select * into v_ev from events where id = coalesce(v_addon.event_id, (v_item->>'event_id')::uuid);
      if v_ev.id is null or v_ev.area_id <> v_addon.area_id then raise exception 'ADDON_EVENT_MISMATCH'; end if;
      perform public.assert_on_sale(v_ev);
      if v_addon.capacity is not null and public.addon_taken(v_addon.id) + v_qty > v_addon.capacity then raise exception 'SOLD_OUT:%', v_addon.name; end if;
      insert into order_items (order_id, area_id, kind, event_id, addon_id, name, quantity, unit_price_cents, total_cents)
      values (v_order.id, v_area_id, 'addon', v_ev.id, v_addon.id, v_addon.name || ' · ' || v_ev.title, v_qty, v_addon.price_cents, v_addon.price_cents * v_qty);
      v_subtotal := v_subtotal + v_addon.price_cents * v_qty;
      v_discountable := v_discountable + v_addon.price_cents * v_qty;

    elsif v_item->>'type' = 'voucher' then
      v_amount := (v_item->>'amount_cents')::int;
      if v_amount is null or v_amount < 500 or v_amount > 100000 then raise exception 'INVALID_VOUCHER_AMOUNT'; end if;
      for i in 1..v_qty loop
        insert into vouchers (code, area_id, initial_cents, balance_cents, status, recipient_name, message, order_id)
        values ((select ticket_prefix from areas where id = v_area_id) || '-' || public.gen_code(4) || '-' || public.gen_code(4),
                v_area_id, v_amount, v_amount, 'pending', left(v_item->>'recipient_name', 80), left(v_item->>'message', 300), v_order.id)
        returning id into v_new_voucher_id;
        insert into order_items (order_id, area_id, kind, voucher_id, name, quantity, unit_price_cents, total_cents)
        values (v_order.id, v_area_id, 'voucher', v_new_voucher_id, 'Wertgutschein', 1, v_amount, v_amount);
      end loop;
      v_subtotal := v_subtotal + v_amount * v_qty;
    end if;
  end loop;

  -- Höchstmenge je Bestellung und Veranstaltung
  perform 1 from jsonb_each_text(v_tickets_per_event) t join events e on e.id = t.key::uuid where t.value::int > e.max_per_order;
  if found then raise exception 'MAX_PER_ORDER'; end if;

  -- Rabattcode (gilt nicht für Gutscheinkäufe)
  if nullif(trim(p->>'discount_code'), '') is not null then
    select * into v_dc from discount_codes
     where code = upper(trim(p->>'discount_code')) and active and area_id = v_area_id
       and (valid_until is null or valid_until > now()) and (max_uses is null or uses < max_uses)
     for update;
    if v_dc.id is null then raise exception 'INVALID_DISCOUNT_CODE'; end if;
    if v_dc.event_id is not null and not exists (select 1 from order_items where order_id = v_order.id and event_id = v_dc.event_id) then
      raise exception 'INVALID_DISCOUNT_CODE';
    end if;
    v_discount := least(v_discountable, coalesce(v_dc.amount_off_cents, round(v_discountable * v_dc.percent_off / 100.0)::int));
  end if;

  -- Wertgutschein einlösen (nur im eigenen Bereich, nicht für Gutscheinkäufe)
  if nullif(trim(p->>'voucher_code'), '') is not null then
    select * into v_v from vouchers where code = upper(trim(p->>'voucher_code')) for update;
    if v_v.id is null or v_v.status <> 'active' or (v_v.expires_at is not null and v_v.expires_at < now()) then raise exception 'INVALID_VOUCHER'; end if;
    if v_v.area_id <> v_area_id then raise exception 'VOUCHER_OTHER_AREA'; end if;
    v_voucher_amt := least(v_v.balance_cents, v_discountable - v_discount);
    -- Betrag sofort reservieren; bei Abbruch/Ablauf wird er zurückgebucht (release_order)
    update vouchers set balance_cents = balance_cents - v_voucher_amt,
                        status = case when balance_cents - v_voucher_amt = 0 then 'used'::voucher_status else status end
     where id = v_v.id;
  end if;

  update orders set subtotal_cents = v_subtotal, discount_cents = v_discount, voucher_cents = v_voucher_amt,
                    total_cents = v_subtotal - v_discount - v_voucher_amt,
                    discount_code_id = v_dc.id, voucher_id = v_v.id
   where id = v_order.id returning * into v_order;

  if v_order.total_cents = 0 then
    perform public.finalize_order(v_order.id, 'none', case when v_voucher_amt > 0 then 'Gutschein' else 'kostenlos' end, null);
    select * into v_order from orders where id = v_order.id;
  end if;

  return jsonb_build_object('order_id', v_order.id, 'order_no', v_order.order_no, 'access_token', v_order.access_token,
                            'total_cents', v_order.total_cents, 'status', v_order.status, 'area_id', v_order.area_id);
end $$;

create or replace function public.assert_on_sale(e public.events) returns void
language plpgsql stable as $$
begin
  if e.id is null or e.status <> 'published' then raise exception 'EVENT_NOT_ON_SALE'; end if;
  if e.sales_start_at is not null and e.sales_start_at > now() then raise exception 'SALES_NOT_STARTED'; end if;
  if coalesce(e.sales_end_at, e.ends_at, e.starts_at + interval '6 hours') < now() then raise exception 'SALES_ENDED'; end if;
end $$;

-- ---------------------------------------------------------------------------
-- Bestellung als bezahlt markieren und Tickets erzeugen (idempotent, wird vom Zahlungs-Webhook aufgerufen)
-- ---------------------------------------------------------------------------
create or replace function public.finalize_order(p_order_id uuid, p_provider text, p_method text, p_ref text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_order  public.orders;
  v_item   record;
  v_ev     public.events;
  v_cust   public.customers;
  v_prefix text;
  v_seq    int;
  v_base   text;
  v_addons text[];
  v_count  int := 0;
  v_holder text;
  v_pkg    public.packages;
  v_n      int;
  v_unit   int;
begin
  select * into v_order from orders where id = p_order_id for update;
  if v_order.id is null then raise exception 'ORDER_NOT_FOUND'; end if;
  if v_order.status = 'paid' then return jsonb_build_object('status', 'paid', 'already', true); end if;
  if v_order.status not in ('pending', 'expired') then raise exception 'ORDER_NOT_PAYABLE:%', v_order.status; end if;
  -- Zahlung kam nach Ablauf der Reservierung: trotzdem ausstellen (Geld ist da), Überbuchung wird in der Verwaltung sichtbar.

  select * into v_cust from customers where id = v_order.customer_id;
  select ticket_prefix into v_prefix from areas where id = v_order.area_id;
  v_holder := nullif(trim(coalesce(v_cust.first_name, '') || ' ' || coalesce(v_cust.last_name, '')), '');
  v_holder := coalesce(v_holder, v_cust.email);

  for v_item in
    select * from order_items where order_id = p_order_id and kind in ('ticket', 'package') order by kind, id
  loop
    select * into v_ev from events where id = v_item.event_id for update;
    if v_item.kind = 'package' then
      select * into v_pkg from packages where id = v_item.package_id;
      v_n := v_item.quantity * v_pkg.ticket_count;
      v_unit := round(v_pkg.price_cents::numeric / v_pkg.ticket_count)::int;
      select coalesce(array_agg(a.name order by a.sort), '{}') into v_addons from addons a where a.id = any(v_pkg.included_addon_ids);
    else
      v_n := v_item.quantity; v_unit := v_item.unit_price_cents; v_addons := '{}';
    end if;
    for i in 1..v_n loop
      update events set ticket_seq = ticket_seq + 1 where id = v_ev.id returning ticket_seq into v_seq;
      v_base := v_prefix || '-' || to_char(v_ev.starts_at at time zone 'Europe/Berlin', 'MMDD') || '-' || lpad(v_seq::text, 5, '0');
      insert into tickets (ticket_no, area_id, event_id, order_id, category_id, package_id, holder_name, price_cents, addon_names)
      values (v_base || '-' || public.ticket_check_digit(v_base), v_order.area_id, v_ev.id, v_order.id, v_item.category_id,
              v_item.package_id, v_holder, v_unit, v_addons);
      v_count := v_count + 1;
    end loop;
  end loop;

  -- Einzeln gekaufte Zusatzleistungen auf die Tickets derselben Veranstaltung verteilen (je Ticket höchstens einmal je Leistung)
  for v_item in select oi.*, a.name as addon_name from order_items oi join addons a on a.id = oi.addon_id
                where oi.order_id = p_order_id and oi.kind = 'addon' loop
    update tickets t set addon_names = array_append(t.addon_names, v_item.addon_name || case when q.extra > 1 then ' ×' || q.extra else '' end)
      from (select id, (v_item.quantity / cnt) + case when rn <= v_item.quantity % cnt then 1 else 0 end as extra
              from (select id, row_number() over (order by ticket_no) rn, count(*) over () cnt
                      from tickets where order_id = p_order_id and event_id = v_item.event_id) s) q
     where t.id = q.id and q.extra > 0;
  end loop;

  update vouchers set status = 'active',
         expires_at = (date_trunc('year', now() at time zone 'Europe/Berlin') + interval '4 years' - interval '1 second') at time zone 'Europe/Berlin'
   where order_id = p_order_id and status = 'pending';

  if v_order.discount_code_id is not null then
    update discount_codes set uses = uses + 1 where id = v_order.discount_code_id;
  end if;

  update orders set status = 'paid', paid_at = now(), payment_provider = p_provider, payment_method = p_method, payment_ref = p_ref
   where id = p_order_id;

  return jsonb_build_object('status', 'paid', 'tickets', v_count);
end $$;

-- Offene Bestellung freigeben (abgebrochen oder abgelaufen): Gutscheinbetrag zurückbuchen
create or replace function public.release_order(p_order_id uuid, p_status public.order_status default 'cancelled')
returns void language plpgsql security definer set search_path = public as $$
declare v_order public.orders;
begin
  select * into v_order from orders where id = p_order_id for update;
  if v_order.status <> 'pending' then return; end if;
  if v_order.voucher_id is not null and v_order.voucher_cents > 0 then
    update vouchers set balance_cents = balance_cents + v_order.voucher_cents, status = 'active' where id = v_order.voucher_id;
  end if;
  update vouchers set status = 'cancelled' where order_id = p_order_id and status = 'pending';
  update orders set status = p_status where id = p_order_id;
end $$;

create or replace function public.expire_orders() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select id from orders where status = 'pending' and expires_at < now() - interval '5 minutes' loop
    perform public.release_order(r.id, 'expired'); n := n + 1;
  end loop;
  return n;
end $$;

-- Stornierung einer bezahlten Bestellung durch die Verwaltung (Erstattung läuft beim Zahlungsanbieter)
create or replace function public.cancel_paid_order(p_order_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update tickets set status = 'cancelled' where order_id = p_order_id;
  update vouchers set status = 'cancelled' where order_id = p_order_id;
  update orders set status = 'refunded' where id = p_order_id and status = 'paid';
  update vouchers v set balance_cents = v.balance_cents + o.voucher_cents, status = 'active'
    from orders o where o.id = p_order_id and v.id = o.voucher_id and o.voucher_cents > 0;
end $$;

-- ---------------------------------------------------------------------------
-- Einlass: Ticket prüfen und entwerten (atomar, doppelte Scans werden erkannt)
-- Die Signatur des QR-Codes prüft die App vor dem Aufruf.
-- ---------------------------------------------------------------------------
create or replace function public.check_in(p_ticket_no text, p_event_id uuid, p_device text, p_user uuid, p_raw text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare t public.tickets; v_result public.scan_result; v_prev timestamptz;
begin
  select * into t from tickets where ticket_no = p_ticket_no for update;
  if t.id is null then v_result := 'invalid';
  elsif t.status = 'cancelled' then v_result := 'cancelled';
  elsif p_event_id is not null and t.event_id <> p_event_id then v_result := 'wrong_event';
  elsif t.checked_in_at is not null then v_result := 'already_used'; v_prev := t.checked_in_at;
  else
    update tickets set checked_in_at = now(), checked_in_by = p_user, checked_in_device = p_device where id = t.id
      returning * into t;
    v_result := 'ok';
  end if;
  insert into scans (ticket_id, event_id, area_id, raw, result, device, scanned_by)
  values (t.id, coalesce(p_event_id, t.event_id), t.area_id, left(p_raw, 300), v_result, p_device, p_user);
  return jsonb_build_object(
    'result', v_result, 'ticket_no', t.ticket_no, 'holder', t.holder_name,
    'category', (select name from ticket_categories where id = t.category_id),
    'event', (select title from events where id = t.event_id),
    'addons', to_jsonb(t.addon_names), 'checked_in_at', coalesce(v_prev, t.checked_in_at)
  );
end $$;

-- Einlass rückgängig machen (z. B. versehentlich gescannt)
create or replace function public.undo_check_in(p_ticket_no text, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update tickets set checked_in_at = null, checked_in_by = null, checked_in_device = null where ticket_no = p_ticket_no;
end $$;

-- ---------------------------------------------------------------------------
-- Ticket umschreiben (Mein Konto). Erlaubt bis zum Einlassbeginn, nicht nach Check-in.
-- ---------------------------------------------------------------------------
create or replace function public.transfer_ticket(p_ticket_no text, p_new_name text, p_new_email text, p_customer_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare t public.tickets; e public.events; o public.orders;
begin
  if length(trim(coalesce(p_new_name, ''))) < 3 then raise exception 'INVALID_NAME'; end if;
  select * into t from tickets where ticket_no = p_ticket_no for update;
  if t.id is null then raise exception 'TICKET_NOT_FOUND'; end if;
  select * into o from orders where id = t.order_id;
  if o.customer_id <> p_customer_id then raise exception 'NOT_OWNER'; end if;
  select * into e from events where id = t.event_id;
  if t.status <> 'valid' or t.checked_in_at is not null then raise exception 'TICKET_NOT_TRANSFERABLE'; end if;
  if coalesce(e.doors_at, e.starts_at) < now() then raise exception 'TOO_LATE'; end if;
  insert into ticket_transfers (ticket_id, from_name, to_name, to_email, by_user)
  values (t.id, t.holder_name, trim(p_new_name), nullif(trim(p_new_email), ''), p_customer_id);
  update tickets set holder_name = trim(p_new_name) where id = t.id;
  return jsonb_build_object('ticket_no', t.ticket_no, 'holder', trim(p_new_name));
end $$;

-- ---------------------------------------------------------------------------
-- Auswertung. p_area_ids = null bedeutet alle Bereiche ("Gesamt").
-- Gutscheinverkäufe werden getrennt ausgewiesen und nicht als Ticketumsatz gezählt.
-- ---------------------------------------------------------------------------
create or replace function public.report_overview(p_area_ids uuid[], p_from timestamptz, p_to timestamptz)
returns jsonb language sql stable security definer set search_path = public as $$
  with o as (
    -- rev_cents = Leistungsumsatz ohne verkaufte Gutscheine (die zählen erst bei Einlösung)
    select orders.*, subtotal_cents - discount_cents
             - coalesce((select sum(total_cents) from order_items v where v.order_id = orders.id and v.kind = 'voucher'), 0)::int as rev_cents
      from orders
     where status = 'paid' and paid_at >= p_from and paid_at < p_to
       and (p_area_ids is null or area_id = any(p_area_ids))
  ), items as (
    select oi.* from order_items oi join o on o.id = oi.order_id
  )
  select jsonb_build_object(
    'orders',          (select count(*) from o),
    'revenue_cents',   (select coalesce(sum(rev_cents), 0) from o),
    'paid_cents',      (select coalesce(sum(total_cents), 0) from o),
    'ticket_cents',    (select coalesce(sum(total_cents), 0) from items where kind in ('ticket', 'package')),
    'addon_cents',     (select coalesce(sum(total_cents), 0) from items where kind = 'addon'),
    'voucher_sold_cents', (select coalesce(sum(total_cents), 0) from items where kind = 'voucher'),
    'voucher_redeemed_cents', (select coalesce(sum(voucher_cents), 0) from o),
    'discount_cents',  (select coalesce(sum(discount_cents), 0) from o),
    'tickets',         (select count(*) from tickets t join o on o.id = t.order_id where t.status = 'valid'),
    'new_customers',   (select count(distinct customer_id) from o where not exists (
                          select 1 from orders o2 where o2.customer_id = o.customer_id and o2.status = 'paid' and o2.paid_at < p_from)),
    'by_area',   (select coalesce(jsonb_agg(x order by x->>'name'), '[]') from (
                    select jsonb_build_object('area_id', a.id, 'name', a.name, 'accent', a.accent,
                      'revenue_cents', coalesce(sum(o.rev_cents), 0), 'orders', count(o.id)) x
                      from areas a left join o on o.area_id = a.id
                     where p_area_ids is null or a.id = any(p_area_ids)
                     group by a.id) s),
    'by_channel', (select coalesce(jsonb_agg(x order by (x->>'revenue_cents')::int desc), '[]') from (
                    select jsonb_build_object('channel', coalesce(utm_source, channel, 'direkt'),
                      'orders', count(*), 'revenue_cents', sum(rev_cents)) x
                      from o group by coalesce(utm_source, channel, 'direkt')) s),
    'by_payment', (select coalesce(jsonb_agg(x), '[]') from (
                    select jsonb_build_object('method', coalesce(payment_method, '–'), 'orders', count(*)) x
                      from o group by payment_method) s),
    'by_day',    (select coalesce(jsonb_agg(x order by x->>'day'), '[]') from (
                    select jsonb_build_object('day', to_char(paid_at at time zone 'Europe/Berlin', 'YYYY-MM-DD'),
                      'revenue_cents', sum(rev_cents), 'orders', count(*)) x
                      from o group by to_char(paid_at at time zone 'Europe/Berlin', 'YYYY-MM-DD')) s),
    'top_addons', (select coalesce(jsonb_agg(x order by (x->>'quantity')::int desc), '[]') from (
                    select jsonb_build_object('name', a.name, 'quantity', sum(i.quantity), 'revenue_cents', sum(i.total_cents)) x
                      from items i join addons a on a.id = i.addon_id where i.kind = 'addon' group by a.name) s)
  )
$$;

-- Verkaufsstand je Veranstaltung (unabhängig vom Zeitraum)
create or replace function public.report_events(p_area_ids uuid[])
returns table(event_id uuid, area_id uuid, title text, starts_at timestamptz, status public.event_status,
              capacity bigint, sold bigint, checked_in bigint, revenue_cents bigint)
language sql stable security definer set search_path = public as $$
  select e.id, e.area_id, e.title, e.starts_at, e.status,
         (select coalesce(sum(capacity), 0) from ticket_categories c where c.event_id = e.id),
         (select count(*) from tickets t where t.event_id = e.id and t.status = 'valid'),
         (select count(*) from tickets t where t.event_id = e.id and t.status = 'valid' and t.checked_in_at is not null),
         (select coalesce(sum(oi.total_cents), 0) from order_items oi join orders o on o.id = oi.order_id
           where oi.event_id = e.id and o.status = 'paid' and oi.kind <> 'voucher')
    from events e
   where p_area_ids is null or e.area_id = any(p_area_ids)
   order by e.starts_at desc
$$;

-- Einlass-Kurve in 15-Minuten-Schritten
create or replace function public.report_entry_curve(p_event_id uuid)
returns table(slot timestamptz, entries bigint)
language sql stable security definer set search_path = public as $$
  select date_bin('15 minutes', checked_in_at, timestamptz '2000-01-01'), count(*)
    from tickets where event_id = p_event_id and checked_in_at is not null and status = 'valid'
   group by 1 order by 1
$$;

-- Kundenliste je Bereich (nur Kundschaft mit bezahlten Bestellungen in diesen Bereichen)
create or replace function public.report_customers(p_area_ids uuid[], p_optin_only boolean, p_search text, p_limit int, p_offset int)
returns table(customer_id uuid, email text, first_name text, last_name text, phone text, zip text, city text, marketing_optin boolean,
              orders bigint, tickets bigint, revenue_cents bigint, first_order timestamptz, last_order timestamptz, first_source text, total_count bigint)
language sql stable security definer set search_path = public as $$
  with agg as (
    select o.customer_id, count(*) as orders, sum(o.subtotal_cents - o.discount_cents) as revenue_cents,
           min(o.paid_at) as first_order, max(o.paid_at) as last_order,
           (array_agg(coalesce(o.utm_source, o.channel) order by o.paid_at))[1] as first_source
      from orders o
     where o.status = 'paid' and (p_area_ids is null or o.area_id = any(p_area_ids))
     group by o.customer_id
  )
  select c.id, c.email, c.first_name, c.last_name, c.phone, c.zip, c.city, c.marketing_optin,
         a.orders, (select count(*) from tickets t join orders o on o.id = t.order_id
                     where o.customer_id = c.id and t.status = 'valid' and (p_area_ids is null or t.area_id = any(p_area_ids))),
         a.revenue_cents, a.first_order, a.last_order, a.first_source, count(*) over ()
    from agg a join customers c on c.id = a.customer_id
   where (not p_optin_only or c.marketing_optin)
     and (p_search is null or c.email ilike '%' || p_search || '%' or c.last_name ilike '%' || p_search || '%')
   order by a.last_order desc
   limit p_limit offset p_offset
$$;
revoke execute on function public.report_customers(uuid[], boolean, text, int, int) from public;
