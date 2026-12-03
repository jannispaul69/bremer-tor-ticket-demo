-- Bildergalerie je Veranstaltung
-- Fotografen laden über einen eigenen Zugang (geheimer Link je Veranstaltung) Bilder hoch. Die Bilder sind zunächst
-- "pending" und erst sichtbar, wenn die Verwaltung sie freigibt UND die Galerie der Veranstaltung veröffentlicht ist.
-- Dateien liegen im privaten Storage-Bucket "galerie" und werden über die App ausgeliefert (Prüfung der Freigabe).

alter table public.events
  add column if not exists gallery_published    boolean not null default false,
  add column if not exists gallery_published_at timestamptz,
  add column if not exists gallery_cover_id     uuid;   -- Titelbild der Galerie (photos.id), bewusst ohne Fremdschlüssel

create table public.gallery_access (
  id              uuid primary key default gen_random_uuid(),
  event_id        uuid not null references public.events(id) on delete cascade,
  area_id         uuid not null references public.areas(id),
  name            text not null,                 -- Fotograf/in oder Agentur, erscheint als Bildnachweis
  email           text,
  token           text not null unique default encode(gen_random_bytes(18), 'hex'),
  active          boolean not null default true,
  expires_at      timestamptz,
  last_used_at    timestamptz,
  created_by      uuid,
  created_at      timestamptz not null default now()
);
create index gallery_access_event_idx on public.gallery_access(event_id);

create type public.photo_status as enum ('pending', 'approved', 'rejected');

create table public.photos (
  id              uuid primary key default gen_random_uuid(),
  event_id        uuid not null references public.events(id) on delete cascade,
  area_id         uuid not null references public.areas(id),
  access_id       uuid references public.gallery_access(id) on delete set null,
  photographer    text,
  path            text not null,                 -- Pfad im Bucket "galerie" oder externe https-Adresse (Beispieldaten)
  thumb_path      text,
  width           int,
  height          int,
  bytes           int,
  original_name   text,
  status          public.photo_status not null default 'pending',
  sort            int not null default 0,
  uploaded_at     timestamptz not null default now(),
  reviewed_at     timestamptz,
  reviewed_by     uuid
);
create index photos_event_idx on public.photos(event_id, status, sort, uploaded_at);

-- Zahlen je Veranstaltung für Verwaltung und Galerie-Übersicht
create view public.gallery_stats with (security_invoker = true) as
  select e.id as event_id, e.area_id,
         count(p.*) filter (where p.status = 'pending')::int  as pending,
         count(p.*) filter (where p.status = 'approved')::int as approved,
         count(p.*) filter (where p.status = 'rejected')::int as rejected,
         max(p.uploaded_at) as last_upload
    from public.events e left join public.photos p on p.event_id = e.id
   group by e.id, e.area_id;

alter table public.gallery_access enable row level security;
alter table public.photos         enable row level security;
create policy photos_public on public.photos for select using (
  (status = 'approved' and exists (select 1 from events e where e.id = event_id and e.gallery_published))
  or public.staff_area_ok(area_id));
create policy gallery_access_staff on public.gallery_access for select using (public.staff_area_ok(area_id));

-- Privater Bucket für die Bilddateien (nur in Supabase vorhanden, im Testmodus übersprungen)
do $$ begin
  if to_regclass('storage.buckets') is not null then
    execute $q$ insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
                values ('galerie', 'galerie', false, 15728640, array['image/jpeg', 'image/png', 'image/webp'])
                on conflict (id) do nothing $q$;
  end if;
end $$;
