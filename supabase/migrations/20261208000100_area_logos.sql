-- Logos der Häuser (von Jannis, 08.12.2026), liegen im Shop unter public/logos/.
-- Setzt nur Bereiche, deren Logo noch leer ist oder auf die alten Website-Bilder zeigt.
update public.areas set logo_url = '/logos/bremer-tor-event.webp'
  where slug = 'bremer-tor-event' and (logo_url is null or logo_url like 'https://static.wixstatic.com/%');
update public.areas set logo_url = '/logos/hudson-eventloft.webp'
  where slug = 'hudson-eventloft' and (logo_url is null or logo_url like 'https://static.wixstatic.com/%');
update public.areas set logo_url = '/logos/waldbuehne-bremen.webp'
  where slug = 'waldbuehne-bremen' and (logo_url is null or logo_url like 'https://static.wixstatic.com/%');
