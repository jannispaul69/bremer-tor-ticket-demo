-- Nur für den Testmodus: ausgedachte Bestellungen, Gutscheine, Einlässe und Anfragen, damit die Verwaltung etwas zeigt.
insert into auth.users(id,email) values ('22222222-2222-4222-8222-222222222222','jannis@bremer-tor.de');
insert into staff(user_id,name,role) values ('22222222-2222-4222-8222-222222222222','Jannis','admin');
-- Waldbühne Beispiel
insert into events (id, area_id, slug, title, subtitle, description, category, image_url, venue, city, starts_at, doors_at, status)
values ('e0000000-0000-4000-8000-000000000008','a0000000-0000-4000-8000-000000000006','sommerkonzert-waldbuehne-2027','Sommerkonzert im Bürgerpark','Open Air unter Bäumen','Beispielveranstaltung.','Konzert',
 'https://images.pexels.com/photos/1190298/pexels-photo-1190298.jpeg?auto=compress&cs=tinysrgb&w=1600','Waldbühne Bremen','Bremen','2027-06-26 19:00+02','2027-06-26 18:00+02','published');
insert into ticket_categories (event_id,name,price_cents,capacity,sort) values ('e0000000-0000-4000-8000-000000000008','Stehplatz',3500,1200,1),('e0000000-0000-4000-8000-000000000008','Sitzplatz',4900,400,2);
insert into ticket_categories (event_id,name,price_cents,capacity,sort) values ('e0000000-0000-4000-8000-000000000005','VIP-Lounge',5900,40,3);
-- Beispielverkäufe
do $$
declare i int; r jsonb; cats uuid[]; c uuid; src text; fn text[] := array['Lena','Jonas','Mia','Finn','Lea','Paul','Hannah','Luca','Emma','Ben','Sophie','Elias','Marie','Noah'];
 ln text[] := array['Müller','Schmidt','Meyer','Wagner','Becker','Hoffmann','Behrens','Kruse','Ehlers','Lange','Timm','Rohde'];
 srcs text[] := array['instagram','facebook','google','newsletter',null,'tiktok'];
 addon uuid; ev uuid;
begin
  select array_agg(tc.id) into cats from ticket_categories tc join events e on e.id=tc.event_id join areas a on a.id=e.area_id where a.active;
  for i in 1..140 loop
    c := cats[1+floor(random()*array_length(cats,1))::int];
    src := srcs[1+floor(random()*6)::int];
    select event_id into ev from ticket_categories where id=c;
    select ad.id into addon from addons ad join events e on e.area_id=ad.area_id where e.id=ev order by random() limit 1;
    begin
    r := create_order(jsonb_build_object('customer', jsonb_build_object('email','kunde'||i||'@beispiel-mail.de','first_name',fn[1+floor(random()*14)::int],'last_name',ln[1+floor(random()*12)::int],'zip','2'||(7000+floor(random()*2000))::int,'city',(array['Bremen','Delmenhorst','Stuhr','Oldenburg'])[1+floor(random()*4)::int],'marketing_optin',random()<.6),
      'items', jsonb_build_array(jsonb_build_object('type','ticket','category_id',c,'quantity',1+floor(random()*4)::int))
        || case when addon is not null and random()<.4 then jsonb_build_array(jsonb_build_object('type','addon','addon_id',addon,'event_id',ev,'quantity',1)) else '[]'::jsonb end,
      'utm', case when src is null then '{}'::jsonb else jsonb_build_object('source',src) end, 'channel', case when src is null then 'Direkt' end));
    perform finalize_order((r->>'order_id')::uuid,'test',(array['PayPal','Kreditkarte','Klarna','Apple Pay'])[1+floor(random()*4)::int],'x');
    update orders set paid_at = now() - (random()*28 || ' days')::interval, created_at = paid_at where id=(r->>'order_id')::uuid;
    exception when others then null; -- z. B. Kategorie ausverkauft: Beispielbestellung überspringen
    end;
  end loop;
  -- Gutscheine
  for i in 1..6 loop
    r := create_order(jsonb_build_object('customer',jsonb_build_object('email','gutschein'||i||'@beispiel-mail.de','first_name','Gabi','last_name','Gutschein'),'items',jsonb_build_array(jsonb_build_object('type','voucher','area_id','a0000000-0000-4000-8000-000000000002','amount_cents',5000,'quantity',1))));
    perform finalize_order((r->>'order_id')::uuid,'test','PayPal','x');
  end loop;
end $$;
-- Einlass-Simulation für X-Mas Party
update tickets set checked_in_at = timestamptz '2026-12-12 20:30+01' + (random()*150 || ' minutes')::interval, checked_in_device = 'Eingang 1'
 where event_id='e0000000-0000-4000-8000-000000000003' and random() < .7;
insert into leads (area_id, occasion, preferred_date, guests, name, company, email, phone, extras, message) values
 ('a0000000-0000-4000-8000-000000000003','Weihnachtsfeier','2027-12-10',60,'Max Mustermann','Mustermann GmbH','max@beispiel-mail.de','+49 151 2345678','{Buffet,DJ}','Wir planen unsere Weihnachtsfeier mit Buffet.'),
 (null,'Geburtstag','2027-03-14',35,'Erika Musterfrau',null,'erika@beispiel-mail.de',null,'{Getränkepauschale}','50. Geburtstag');
