-- Startseite als zentrale Anlaufstelle: jedes Haus bekommt Website-Link, Titelbild und Kurztext.
alter table public.areas
  add column if not exists website_url text,
  add column if not exists hero_image_url text,
  add column if not exists about text,
  add column if not exists address text;
