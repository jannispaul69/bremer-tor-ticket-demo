-- Beispieldaten für Entwicklung und Abnahme. NICHT in Produktion einspielen,
-- dort werden Bereiche einmalig angelegt und Veranstaltungen über die Verwaltung gepflegt.
-- Farben, Präfixe, Firmennamen und Preise sind Annahmen aus der Demo.

insert into public.areas (id, slug, name, legal_entity, tagline, city, accent, logo_url, contact_email, ticket_prefix, sort) values
  ('a0000000-0000-4000-8000-000000000001', 'bremer-tor-event', 'Bremer Tor Event', 'Bremer Tor Gefken GmbH', 'Events & Ausflüge', 'Delmenhorst', '#E2DCCF',
   '/logos/bremer-tor-event.webp', 'info@bremer-tor.de', 'BTE', 1),
  ('a0000000-0000-4000-8000-000000000002', 'bremer-tor', 'Bremer Tor', 'Bremer Tor Gefken GmbH', 'Partys, Brunch & Feiern', 'Delmenhorst', '#C4383F',
   'https://static.wixstatic.com/media/414c6d_d6333cf8d7f54ff68405f35c9ebe5b3f~mv2.png/v1/crop/x_3,y_0,w_400,h_163/fill/w_380,h_154,al_c,q_85/Logo_BTE_Schierenbeck.png', 'info@bremer-tor.de', 'BT', 2),
  ('a0000000-0000-4000-8000-000000000003', 'hudson-eventloft', 'Hudson Eventloft', null, 'Eventloft über den Dächern Bremens', 'Bremen', '#C9A46A', '/logos/hudson-eventloft.webp', 'info@hudson-bremen.de', 'HE', 3),
  ('a0000000-0000-4000-8000-000000000004', 'seebuehne-bremen', 'Seebühne Bremen', null, 'Open-Air-Bühne am Wasser', 'Bremen', '#5FB3C8', null, null, 'SB', 4),
  ('a0000000-0000-4000-8000-000000000005', 'brinkumer-3days', 'Brinkumer 3Days', null, 'Charity-Festival in Brinkum', 'Stuhr', '#6CC08B', null, null, 'B3', 6),
  ('a0000000-0000-4000-8000-000000000006', 'waldbuehne-bremen', 'Waldbühne Bremen', null, 'Open-Air-Bühne im Bürgerpark', 'Bremen', '#7FA36B', '/logos/waldbuehne-bremen.webp', null, 'WB', 5);

-- Angaben für die Startseite (aus den Websites der Häuser, Stand 02.12.2026)
update public.areas set website_url = 'https://www.bremer-tor-event.de', address = 'Bremer Straße 327, 27751 Delmenhorst',
  about = 'Event-Service und Catering rund um Bremen seit den 1970ern: Catering, Verleih und Locations.',
  hero_image_url = 'https://static.wixstatic.com/media/414c6d_d74602903f3a47af8a73befeb1120c22~mv2.jpg' where slug = 'bremer-tor-event';
update public.areas set website_url = 'https://www.bremer-tor.de', address = 'Bremer Straße 327, 27751 Delmenhorst', tagline = 'Gastronomie mit Herz',
  about = 'Restaurant und Eventlocation im ehemaligen Gasthaus Schierenbeck: Brunch, Partys, Silvester, Hochzeiten und Firmenfeiern.',
  hero_image_url = 'https://images.pexels.com/photos/801863/pexels-photo-801863.jpeg?auto=compress&cs=tinysrgb&w=1600' where slug = 'bremer-tor';
update public.areas set website_url = 'https://www.hudson-bremen.de', address = 'Konsul-Smidt-Straße 8D, 28217 Bremen',
  about = 'Eventloft in der Überseestadt für Partys, Hochzeiten, Firmen- und Weihnachtsfeiern und Kohlfahrten.',
  hero_image_url = 'https://static.wixstatic.com/media/414c6d_9d8e10c5ca034a7e9a0eed8d22a88ce8~mv2.png' where slug = 'hudson-eventloft';
update public.areas set website_url = 'https://waldbuehne.com', about = 'Open-Air-Bühne im Bremer Bürgerpark.',
  hero_image_url = 'https://images.pexels.com/photos/16803238/pexels-photo-16803238.jpeg?auto=compress&cs=tinysrgb&w=1600' where slug = 'waldbuehne-bremen';
-- Entscheidung Jannis 02.12.2026: Seebühne Bremen und Brinkumer 3Days gehören nicht zu Bremer Tor Tickets (nur als ausgeblendete Testdaten).
update public.areas set active = false where slug in ('seebuehne-bremen', 'brinkumer-3days');

-- Veranstaltungen
insert into public.events (id, area_id, slug, title, subtitle, description, category, image_url, venue, city, starts_at, doors_at, status, min_age) values
  ('e0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002', 'silvester-2026', 'Silvester 2026', 'Die große Silvesterparty am Bremer Tor',
   'Feiert mit uns ins neue Jahr: DJ, Mitternachtsfeuerwerk und auf Wunsch Buffet ab 18 Uhr.', 'Feiertage',
   'https://images.pexels.com/photos/14935449/pexels-photo-14935449.jpeg?auto=compress&cs=tinysrgb&w=1600', 'Bremer Tor', 'Delmenhorst',
   '2026-12-31 18:00+01', '2026-12-31 17:30+01', 'published', 18),
  ('e0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000002', 'weihnachtsbrunch-2026', 'Weihnachtsbrunch', '1. Weihnachtstag',
   'Ausgiebiger Brunch mit warmen und kalten Speisen, Kaffee und Saft.', 'Essen & Genuss',
   'https://images.pexels.com/photos/20661407/pexels-photo-20661407.jpeg?auto=compress&cs=tinysrgb&w=1600', 'Bremer Tor', 'Delmenhorst',
   '2026-12-25 11:00+01', '2026-12-25 10:45+01', 'published', null),
  ('e0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001', 'x-mas-party-2026', 'X-Mas Party', 'Die Weihnachtsparty in Delmenhorst',
   'Weihnachtshits, Glühwein-Bar und DJ bis in die Nacht.', 'Party',
   'https://images.pexels.com/photos/14822892/pexels-photo-14822892.jpeg?auto=compress&cs=tinysrgb&w=1600', 'Bremer Tor', 'Delmenhorst',
   '2026-12-12 21:00+01', '2026-12-12 20:30+01', 'published', 18),
  ('e0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000001', 'kohlfahrt-januar-2027', 'Kohlfahrt im Januar', 'Mit Bollerwagen und Grünkohlessen',
   'Geführte Kohlfahrt mit Spielen unterwegs und Grünkohlessen zum Abschluss.', 'Ausflug',
   'https://images.pexels.com/photos/10555788/pexels-photo-10555788.jpeg?auto=compress&cs=tinysrgb&w=1600', 'Treffpunkt Bremer Tor', 'Delmenhorst',
   '2027-01-16 11:00+01', '2027-01-16 10:30+01', 'published', null),
  ('e0000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000003', 'x-mas-loft-party-2026', 'X-Mas Loft Party', null,
   'Weihnachtsparty im Hafenspeicher.', 'Party', 'https://images.pexels.com/photos/1677765/pexels-photo-1677765.jpeg?auto=compress&cs=tinysrgb&w=1600', 'Hudson Eventloft', 'Bremen', '2026-12-19 22:00+01', '2026-12-19 21:30+01', 'published', 18),
  ('e0000000-0000-4000-8000-000000000006', 'a0000000-0000-4000-8000-000000000004', 'opening-weekend-2027', 'Opening Weekend 2027', 'Sommerkonzerte an der Waterfront',
   'Der Auftakt der Seebühnen-Saison.', 'Konzert', null, 'Seebühne Bremen, Waterfront', 'Bremen', '2027-07-17 20:00+02', '2027-07-17 18:30+02', 'published', null),
  ('e0000000-0000-4000-8000-000000000007', 'a0000000-0000-4000-8000-000000000005', 'brinkumer-3days-2027-samstag', '3Days 2027 · Samstag: Sommer Party XXL', 'Charity-Festival mit Kickers For Help e.V.',
   'Ein Teil jedes Tickets geht an Kickers For Help e.V.', 'Festival', null, 'Festgelände Brinkum', 'Stuhr', '2027-08-14 18:00+02', '2027-08-14 17:00+02', 'published', 16);

insert into public.ticket_categories (event_id, name, price_cents, capacity, sort) values
  ('e0000000-0000-4000-8000-000000000001', 'Ab 22 Uhr inkl. Getränke', 6750, 300, 1),
  ('e0000000-0000-4000-8000-000000000001', 'Ab 18 Uhr inkl. Buffet & Getränke', 11250, 220, 2),
  ('e0000000-0000-4000-8000-000000000001', 'VIP-Tisch ab 18 Uhr (p. P.)', 13900, 24, 3),
  ('e0000000-0000-4000-8000-000000000002', 'Erwachsene', 3850, 150, 1),
  ('e0000000-0000-4000-8000-000000000002', 'Kinder bis 12 Jahre', 1950, 40, 2),
  ('e0000000-0000-4000-8000-000000000003', 'Ticket', 1900, 380, 1),
  ('e0000000-0000-4000-8000-000000000003', 'Ticket inkl. Essen', 3900, 200, 2),
  ('e0000000-0000-4000-8000-000000000003', 'VIP-Tisch', 6900, 40, 3),
  ('e0000000-0000-4000-8000-000000000004', 'Teilnahme inkl. Grünkohlessen', 4900, 120, 1),
  ('e0000000-0000-4000-8000-000000000005', 'Early Bird', 1500, 110, 1),
  ('e0000000-0000-4000-8000-000000000005', 'Regulär', 2200, 290, 2),
  ('e0000000-0000-4000-8000-000000000006', 'Stehplatz', 5900, 1800, 1),
  ('e0000000-0000-4000-8000-000000000006', 'Sitzplatz', 7900, 900, 2),
  ('e0000000-0000-4000-8000-000000000007', 'Abendticket', 1900, 900, 1),
  ('e0000000-0000-4000-8000-000000000007', 'VIP-Bereich', 4900, 80, 2);

insert into public.addons (area_id, name, description, price_cents, per_ticket, sort) values
  ('a0000000-0000-4000-8000-000000000001', 'Garderobe', 'Garderobe für den ganzen Abend', 300, true, 1),
  ('a0000000-0000-4000-8000-000000000001', 'Getränkemarken (10 Stück)', 'Günstiger als an der Bar', 2500, false, 2),
  ('a0000000-0000-4000-8000-000000000001', 'Shuttle-Bus', 'Hin- und Rückfahrt ab Delmenhorst ZOB', 800, true, 3),
  ('a0000000-0000-4000-8000-000000000002', 'Garderobe', 'Garderobe für den ganzen Abend', 300, true, 1),
  ('a0000000-0000-4000-8000-000000000002', 'Sekt-Empfang', 'Ein Glas Sekt zur Begrüßung', 600, true, 2),
  ('a0000000-0000-4000-8000-000000000002', 'Parkplatz', 'Reservierter Parkplatz direkt am Haus', 500, false, 3),
  ('a0000000-0000-4000-8000-000000000003', 'Garderobe', null, 300, true, 1),
  ('a0000000-0000-4000-8000-000000000004', 'Parkticket', null, 900, false, 1),
  ('a0000000-0000-4000-8000-000000000005', 'Spende Kickers For Help', '100 % gehen an den Verein', 500, false, 1);

insert into public.packages (event_id, category_id, name, description, price_cents, ticket_count, included_addon_ids)
select 'e0000000-0000-4000-8000-000000000003', c.id, 'Firmen-Paket für 8', '8 Tickets inkl. Essen und Getränkemarken für die ganze Gruppe', 29900, 8,
       array(select id from public.addons where area_id = 'a0000000-0000-4000-8000-000000000001' and name like 'Getränkemarken%')
  from public.ticket_categories c where c.event_id = 'e0000000-0000-4000-8000-000000000003' and c.name = 'Ticket inkl. Essen';

insert into public.discount_codes (area_id, code, percent_off, max_uses) values
  ('a0000000-0000-4000-8000-000000000002', 'SILVESTER10', 10, 100);

-- Hausseiten: Angaben von den Websites der Häuser (Stand 03.12.2026). Anfahrt steht dort nicht, daher leer (in der Verwaltung pflegbar).
update public.areas set phone = '0421 806780', contact_email = 'info@bremer-tor-event.de',
  about = 'Familienunternehmen aus dem Raum Bremen seit den 70er Jahren. Catering für 5 bis 500 Personen, Verleih und eigene Locations, mit einem individuellen Konzept für jeden Anlass.',
  opening_hours = E'Büro: Mo bis Fr 08:30 bis 15:30 Uhr',
  spaces = E'Saal: 20 bis 220 Gäste\nRestaurant: 15 bis 120 Gäste\nPartydiele: 30 bis 120 Personen',
  highlights = E'Catering für 5 bis 500 Personen\nFünf-Gänge-Menü, Buffet oder Fingerfood\nGeschirr, Gläser und Dekoration zum Leihen\nGrillbuffet aus dem Smoker\nThemenabende wie der Bayerische Abend',
  instagram_url = 'https://www.instagram.com/bremertorevent', facebook_url = 'https://www.facebook.com/bremertor'
  where slug = 'bremer-tor-event';
update public.areas set phone = '0421 806780',
  about = 'Gastronomie mit Herz in fünfter Generation: Familie Gefken führt die Gasthaus-Tradition seit 1904 fort und feiert seit April 2023 im ehemaligen Gasthaus Schierenbeck in Heidkrug Feste aller Art.',
  opening_hours = E'Büro: Mo bis Fr 08:30 bis 15:30 Uhr',
  spaces = E'Großer Saal: über zwei Etagen, bis 270 Personen an Tafeln\nKleiner Saal: bis 40 Personen\nDiele: rustikal-chic, bis 80 Personen\nRestaurant: kombinierbare Räume mit Kamin, 15 bis 120 Personen\nTerrasse: 20 bis 60 Personen, ideal für freie Trauungen',
  highlights = E'Hochzeiten, Familien- und Firmenfeiern\nFreie Trauungen auf der Terrasse\nKamin im Saal und im Restaurant\nBrunch, Partys und Silvester\nBetreuung von der Idee bis zum Abend',
  instagram_url = 'https://www.instagram.com/bremertor'
  where slug = 'bremer-tor';
update public.areas set
  about = 'Industrieller Charme und stilvolle Eleganz mitten in Bremen, über den Dächern der Überseestadt. Für Menschen, die das Besondere lieben.',
  spaces = E'Loft: Dinner, Hochzeiten, Firmen- und Weihnachtsfeiern\nClub: Partys, DJ und Ausklang\nLounge: freie Trauungen, Empfänge und kleinere Gruppen',
  highlights = E'Platz für 50 bis 500 Gäste\nDrei kombinierbare Bereiche\nHauseigenes Vollcatering\nFeiern und Tagungen\nKohlfahrten im Winter',
  instagram_url = 'https://www.instagram.com/hudson_bremen'
  where slug = 'hudson-eventloft';
update public.areas set address = 'Bürgerpark, Bremen',
  about = 'Mitten im Bremer Bürgerpark: Spaziergang mit Einkehr, sonntäglicher Frühschoppen mit Konzerten im Sommer, Jazz-Abende und Platz für private oder Firmenfeiern.',
  opening_hours = E'1. April bis 3. Oktober: Di bis Sa ab 12 Uhr, So ab 11 Uhr, Mo Ruhetag\n4. Oktober bis 31. März: Di, Do, Fr, Sa 12 bis 19 Uhr, So 11 bis 19 Uhr\nGruppen auch außerhalb der Zeiten nach Absprache',
  highlights = E'Open Air im Bürgerpark\nFrühschoppen mit Konzerten im Sommer\nJazz-Abende\nPrivat- und Firmenfeiern'
  where slug = 'waldbuehne-bremen';

-- Ergänzt 03.12.2026: Kontakt, Firma und Anfahrt (Websites, Impressum, OpenStreetMap, Deutsche Bahn). In der Verwaltung änderbar.
update public.areas set legal_entity = 'Bremer Tor Gefken GmbH',
  arrival = E'Mit der Bahn: Regio-S-Bahn RS3 (Bremen–Oldenburg) bis Bahnhof Heidkrug.\nMit dem Auto: Bremer Straße 327, 27751 Delmenhorst ins Navi eingeben.'
  where slug in ('bremer-tor', 'bremer-tor-event');
update public.areas set legal_entity = 'Bremer Tor Hudson UG (haftungsbeschränkt)', phone = '0421 8067871', contact_email = 'info@hudson-bremen.de',
  arrival = E'Im Speicher 1, oberstes Geschoss, mit Blick auf den Europahafen.\nMit dem Bus: Linien 20 und 28 bis Haltestelle „Konsul-Smidt-Straße“, dann wenige Schritte.\nMit dem Auto: Parkplätze an der Straße in der Überseestadt (Parkscheinautomat).'
  where slug = 'hudson-eventloft';
update public.areas set address = 'Parkallee, 28209 Bremen (im Bürgerpark)', phone = '0421 217415',
  arrival = E'Die Waldbühne liegt mitten im Bürgerpark, der Park ist autofrei. Das letzte Stück geht zu Fuß durch den Park (etwa 10 bis 15 Minuten).\nMit Bus und Bahn bis zum Parkrand an der Parkallee.\nParken in den Straßen rund um den Bürgerpark.'
  where slug = 'waldbuehne-bremen';

-- Stand 29.12.2026 wie in Migration 20261229000100 (die läuft vor diesen Beispieldaten)
update public.areas set name = 'Bremer Tor bei Schierenbeck', logo_url = '/logos/bremer-tor.webp', sort = 1 where slug = 'bremer-tor';
update public.areas set tagline = 'Partys, Festivals & Catering', city = 'Bremen und umzu', address = 'Luxemburger Weg 2a, 28816 Stuhr', sort = 2,
  spaces = null, mevnt_location = null, mevnt_city = null,
  arrival = 'Unsere Veranstaltungen finden an wechselnden Orten statt. Adresse und Anfahrt stehen beim jeweiligen Termin.'
  where slug = 'bremer-tor-event';
