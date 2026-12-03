-- Hausseiten: mehr Angaben je Haus (Kontakt, Öffnungszeiten, Räume, Highlights, Anfahrt, Social Media).
-- Mehrzeilige Felder: eine Angabe je Zeile, bei Öffnungszeiten und Räumen "Bezeichnung: Text".
alter table public.areas
  add column if not exists phone text,
  add column if not exists opening_hours text,
  add column if not exists spaces text,
  add column if not exists highlights text,
  add column if not exists arrival text,
  add column if not exists instagram_url text,
  add column if not exists facebook_url text;
