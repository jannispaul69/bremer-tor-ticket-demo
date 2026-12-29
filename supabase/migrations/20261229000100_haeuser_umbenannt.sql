-- Häuser neu aufgeteilt (Michael Eilers, 29.12.2026): das Haus in Delmenhorst heißt „Bremer Tor bei Schierenbeck“,
-- „Bremer Tor Event“ sind die Veranstaltungen an wechselnden Orten. Slugs und Ticketpräfixe bleiben, Links und Popups laufen weiter.
update public.areas set name = 'Bremer Tor bei Schierenbeck', logo_url = '/logos/bremer-tor.webp', sort = 1 where slug = 'bremer-tor';
update public.areas set tagline = 'Partys, Festivals & Catering', city = 'Bremen und umzu', address = 'Luxemburger Weg 2a, 28816 Stuhr', sort = 2,
  spaces = null, mevnt_location = null, mevnt_city = null,
  arrival = 'Unsere Veranstaltungen finden an wechselnden Orten statt. Adresse und Anfahrt stehen beim jeweiligen Termin.'
  where slug = 'bremer-tor-event';
-- Termine an anderen Orten als Schierenbeck gehören zu Bremer Tor Event; die Bremen-Olé-After-Show-Party auch (Jannis 29.12.), Ort bleibt Hudson
update public.events set area_id = (select id from public.areas where slug = 'bremer-tor-event')
  where slug in ('bassum-tanzt2night-2027-04-17', 'bremen-ole-after-show-party-2027-08-07');
update public.events set venue = 'Bremer Tor bei Schierenbeck' where venue = 'Bremer Tor Event bei Schierenbeck';
update public.events set subtitle = replace(subtitle, 'Bremer Tor Event bei Schierenbeck', 'Bremer Tor bei Schierenbeck'),
  description = replace(description, 'Bremer Tor Event bei Schierenbeck', 'Bremer Tor bei Schierenbeck')
  where subtitle like '%Bremer Tor Event bei Schierenbeck%' or description like '%Bremer Tor Event bei Schierenbeck%';
