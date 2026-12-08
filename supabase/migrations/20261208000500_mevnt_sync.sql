-- Paket D (08.12.2026): Veranstaltungen von BTT nach Mevnt (Künstler-/Booking-CRM) übertragen. Richtung vorerst nur BTT -> Mevnt.
alter table public.events
  add column if not exists mevnt_event_id  uuid,          -- Event in Mevnt (Zuordnung bleibt auf BTT-Seite, Mevnt wird nicht umgebaut)
  add column if not exists mevnt_synced_at timestamptz,
  add column if not exists mevnt_error     text;

-- Ortsname und Stadt, wie sie in Mevnt heißen (dort z. B. „Hudson“, „Waldbühne“, „Schierenbeck“)
alter table public.areas
  add column if not exists mevnt_location text,
  add column if not exists mevnt_city     text;
update public.areas set mevnt_location = 'Hudson', mevnt_city = 'Bremen' where slug = 'hudson-eventloft' and mevnt_location is null;
update public.areas set mevnt_location = 'Waldbühne', mevnt_city = 'Bremen' where slug = 'waldbuehne-bremen' and mevnt_location is null;
update public.areas set mevnt_location = 'Schierenbeck', mevnt_city = 'Delmenhorst' where slug in ('bremer-tor', 'bremer-tor-event') and mevnt_location is null;
