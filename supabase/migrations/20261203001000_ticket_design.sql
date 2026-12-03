-- Ticket-Design je Event (Motive in public/designs/<key>/, siehe src/lib/ticketDesigns.ts)
alter table events
  add column if not exists ticket_design text not null default 'live'
  check (ticket_design in ('live', 'party', 'premium', 'openair'));

-- Bestehende Events sinnvoll vorbelegen: Waldbühne = Open Air, Party = Party, Essen/Feiertage = Premium
update events e set ticket_design = case
    when a.slug = 'waldbuehne-bremen' then 'openair'
    when e.category = 'Party' then 'party'
    when e.category in ('Essen & Genuss', 'Feiertage') then 'premium'
    else 'live' end
  from areas a where a.id = e.area_id;
