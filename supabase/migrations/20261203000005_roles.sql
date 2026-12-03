-- Rollen als Liste statt einer einzelnen Rolle: eine Person kann z. B. Abendkasse und Einlass sein.
-- Welche Rechte eine Rolle hat, steht im Code (src/lib/roles.ts), damit neue Rollen ohne Datenbankänderung dazukommen.
-- Die alte Spalte "role" bleibt vorerst stehen (wird nicht mehr gelesen).
alter table public.staff add column if not exists roles text[] not null default '{}';
update public.staff set roles = array[role::text] where cardinality(roles) = 0 and role is not null;
alter table public.staff alter column role drop not null;
alter table public.staff alter column role drop default;

create or replace function public.staff_area_ok(p_area uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff s where s.user_id = auth.uid()
                  and ('admin' = any(s.roles) or cardinality(s.area_ids) = 0 or p_area = any(s.area_ids)))
$$;
