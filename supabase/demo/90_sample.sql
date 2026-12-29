-- Nur für den Testmodus: ausgedachte Bestellungen, Gutscheine, Einlässe und Anfragen, damit die Verwaltung etwas zeigt.
-- Abgelaufene Beispieltermine um volle Jahre (52 Wochen, gleicher Wochentag) nach vorn schieben, sonst startet der Testmodus nicht (SALES_ENDED)
update events e set starts_at = e.starts_at + x.d, doors_at = e.doors_at + x.d, ends_at = e.ends_at + x.d
  from (select id, ceil(extract(epoch from now() + interval '7 days' - starts_at) / 86400 / 364) * interval '364 days' as d from events where starts_at < now() + interval '7 days') x
 where x.id = e.id;
insert into auth.users(id,email) values ('22222222-2222-4222-8222-222222222222','jannis@bremer-tor.de');
insert into staff(user_id,name,roles) values ('22222222-2222-4222-8222-222222222222','Jannis','{admin}');
-- Beispielzugänge für die Rollen (Testmodus: Anmeldung ohne E-Mail)
insert into auth.users(id,email) values ('22222222-2222-4222-8222-222222222223','kasse@bremer-tor.de'),('22222222-2222-4222-8222-222222222224','einlass@bremer-tor.de'),('22222222-2222-4222-8222-222222222225','kassenleitung@bremer-tor.de'),('22222222-2222-4222-8222-222222222226','vip@bremer-tor.de'),('22222222-2222-4222-8222-222222222227','tresen@bremer-tor.de');
insert into staff(user_id,name,roles,area_ids) values
 ('22222222-2222-4222-8222-222222222223','Kasse Hudson','{box_office}', array(select id from areas where slug='hudson-eventloft')),
 ('22222222-2222-4222-8222-222222222224','Einlass Team','{scanner}','{}'),
 ('22222222-2222-4222-8222-222222222225','Kassenleitung','{box_office_lead,scanner}','{}'),
 ('22222222-2222-4222-8222-222222222226','Sarah (VIP)','{vip_host}', array(select id from areas where slug='hudson-eventloft')),
 ('22222222-2222-4222-8222-222222222227','Tresen Hudson','{bar}', array(select id from areas where slug='hudson-eventloft'));
-- Waldbühne Beispiel
insert into events (id, area_id, slug, title, subtitle, description, category, image_url, venue, city, starts_at, doors_at, status)
values ('e0000000-0000-4000-8000-000000000008','a0000000-0000-4000-8000-000000000006','sommerkonzert-waldbuehne-2027','Sommerkonzert im Bürgerpark','Open Air unter Bäumen','Beispielveranstaltung.','Konzert',
 'https://images.pexels.com/photos/1190298/pexels-photo-1190298.jpeg?auto=compress&cs=tinysrgb&w=1600','Waldbühne Bremen','Bremen','2027-06-26 19:00+02','2027-06-26 18:00+02','published');
insert into ticket_categories (event_id,name,price_cents,capacity,sort) values ('e0000000-0000-4000-8000-000000000008','Stehplatz',3500,1200,1),('e0000000-0000-4000-8000-000000000008','Sitzplatz',4900,400,2);
insert into ticket_categories (event_id,name,price_cents,capacity,sort) values ('e0000000-0000-4000-8000-000000000005','VIP-Lounge',5900,40,3);
-- Für die Abendkasse: je eine Veranstaltung heute Abend (Datum wird beim Start der Testdatenbank berechnet)
insert into events (id, area_id, slug, title, subtitle, description, category, image_url, venue, city, starts_at, doors_at, ends_at, status)
select v.id::uuid, a.id, v.slug, v.title, v.sub, 'Beispielveranstaltung für die Abendkasse.', v.cat, v.img, a.name, a.city,
       (date_trunc('day', now() at time zone 'Europe/Berlin') + interval '20 hours') at time zone 'Europe/Berlin',
       (date_trunc('day', now() at time zone 'Europe/Berlin') + interval '19 hours') at time zone 'Europe/Berlin',
       (date_trunc('day', now() at time zone 'Europe/Berlin') + interval '28 hours') at time zone 'Europe/Berlin', 'published'
from (values
  ('e0000000-0000-4000-8000-0000000000a1','hudson-eventloft','heute-abend-hudson','Hudson Night (heute)','Abendkasse-Beispiel','Party','https://images.pexels.com/photos/1190298/pexels-photo-1190298.jpeg?auto=compress&cs=tinysrgb&w=1600'),
  ('e0000000-0000-4000-8000-0000000000a2','bremer-tor-event','heute-abend-bte','Comedy Abend (heute)','Abendkasse-Beispiel','Comedy','https://images.pexels.com/photos/2774556/pexels-photo-2774556.jpeg?auto=compress&cs=tinysrgb&w=1600')
) as v(id, area_slug, slug, title, sub, cat, img) join areas a on a.slug = v.area_slug;
insert into ticket_categories (event_id,name,price_cents,capacity,sort) values
 ('e0000000-0000-4000-8000-0000000000a1','Abendkasse',2000,300,1),('e0000000-0000-4000-8000-0000000000a1','Ermäßigt',1500,100,2),('e0000000-0000-4000-8000-0000000000a1','VIP-Lounge',4900,20,3),
 ('e0000000-0000-4000-8000-0000000000a2','Normal',2900,180,1),('e0000000-0000-4000-8000-0000000000a2','Ermäßigt',2400,40,2);
-- Early Bird: X-Mas Loft Party, die ersten 110 Tickets oder bis 12 Tage nach Start der Testdatenbank (zählt ins reguläre Kontingent)
update ticket_categories set capacity = 400 where event_id = 'e0000000-0000-4000-8000-000000000005' and name = 'Regulär';
update ticket_categories set name = 'Early Bird', sale_ends_at = date_trunc('hour', now()) + interval '12 days',
       early_bird_for = (select id from ticket_categories where event_id = 'e0000000-0000-4000-8000-000000000005' and name = 'Regulär'),
       description = 'Die ersten 110 Tickets zum Vorteilspreis'
 where event_id = 'e0000000-0000-4000-8000-000000000005' and name = 'Early Bird';
-- Silvester: Early Bird nur zeitbasiert (bis 7 Tage nach Start der Testdatenbank) für „Ab 22 Uhr“
insert into ticket_categories (event_id, name, description, price_cents, capacity, sort, sale_ends_at, early_bird_for)
select event_id, 'Early Bird · ' || name, 'Vorteilspreis für Schnellentschlossene', 5490, capacity, sort, date_trunc('hour', now()) + interval '7 days', id
  from ticket_categories where event_id = 'e0000000-0000-4000-8000-000000000001' and name = 'Ab 22 Uhr inkl. Getränke';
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

-- Bildergalerie: drei vergangene Veranstaltungen (zwei Galerien online, eine wartet auf Freigabe). Fotos: Pexels.
insert into events (id, area_id, slug, title, subtitle, description, category, image_url, venue, city, starts_at, doors_at, status, min_age, gallery_published, gallery_published_at) values
 ('e0000000-0000-4000-8000-000000000009','a0000000-0000-4000-8000-000000000003','halloween-loft-party-2026','Halloween Loft Party','Kostüme, Nebel und DJ über den Dächern','Beispielveranstaltung.','Party','https://images.pexels.com/photos/2311713/pexels-photo-2311713.jpeg?auto=compress&cs=tinysrgb&w=1600','Hudson Eventloft','Bremen','2026-10-31 22:00+01','2026-10-31 21:30+01','published',18,true,'2026-11-02 12:00+01'),
 ('e0000000-0000-4000-8000-000000000010','a0000000-0000-4000-8000-000000000006','sommernacht-open-air-2026','Sommernacht Open Air','Live-Musik im Bürgerpark','Beispielveranstaltung.','Konzert','https://images.pexels.com/photos/1190298/pexels-photo-1190298.jpeg?auto=compress&cs=tinysrgb&w=1600','Waldbühne Bremen','Bremen','2026-08-22 19:00+02','2026-08-22 18:00+02','published',null,true,'2026-08-25 10:00+02'),
 ('e0000000-0000-4000-8000-000000000011','a0000000-0000-4000-8000-000000000001','herbstfest-2026','Herbstfest mit Buffet','Ein Abend mit Freunden und gutem Essen','Beispielveranstaltung.','Essen & Genuss','https://images.pexels.com/photos/1679825/pexels-photo-1679825.jpeg?auto=compress&cs=tinysrgb&w=1600','Bremer Tor','Delmenhorst','2026-11-14 18:00+01','2026-11-14 17:30+01','published',null,false,null);
insert into ticket_categories (event_id,name,price_cents,capacity,sort) values ('e0000000-0000-4000-8000-000000000009','Eintritt',1500,300,1),('e0000000-0000-4000-8000-000000000010','Stehplatz',2900,1500,1),('e0000000-0000-4000-8000-000000000011','Buffet & Getränke',6900,120,1);
insert into gallery_access (id, event_id, area_id, name, token, expires_at) values
 ('f0000000-0000-4000-8000-000000000001','e0000000-0000-4000-8000-000000000009','a0000000-0000-4000-8000-000000000003','Foto Lange (Beispiel)','beispiel-halloween-2026','2026-11-21 23:59+01'),
 ('f0000000-0000-4000-8000-000000000002','e0000000-0000-4000-8000-000000000010','a0000000-0000-4000-8000-000000000006','Studio Rohde (Beispiel)','beispiel-sommernacht-2026','2026-09-12 23:59+02'),
 ('f0000000-0000-4000-8000-000000000003','e0000000-0000-4000-8000-000000000011','a0000000-0000-4000-8000-000000000001','Foto Meyer (Beispiel)','beispiel-fotograf','2027-06-30 23:59+02');
insert into photos (event_id, area_id, access_id, photographer, path, thumb_path, status, sort, uploaded_at) values
 ('e0000000-0000-4000-8000-000000000009','a0000000-0000-4000-8000-000000000003','f0000000-0000-4000-8000-000000000001','Foto Lange (Beispiel)','https://images.pexels.com/photos/2240763/pexels-photo-2240763.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/2240763/pexels-photo-2240763.jpeg?auto=compress&cs=tinysrgb&w=600','approved',0,now() - interval '0 minutes'),
 ('e0000000-0000-4000-8000-000000000009','a0000000-0000-4000-8000-000000000003','f0000000-0000-4000-8000-000000000001','Foto Lange (Beispiel)','https://images.pexels.com/photos/787961/pexels-photo-787961.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/787961/pexels-photo-787961.jpeg?auto=compress&cs=tinysrgb&w=600','approved',1,now() - interval '1 minutes'),
 ('e0000000-0000-4000-8000-000000000009','a0000000-0000-4000-8000-000000000003','f0000000-0000-4000-8000-000000000001','Foto Lange (Beispiel)','https://images.pexels.com/photos/2034851/pexels-photo-2034851.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/2034851/pexels-photo-2034851.jpeg?auto=compress&cs=tinysrgb&w=600','approved',2,now() - interval '2 minutes'),
 ('e0000000-0000-4000-8000-000000000009','a0000000-0000-4000-8000-000000000003','f0000000-0000-4000-8000-000000000001','Foto Lange (Beispiel)','https://images.pexels.com/photos/1185440/pexels-photo-1185440.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/1185440/pexels-photo-1185440.jpeg?auto=compress&cs=tinysrgb&w=600','approved',3,now() - interval '3 minutes'),
 ('e0000000-0000-4000-8000-000000000009','a0000000-0000-4000-8000-000000000003','f0000000-0000-4000-8000-000000000001','Foto Lange (Beispiel)','https://images.pexels.com/photos/2311713/pexels-photo-2311713.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/2311713/pexels-photo-2311713.jpeg?auto=compress&cs=tinysrgb&w=600','approved',4,now() - interval '4 minutes'),
 ('e0000000-0000-4000-8000-000000000009','a0000000-0000-4000-8000-000000000003','f0000000-0000-4000-8000-000000000001','Foto Lange (Beispiel)','https://images.pexels.com/photos/2111015/pexels-photo-2111015.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/2111015/pexels-photo-2111015.jpeg?auto=compress&cs=tinysrgb&w=600','approved',5,now() - interval '5 minutes'),
 ('e0000000-0000-4000-8000-000000000009','a0000000-0000-4000-8000-000000000003','f0000000-0000-4000-8000-000000000001','Foto Lange (Beispiel)','https://images.pexels.com/photos/2114365/pexels-photo-2114365.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/2114365/pexels-photo-2114365.jpeg?auto=compress&cs=tinysrgb&w=600','approved',6,now() - interval '6 minutes'),
 ('e0000000-0000-4000-8000-000000000009','a0000000-0000-4000-8000-000000000003','f0000000-0000-4000-8000-000000000001','Foto Lange (Beispiel)','https://images.pexels.com/photos/1587927/pexels-photo-1587927.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/1587927/pexels-photo-1587927.jpeg?auto=compress&cs=tinysrgb&w=600','approved',7,now() - interval '7 minutes'),
 ('e0000000-0000-4000-8000-000000000009','a0000000-0000-4000-8000-000000000003','f0000000-0000-4000-8000-000000000001','Foto Lange (Beispiel)','https://images.pexels.com/photos/1652353/pexels-photo-1652353.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/1652353/pexels-photo-1652353.jpeg?auto=compress&cs=tinysrgb&w=600','approved',8,now() - interval '8 minutes'),
 ('e0000000-0000-4000-8000-000000000009','a0000000-0000-4000-8000-000000000003','f0000000-0000-4000-8000-000000000001','Foto Lange (Beispiel)','https://images.pexels.com/photos/3171815/pexels-photo-3171815.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/3171815/pexels-photo-3171815.jpeg?auto=compress&cs=tinysrgb&w=600','approved',9,now() - interval '9 minutes'),
 ('e0000000-0000-4000-8000-000000000009','a0000000-0000-4000-8000-000000000003','f0000000-0000-4000-8000-000000000001','Foto Lange (Beispiel)','https://images.pexels.com/photos/3171837/pexels-photo-3171837.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/3171837/pexels-photo-3171837.jpeg?auto=compress&cs=tinysrgb&w=600','approved',10,now() - interval '10 minutes'),
 ('e0000000-0000-4000-8000-000000000009','a0000000-0000-4000-8000-000000000003','f0000000-0000-4000-8000-000000000001','Foto Lange (Beispiel)','https://images.pexels.com/photos/1677765/pexels-photo-1677765.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/1677765/pexels-photo-1677765.jpeg?auto=compress&cs=tinysrgb&w=600','approved',11,now() - interval '11 minutes'),
 ('e0000000-0000-4000-8000-000000000009','a0000000-0000-4000-8000-000000000003','f0000000-0000-4000-8000-000000000001','Foto Lange (Beispiel)','https://images.pexels.com/photos/2608517/pexels-photo-2608517.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/2608517/pexels-photo-2608517.jpeg?auto=compress&cs=tinysrgb&w=600','approved',12,now() - interval '12 minutes'),
 ('e0000000-0000-4000-8000-000000000010','a0000000-0000-4000-8000-000000000006','f0000000-0000-4000-8000-000000000002','Studio Rohde (Beispiel)','https://images.pexels.com/photos/1190298/pexels-photo-1190298.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/1190298/pexels-photo-1190298.jpeg?auto=compress&cs=tinysrgb&w=600','approved',0,now() - interval '0 minutes'),
 ('e0000000-0000-4000-8000-000000000010','a0000000-0000-4000-8000-000000000006','f0000000-0000-4000-8000-000000000002','Studio Rohde (Beispiel)','https://images.pexels.com/photos/1047442/pexels-photo-1047442.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/1047442/pexels-photo-1047442.jpeg?auto=compress&cs=tinysrgb&w=600','approved',1,now() - interval '1 minutes'),
 ('e0000000-0000-4000-8000-000000000010','a0000000-0000-4000-8000-000000000006','f0000000-0000-4000-8000-000000000002','Studio Rohde (Beispiel)','https://images.pexels.com/photos/1105666/pexels-photo-1105666.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/1105666/pexels-photo-1105666.jpeg?auto=compress&cs=tinysrgb&w=600','approved',2,now() - interval '2 minutes'),
 ('e0000000-0000-4000-8000-000000000010','a0000000-0000-4000-8000-000000000006','f0000000-0000-4000-8000-000000000002','Studio Rohde (Beispiel)','https://images.pexels.com/photos/1190297/pexels-photo-1190297.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/1190297/pexels-photo-1190297.jpeg?auto=compress&cs=tinysrgb&w=600','approved',3,now() - interval '3 minutes'),
 ('e0000000-0000-4000-8000-000000000010','a0000000-0000-4000-8000-000000000006','f0000000-0000-4000-8000-000000000002','Studio Rohde (Beispiel)','https://images.pexels.com/photos/1306791/pexels-photo-1306791.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/1306791/pexels-photo-1306791.jpeg?auto=compress&cs=tinysrgb&w=600','approved',4,now() - interval '4 minutes'),
 ('e0000000-0000-4000-8000-000000000010','a0000000-0000-4000-8000-000000000006','f0000000-0000-4000-8000-000000000002','Studio Rohde (Beispiel)','https://images.pexels.com/photos/1540406/pexels-photo-1540406.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/1540406/pexels-photo-1540406.jpeg?auto=compress&cs=tinysrgb&w=600','approved',5,now() - interval '5 minutes'),
 ('e0000000-0000-4000-8000-000000000010','a0000000-0000-4000-8000-000000000006','f0000000-0000-4000-8000-000000000002','Studio Rohde (Beispiel)','https://images.pexels.com/photos/154147/pexels-photo-154147.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/154147/pexels-photo-154147.jpeg?auto=compress&cs=tinysrgb&w=600','approved',6,now() - interval '6 minutes'),
 ('e0000000-0000-4000-8000-000000000010','a0000000-0000-4000-8000-000000000006','f0000000-0000-4000-8000-000000000002','Studio Rohde (Beispiel)','https://images.pexels.com/photos/1763067/pexels-photo-1763067.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/1763067/pexels-photo-1763067.jpeg?auto=compress&cs=tinysrgb&w=600','approved',7,now() - interval '7 minutes'),
 ('e0000000-0000-4000-8000-000000000010','a0000000-0000-4000-8000-000000000006','f0000000-0000-4000-8000-000000000002','Studio Rohde (Beispiel)','https://images.pexels.com/photos/1763075/pexels-photo-1763075.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/1763075/pexels-photo-1763075.jpeg?auto=compress&cs=tinysrgb&w=600','approved',8,now() - interval '8 minutes'),
 ('e0000000-0000-4000-8000-000000000010','a0000000-0000-4000-8000-000000000006','f0000000-0000-4000-8000-000000000002','Studio Rohde (Beispiel)','https://images.pexels.com/photos/1983046/pexels-photo-1983046.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/1983046/pexels-photo-1983046.jpeg?auto=compress&cs=tinysrgb&w=600','approved',9,now() - interval '9 minutes'),
 ('e0000000-0000-4000-8000-000000000010','a0000000-0000-4000-8000-000000000006','f0000000-0000-4000-8000-000000000002','Studio Rohde (Beispiel)','https://images.pexels.com/photos/2263410/pexels-photo-2263410.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/2263410/pexels-photo-2263410.jpeg?auto=compress&cs=tinysrgb&w=600','approved',10,now() - interval '10 minutes'),
 ('e0000000-0000-4000-8000-000000000010','a0000000-0000-4000-8000-000000000006','f0000000-0000-4000-8000-000000000002','Studio Rohde (Beispiel)','https://images.pexels.com/photos/2263436/pexels-photo-2263436.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/2263436/pexels-photo-2263436.jpeg?auto=compress&cs=tinysrgb&w=600','approved',11,now() - interval '11 minutes'),
 ('e0000000-0000-4000-8000-000000000010','a0000000-0000-4000-8000-000000000006','f0000000-0000-4000-8000-000000000002','Studio Rohde (Beispiel)','https://images.pexels.com/photos/2747449/pexels-photo-2747449.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/2747449/pexels-photo-2747449.jpeg?auto=compress&cs=tinysrgb&w=600','approved',12,now() - interval '12 minutes'),
 ('e0000000-0000-4000-8000-000000000010','a0000000-0000-4000-8000-000000000006','f0000000-0000-4000-8000-000000000002','Studio Rohde (Beispiel)','https://images.pexels.com/photos/976866/pexels-photo-976866.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/976866/pexels-photo-976866.jpeg?auto=compress&cs=tinysrgb&w=600','approved',13,now() - interval '13 minutes'),
 ('e0000000-0000-4000-8000-000000000010','a0000000-0000-4000-8000-000000000006','f0000000-0000-4000-8000-000000000002','Studio Rohde (Beispiel)','https://images.pexels.com/photos/625644/pexels-photo-625644.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/625644/pexels-photo-625644.jpeg?auto=compress&cs=tinysrgb&w=600','approved',14,now() - interval '14 minutes'),
 ('e0000000-0000-4000-8000-000000000010','a0000000-0000-4000-8000-000000000006','f0000000-0000-4000-8000-000000000002','Studio Rohde (Beispiel)','https://images.pexels.com/photos/2342400/pexels-photo-2342400.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/2342400/pexels-photo-2342400.jpeg?auto=compress&cs=tinysrgb&w=600','approved',15,now() - interval '15 minutes'),
 ('e0000000-0000-4000-8000-000000000011','a0000000-0000-4000-8000-000000000001','f0000000-0000-4000-8000-000000000003','Foto Meyer (Beispiel)','https://images.pexels.com/photos/1679825/pexels-photo-1679825.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/1679825/pexels-photo-1679825.jpeg?auto=compress&cs=tinysrgb&w=600','pending',0,now() - interval '0 minutes'),
 ('e0000000-0000-4000-8000-000000000011','a0000000-0000-4000-8000-000000000001','f0000000-0000-4000-8000-000000000003','Foto Meyer (Beispiel)','https://images.pexels.com/photos/1267320/pexels-photo-1267320.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/1267320/pexels-photo-1267320.jpeg?auto=compress&cs=tinysrgb&w=600','pending',1,now() - interval '1 minutes'),
 ('e0000000-0000-4000-8000-000000000011','a0000000-0000-4000-8000-000000000001','f0000000-0000-4000-8000-000000000003','Foto Meyer (Beispiel)','https://images.pexels.com/photos/2306281/pexels-photo-2306281.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/2306281/pexels-photo-2306281.jpeg?auto=compress&cs=tinysrgb&w=600','pending',2,now() - interval '2 minutes'),
 ('e0000000-0000-4000-8000-000000000011','a0000000-0000-4000-8000-000000000001','f0000000-0000-4000-8000-000000000003','Foto Meyer (Beispiel)','https://images.pexels.com/photos/274192/pexels-photo-274192.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/274192/pexels-photo-274192.jpeg?auto=compress&cs=tinysrgb&w=600','pending',3,now() - interval '3 minutes'),
 ('e0000000-0000-4000-8000-000000000011','a0000000-0000-4000-8000-000000000001','f0000000-0000-4000-8000-000000000003','Foto Meyer (Beispiel)','https://images.pexels.com/photos/2417726/pexels-photo-2417726.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/2417726/pexels-photo-2417726.jpeg?auto=compress&cs=tinysrgb&w=600','pending',4,now() - interval '4 minutes'),
 ('e0000000-0000-4000-8000-000000000011','a0000000-0000-4000-8000-000000000001','f0000000-0000-4000-8000-000000000003','Foto Meyer (Beispiel)','https://images.pexels.com/photos/14822892/pexels-photo-14822892.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/14822892/pexels-photo-14822892.jpeg?auto=compress&cs=tinysrgb&w=600','pending',5,now() - interval '5 minutes'),
 ('e0000000-0000-4000-8000-000000000011','a0000000-0000-4000-8000-000000000001','f0000000-0000-4000-8000-000000000003','Foto Meyer (Beispiel)','https://images.pexels.com/photos/1699161/pexels-photo-1699161.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/1699161/pexels-photo-1699161.jpeg?auto=compress&cs=tinysrgb&w=600','pending',6,now() - interval '6 minutes'),
 ('e0000000-0000-4000-8000-000000000011','a0000000-0000-4000-8000-000000000001','f0000000-0000-4000-8000-000000000003','Foto Meyer (Beispiel)','https://images.pexels.com/photos/2034854/pexels-photo-2034854.jpeg?auto=compress&cs=tinysrgb&w=1800','https://images.pexels.com/photos/2034854/pexels-photo-2034854.jpeg?auto=compress&cs=tinysrgb&w=600','pending',7,now() - interval '7 minutes');

-- VIP-Service: Ecken und Tische im Hudson Eventloft und bei Bremer Tor Event, Karte für die Weihnachtsparty (jetzt offen, zum Ausprobieren).
insert into vip_zones (id, area_id, name, note, sort) values
 ('d1000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000003','VIP-Lounge Empore','Treppe rechts neben der Bar',1),
 ('d1000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000003','VIP-Ecke Fensterfront','Hinten links, Blick auf den Hafen',2),
 ('d1000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000001','VIP-Bereich Bühne',null,1);
insert into vip_tables (zone_id, area_id, label, seats, token, sort)
 select 'd1000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000003','Tisch '||n, 6, 'demo-hudson-'||lpad(n::text,2,'0'), n from generate_series(1,6) n;
insert into vip_tables (zone_id, area_id, label, seats, token, sort)
 select 'd1000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000003','Tisch '||n, 8, 'demo-hudson-'||lpad(n::text,2,'0'), n from generate_series(7,9) n;
insert into vip_tables (zone_id, area_id, label, seats, token, sort)
 select 'd1000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000001','Tisch '||n, 6, 'demo-bte-'||lpad(n::text,2,'0'), n from generate_series(1,4) n;
update events set vip_mode = 'open' where id = 'e0000000-0000-4000-8000-000000000005';
update events set vip_mode = 'auto' where id = 'e0000000-0000-4000-8000-000000000003';
insert into vip_menu_items (event_id, area_id, category, name, description, price_cents, sort, zone_ids) values
 ('e0000000-0000-4000-8000-000000000005','a0000000-0000-4000-8000-000000000003','Champagner','Moët & Chandon Brut Impérial','0,75 l, im Kühler mit Gläsern',11900,1,'{}'),
 ('e0000000-0000-4000-8000-000000000005','a0000000-0000-4000-8000-000000000003','Champagner','Veuve Clicquot Rosé','0,75 l, im Kühler mit Gläsern',14900,2,'{}'),
 ('e0000000-0000-4000-8000-000000000005','a0000000-0000-4000-8000-000000000003','Champagner','Dom Pérignon Vintage','0,75 l, mit Wunderkerze',34900,3,'{d1000000-0000-4000-8000-000000000001}'),
 ('e0000000-0000-4000-8000-000000000005','a0000000-0000-4000-8000-000000000003','Flaschen','Grey Goose Vodka','0,7 l mit 4 Fillern nach Wahl',18900,10,'{}'),
 ('e0000000-0000-4000-8000-000000000005','a0000000-0000-4000-8000-000000000003','Flaschen','Hendrick''s Gin','0,7 l mit 4 Tonic',16900,11,'{}'),
 ('e0000000-0000-4000-8000-000000000005','a0000000-0000-4000-8000-000000000003','Longdrinks','Gin Tonic',null,1200,20,'{}'),
 ('e0000000-0000-4000-8000-000000000005','a0000000-0000-4000-8000-000000000003','Longdrinks','Aperol Spritz',null,1000,21,'{}'),
 ('e0000000-0000-4000-8000-000000000005','a0000000-0000-4000-8000-000000000003','Alkoholfrei','Wasser 0,75 l','still oder sprudelnd',700,30,'{}'),
 ('e0000000-0000-4000-8000-000000000005','a0000000-0000-4000-8000-000000000003','Alkoholfrei','Red Bull',null,500,31,'{}'),
 ('e0000000-0000-4000-8000-000000000005','a0000000-0000-4000-8000-000000000003','Extras','Eiskübel nachfüllen',null,0,40,'{}'),
 ('e0000000-0000-4000-8000-000000000005','a0000000-0000-4000-8000-000000000003','Extras','Frische Gläser',null,0,41,'{}');
insert into vip_menu_items (event_id, area_id, category, name, description, price_cents, sort)
 select 'e0000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000001', category, name, description, price_cents, sort
   from vip_menu_items where event_id = 'e0000000-0000-4000-8000-000000000005' and sort < 30 and sort <> 3;
-- Ein paar Aufträge, damit die VIP-App etwas zeigt
insert into vip_requests (event_id, area_id, zone_id, table_id, kind, items, total_cents, note, status, created_at, accepted_at, accepted_name, done_at)
 select 'e0000000-0000-4000-8000-000000000005','a0000000-0000-4000-8000-000000000003', t.zone_id, t.id, x.kind, x.items::jsonb, x.total, x.note, x.status,
        now() - (x.ago || ' minutes')::interval, case when x.status <> 'new' then now() - ((x.ago - 1) || ' minutes')::interval end,
        case when x.status <> 'new' then 'Sarah (Beispiel)' end, case when x.status = 'done' then now() - ((x.ago - 4) || ' minutes')::interval end
   from (values
     ('demo-hudson-02','order','[{"name":"Moët & Chandon Brut Impérial","qty":1,"price_cents":11900},{"name":"Wasser 0,75 l","qty":2,"price_cents":700}]',13300,'Bitte 6 Gläser','new',2),
     ('demo-hudson-05','call','[]',0,null,'new',1),
     ('demo-hudson-07','order','[{"name":"Grey Goose Vodka","qty":1,"price_cents":18900}]',18900,'Filler: 2x Red Bull, 2x O-Saft','accepted',6),
     ('demo-hudson-01','order','[{"name":"Aperol Spritz","qty":4,"price_cents":1000}]',4000,null,'done',25)
   ) as x(token, kind, items, total, note, status, ago)
   join vip_tables t on t.token = x.token;
-- Newsletter: Beispiel-Empfänger (ausgedachte Adressen) und eine Aussendung
insert into newsletter_subscribers (email, first_name, area_ids, status, source, created_at, requested_at, confirmed_at)
select 'gast' || g || '@beispiel.invalid', (array['Lena','Tim','Mara','Jonas','Svenja','Ole','Kira','Finn'])[1 + g % 8],
       case g % 5 when 0 then '{}'::uuid[] else array(select id from areas where active order by sort offset (g % 4) limit 1) end,
       case when g % 11 = 0 then 'pending' when g % 13 = 0 then 'unsubscribed' else 'confirmed' end,
       (array['formular','checkout','haus'])[1 + g % 3],
       now() - (g || ' days')::interval, now() - (g || ' days')::interval,
       case when g % 11 <> 0 then now() - (g || ' days')::interval + interval '5 minutes' end
from generate_series(1, 64) g;
insert into newsletter_campaigns (area_id, subject, body, recipients, created_by_name, created_at, sent_at)
select id, 'Die nächsten Partys im Hudson', 'Beispiel-Aussendung aus der Testversion.', 18, 'Jannis', now() - interval '6 days', now() - interval '6 days'
from areas where slug = 'hudson-eventloft';

-- Warteliste: Kohlfahrt ist ausverkauft, fünf Personen warten
update ticket_categories set capacity = greatest(category_taken(id), 1) where event_id = 'e0000000-0000-4000-8000-000000000004';
insert into waitlist (event_id, area_id, email, name, quantity, created_at) values
 ('e0000000-0000-4000-8000-000000000004','a0000000-0000-4000-8000-000000000001','warte1@beispiel-mail.de','Lena Kruse',2, now() - interval '3 days'),
 ('e0000000-0000-4000-8000-000000000004','a0000000-0000-4000-8000-000000000001','warte2@beispiel-mail.de','Jonas Timm',4, now() - interval '2 days'),
 ('e0000000-0000-4000-8000-000000000004','a0000000-0000-4000-8000-000000000001','warte3@beispiel-mail.de','Mia Becker',1, now() - interval '30 hours'),
 ('e0000000-0000-4000-8000-000000000004','a0000000-0000-4000-8000-000000000001','warte4@beispiel-mail.de','Finn Lange',2, now() - interval '5 hours'),
 ('e0000000-0000-4000-8000-000000000004','a0000000-0000-4000-8000-000000000001','warte5@beispiel-mail.de','Hannah Rohde',3, now() - interval '1 hour');

-- Tischreservierung: Hudson (X-Mas Loft Party) und Bremer Tor Event (X-Mas Party)
update vip_tables set min_spend_cents = 30000, deposit_cents = 10000, description = 'Lounge-Sofa mit Blick auf die Tanzfläche'
 where zone_id = 'd1000000-0000-4000-8000-000000000001';
update vip_tables set min_spend_cents = 50000, deposit_cents = 15000, description = 'Großer Tisch an der Fensterfront, Blick auf den Hafen'
 where zone_id = 'd1000000-0000-4000-8000-000000000002';
update vip_tables set min_spend_cents = 25000, deposit_cents = 5000 where zone_id = 'd1000000-0000-4000-8000-000000000003';
update events set table_booking = true where id in ('e0000000-0000-4000-8000-000000000005','e0000000-0000-4000-8000-000000000003');
-- Tisch 1 bei der X-Mas Party nur auf Anfrage (nicht online buchbar)
insert into event_table_offers (event_id, table_id, min_spend_cents, deposit_cents, active)
select 'e0000000-0000-4000-8000-000000000003', id, 25000, 5000, false from vip_tables where token = 'demo-bte-01';
do $$
declare r jsonb;
begin
  r := create_table_order(jsonb_build_object('event_id','e0000000-0000-4000-8000-000000000005','table_id',(select id from vip_tables where token='demo-hudson-02'),
        'guests',6,'note','Geburtstag, bitte Wunderkerze um Mitternacht',
        'customer',jsonb_build_object('email','tisch1@beispiel-mail.de','first_name','Paul','last_name','Ehlers','phone','+49 160 1112233')));
  perform finalize_order((r->>'order_id')::uuid,'test','PayPal','x');
  r := create_table_order(jsonb_build_object('event_id','e0000000-0000-4000-8000-000000000005','table_id',(select id from vip_tables where token='demo-hudson-07'),
        'guests',8,'customer',jsonb_build_object('email','tisch2@beispiel-mail.de','first_name','Marie','last_name','Wagner')));
  perform finalize_order((r->>'order_id')::uuid,'test','Kreditkarte','x');
end $$;
insert into table_reservations (event_id, area_id, table_id, name, phone, guests, min_spend_cents, deposit_cents, status, source, internal_note, confirmed_at)
select 'e0000000-0000-4000-8000-000000000005', area_id, id, 'Firma Nordlicht GmbH', '+49 421 555123', 5, 30000, 0, 'confirmed', 'manual', 'telefonisch, zahlt vor Ort', now()
  from vip_tables where token = 'demo-hudson-04';

-- Ticket-Designs der Beispiel-Events (wie in 20261203001000_ticket_design.sql)
update public.events e set ticket_design = case
    when a.slug = 'waldbuehne-bremen' then 'openair'
    when e.category = 'Party' then 'party'
    when e.category in ('Essen & Genuss', 'Feiertage') then 'premium'
    else 'live' end
  from public.areas a where a.id = e.area_id;

-- Paket A: Beispiel für Vorverkaufs-Info
update public.events set presale_info = E'Tickets gibt es online hier im Shop und im Restaurant Bremer Tor.\nAbendkasse ab 19 Uhr, solange der Vorrat reicht (Bar und Karte).'
  where slug = 'silvester-2026';

-- Paket B: Einlöse-PIN fürs Freigetränk im Testmodus
update public.areas set drink_pin = '1234';

-- Paket C: VIP-Lounge im Hudson (Beispiel von Jannis: 800 € Mindestverzehr, Obstteller inkl.), gebucht bei der X-Mas Loft Party
insert into vip_zones (id, area_id, name, note, sort) values
  ('d1000000-0000-4000-8000-0000000000f1', 'a0000000-0000-4000-8000-000000000003', 'VIP-Lounge Empore', 'VIP-Lounge', 9);
insert into vip_tables (id, zone_id, area_id, label, seats, token, sort, kind, bookable, description, conditions, images, min_spend_cents, rent_cents, deposit_cents, booking_mode) values
  ('d2000000-0000-4000-8000-0000000000f1', 'd1000000-0000-4000-8000-0000000000f1', 'a0000000-0000-4000-8000-000000000003', 'VIP-Lounge Empore', 12, 'demo-hudson-lounge-1', 1, 'lounge', false,
   E'Eure eigene Lounge auf der Empore mit Blick auf Bühne und Tanzfläche.\nObstteller inklusive, eigener Service am Platz.',
   E'800 € Mindestverzehr für den ganzen Abend. Die Anzahlung wird angerechnet.\nEintrittskarten sind nicht enthalten. Ab 21 Jahren.',
   array['https://images.pexels.com/photos/1267320/pexels-photo-1267320.jpeg?auto=compress&cs=tinysrgb&w=1600','https://images.pexels.com/photos/1190297/pexels-photo-1190297.jpeg?auto=compress&cs=tinysrgb&w=1200','https://images.pexels.com/photos/1105666/pexels-photo-1105666.jpeg?auto=compress&cs=tinysrgb&w=1200'],
   80000, 0, 20000, 'online'),
  ('d2000000-0000-4000-8000-0000000000f2', 'd1000000-0000-4000-8000-0000000000f1', 'a0000000-0000-4000-8000-000000000003', 'Captain''s Lounge', 20, 'demo-hudson-lounge-2', 2, 'lounge', false,
   'Die große Lounge für Firmen und Geburtstage, mit eigener Bar.', 'Mindestverzehr 1.500 €, Miete 300 €. Nur auf Anfrage.',
   array['https://images.pexels.com/photos/1540406/pexels-photo-1540406.jpeg?auto=compress&cs=tinysrgb&w=1600'], 150000, 30000, 0, 'request');
insert into event_table_offers (event_id, table_id, min_spend_cents, deposit_cents, active)
  select e.id, t.id, t.min_spend_cents, t.deposit_cents, true from events e, vip_tables t
   where e.slug = 'x-mas-loft-party-2026' and t.kind = 'lounge';

-- Paket D: Ortsnamen wie in Mevnt (die Migration läuft im Testmodus vor den Beispiel-Häusern)
update public.areas set mevnt_location = 'Hudson', mevnt_city = 'Bremen' where slug = 'hudson-eventloft';
update public.areas set mevnt_location = 'Waldbühne', mevnt_city = 'Bremen' where slug = 'waldbuehne-bremen';
update public.areas set mevnt_location = 'Schierenbeck', mevnt_city = 'Delmenhorst' where slug in ('bremer-tor', 'bremer-tor-event');
