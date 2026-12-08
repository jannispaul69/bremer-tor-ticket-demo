-- Paket A (08.12.2026): Vorverkaufs-Info und abweichende Adresse für die Navigation je Veranstaltung.
alter table public.events
  add column if not exists presale_info text,      -- Freitext: Vorverkaufsstellen, Abendkasse, Hinweise
  add column if not exists address text;           -- leer = Adresse des Hauses
