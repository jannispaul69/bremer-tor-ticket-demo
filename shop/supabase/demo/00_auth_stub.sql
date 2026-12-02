-- Nur für den Testmodus ohne Supabase: ersetzt Supabase-Auth (Schema auth, Rollen) in der eingebauten Datenbank.
do $$ begin create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls; exception when others then null; end $$;
create schema if not exists auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text unique);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema public, auth to anon, authenticated, service_role;
