-- Warenkorb über mehrere Häuser und Gutscheine, die in allen Häusern gelten (Entscheidung Jannis, 03.12.2026).
-- Ein Einkauf mit Artikeln mehrerer Häuser wird in je eine Bestellung pro Haus aufgeteilt (gleiche checkout_id),
-- damit Abrechnung, Ticketnummern und Auswertung weiter sauber je Bereich getrennt bleiben. Bezahlt wird einmal.

alter type public.item_kind add value if not exists 'shipping';

alter table public.orders add column if not exists checkout_id uuid;
create index if not exists orders_checkout_idx on public.orders (checkout_id) where checkout_id is not null;

alter table public.vouchers add column if not exists design text not null default 'classic';
alter table public.vouchers add column if not exists delivery text not null default 'email';
alter table public.vouchers add column if not exists ship_to jsonb;
alter table public.vouchers add column if not exists shipped_at timestamptz;
do $$ begin
  alter table public.vouchers add constraint vouchers_delivery_chk check (delivery in ('email', 'print', 'post'));
exception when duplicate_object then null; end $$;
comment on column public.vouchers.area_id is 'Haus, das den Gutschein verkauft hat (Abrechnung). Eingelöst werden kann er in allen Häusern.';

-- Porto für Gutscheinkarten per Post (inkl. Karte und Umschlag)
create or replace function public.voucher_shipping_cents() returns int language sql immutable as $$ select 390 $$;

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
  v_delivery   text;
  v_post       boolean := false;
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

  insert into public.orders (checkout_id, area_id, customer_id, utm_source, utm_medium, utm_campaign, utm_content, referrer, channel, consent_marketing)
  values (nullif(p->>'checkout_id', '')::uuid, v_area_id, v_customer.id, p->'utm'->>'source', p->'utm'->>'medium', p->'utm'->>'campaign', p->'utm'->>'content',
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
      v_delivery := coalesce(nullif(v_item->>'delivery', ''), 'email');
      if v_delivery not in ('email', 'print', 'post') then raise exception 'INVALID_VOUCHER_DELIVERY'; end if;
      if v_delivery = 'post' then
        if coalesce(trim(v_item->'ship_to'->>'name'), '') = '' or coalesce(trim(v_item->'ship_to'->>'street'), '') = ''
           or coalesce(trim(v_item->'ship_to'->>'zip'), '') = '' or coalesce(trim(v_item->'ship_to'->>'city'), '') = '' then
          raise exception 'SHIPPING_ADDRESS_MISSING';
        end if;
        v_post := true;
      end if;
      for i in 1..v_qty loop
        insert into vouchers (code, area_id, initial_cents, balance_cents, status, recipient_name, message, order_id, design, delivery, ship_to)
        values ('GS-' || public.gen_code(4) || '-' || public.gen_code(4),
                v_area_id, v_amount, v_amount, 'pending', left(v_item->>'recipient_name', 80), left(v_item->>'message', 300), v_order.id,
                coalesce(nullif(left(v_item->>'design', 30), ''), 'classic'), v_delivery,
                case when v_delivery = 'post' then v_item->'ship_to' end)
        returning id into v_new_voucher_id;
        insert into order_items (order_id, area_id, kind, voucher_id, name, quantity, unit_price_cents, total_cents)
        values (v_order.id, v_area_id, 'voucher', v_new_voucher_id, 'Wertgutschein', 1, v_amount, v_amount);
      end loop;
      v_subtotal := v_subtotal + v_amount * v_qty;
    end if;
  end loop;

  -- Versand per Post: einmal Porto je Bestellung (nicht rabattfähig)
  if v_post then
    insert into order_items (order_id, area_id, kind, name, quantity, unit_price_cents, total_cents)
    values (v_order.id, v_area_id, 'shipping', 'Versand per Post (Gutscheinkarte)', 1, public.voucher_shipping_cents(), public.voucher_shipping_cents());
    v_subtotal := v_subtotal + public.voucher_shipping_cents();
  end if;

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

  -- Wertgutschein einlösen (gilt in allen Häusern, nicht für Gutscheinkäufe)
  if nullif(trim(p->>'voucher_code'), '') is not null then
    select * into v_v from vouchers where code = upper(trim(p->>'voucher_code')) for update;
    if v_v.id is null or v_v.status <> 'active' or (v_v.expires_at is not null and v_v.expires_at < now()) then raise exception 'INVALID_VOUCHER'; end if;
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

-- Einkauf anlegen: teilt die Artikel nach Haus auf und legt je Haus eine Bestellung an (alles in einer Transaktion).
-- Rabattcodes gehören zu einem Haus und gelten nur für dessen Bestellung. Ein Wertgutschein wird der Reihe nach
-- auf die Bestellungen angerechnet, bis sein Guthaben aufgebraucht ist.
create or replace function public.create_checkout(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_checkout uuid := gen_random_uuid();
  v_area     uuid;
  v_items    jsonb;
  v_res      jsonb;
  v_out      jsonb := '[]'::jsonb;
  v_dcode    text := nullif(upper(trim(p->>'discount_code')), '');
  v_vcode    text := nullif(upper(trim(p->>'voucher_code')), '');
  v_dc_area  uuid;
  v_dc_used  boolean := false;
  v_v_first  boolean := true;
  v_ok       boolean;
  v_part     jsonb;
begin
  if jsonb_typeof(p->'items') <> 'array' or jsonb_array_length(p->'items') = 0 then raise exception 'EMPTY_CART'; end if;
  if v_dcode is not null then
    select area_id into v_dc_area from discount_codes where code = v_dcode and active limit 1;
    if v_dc_area is null then raise exception 'INVALID_DISCOUNT_CODE'; end if;
  end if;

  for v_area, v_items in
    select g.area, jsonb_agg(g.item order by g.ord)
      from (select x.item, x.ord,
                   case x.item->>'type'
                     when 'ticket'  then (select e.area_id from ticket_categories c join events e on e.id = c.event_id where c.id = (x.item->>'category_id')::uuid)
                     when 'addon'   then (select a.area_id from addons a where a.id = (x.item->>'addon_id')::uuid)
                     when 'package' then (select e.area_id from packages k join events e on e.id = k.event_id where k.id = (x.item->>'package_id')::uuid)
                     when 'voucher' then (select a.id from areas a where a.id = (x.item->>'area_id')::uuid and a.active)
                   end as area
              from jsonb_array_elements(p->'items') with ordinality as x(item, ord)) g
     group by g.area
     order by min(g.ord)
  loop
    if v_area is null then raise exception 'ITEM_NOT_FOUND'; end if;
    v_part := (p - 'discount_code' - 'voucher_code') || jsonb_build_object('items', v_items, 'checkout_id', v_checkout);
    if v_dcode is not null and v_area = v_dc_area then
      v_part := v_part || jsonb_build_object('discount_code', v_dcode); v_dc_used := true;
    end if;
    if v_vcode is not null then
      -- Beim ersten Mal immer mitgeben (create_order meldet ungültige Codes), danach nur solange Guthaben da ist
      select status = 'active' and balance_cents > 0 into v_ok from vouchers where code = v_vcode;
      if v_v_first or coalesce(v_ok, false) then v_part := v_part || jsonb_build_object('voucher_code', v_vcode); end if;
      v_v_first := false;
    end if;
    v_res := public.create_order(v_part);
    v_out := v_out || jsonb_build_array(v_res);
  end loop;

  if v_dcode is not null and not v_dc_used then raise exception 'INVALID_DISCOUNT_CODE'; end if;
  return jsonb_build_object('checkout_id', v_checkout, 'orders', v_out);
end $$;

revoke execute on function public.create_order(jsonb) from public, anon, authenticated;
grant execute on function public.create_order(jsonb) to service_role;
revoke execute on function public.create_checkout(jsonb) from public, anon, authenticated;
grant execute on function public.create_checkout(jsonb) to service_role;
