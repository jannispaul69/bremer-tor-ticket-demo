import Link from "next/link";
import { notFound } from "next/navigation";
import { canArea, requirePerm } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { EventFields } from "@/components/admin/EventForm";
import { eur, int } from "@/lib/format";
import type { Addon, Category, EventRow, Package } from "@/lib/types";
import { duplicateEvent, saveEvent, setStatus, upsertCategory, upsertPackage } from "../actions";

const euroInput = (c: number) => (c / 100).toFixed(2).replace(".", ",");

export default async function EditEvent({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ gespeichert?: string; neu?: string }> }) {
  const staff = await requirePerm("events");
  const { id } = await params; const sp = await searchParams;
  const db = adminDb();
  const { data: ev } = await db.from("events").select("*, areas(name, slug)").eq("id", id).maybeSingle();
  if (!ev || !canArea(staff, ev.area_id)) notFound();
  const e = ev as EventRow & { areas: { name: string; slug: string } };
  const [{ data: cats }, { data: pkgs }, { data: addons }, { data: avail }] = await Promise.all([
    db.from("ticket_categories").select("*").eq("event_id", id).order("sort"),
    db.from("packages").select("*").eq("event_id", id).order("sort"),
    db.from("addons").select("*").eq("area_id", e.area_id).order("sort"),
    db.rpc("category_availability", { p_event_id: id }),
  ]);
  const { data: sold } = await db.from("tickets").select("category_id").eq("event_id", id).eq("status", "valid");
  const soldBy = (sold ?? []).reduce<Record<string, number>>((m, t) => ((m[t.category_id] = (m[t.category_id] || 0) + 1), m), {});
  const availBy = Object.fromEntries(((avail ?? []) as { category_id: string; available: number }[]).map((a) => [a.category_id, a.available]));

  return (
    <>
      <div className="row between">
        <div><div className="label">{e.areas.name}</div><h1>{e.title}</h1></div>
        <div className="row">
          {e.status !== "draft" && <Link className="btn" href={`/veranstaltung/${e.slug}`} target="_blank">Im Shop ansehen</Link>}
          <Link className="btn" href={`/admin/einlass?event=${e.id}`}>Einlass</Link>
          <form action={duplicateEvent}><input type="hidden" name="id" value={e.id} /><button className="btn">Duplizieren</button></form>
        </div>
      </div>
      {sp.gespeichert && <div className="notice ok">Gespeichert.</div>}
      {sp.neu && <div className="notice">Angelegt als Entwurf. Prüfen, Kategorien ergänzen und dann „Verkauf starten“.</div>}

      <div className="card pad row between">
        <div className="row"><span className="label">Status</span><b>{({ draft: "Entwurf (nicht sichtbar)", published: "Im Verkauf", cancelled: "Abgesagt" } as Record<string, string>)[e.status]}</b></div>
        <div className="row">
          {e.status !== "published" && <form action={setStatus}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="status" value="published" /><button className="btn pri">Verkauf starten</button></form>}
          {e.status === "published" && <form action={setStatus}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="status" value="draft" /><button className="btn">Verkauf pausieren</button></form>}
          {e.status !== "cancelled" && <form action={setStatus}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="status" value="cancelled" /><button className="btn danger">Absagen</button></form>}
        </div>
      </div>

      <section className="card pad stack">
        <h3>Ticketkategorien</h3>
        <div className="tbl-wrap"><table>
          <thead><tr><th>Name</th><th>Beschreibung</th><th className="r">Preis €</th><th className="r">Kontingent</th><th className="r">Verkauft</th><th className="r">Frei</th><th>Aktiv</th><th></th></tr></thead>
          <tbody>
            {((cats ?? []) as Category[]).map((c) => (
              <tr key={c.id}>
                <td colSpan={8} style={{ padding: 0 }}>
                  <form action={upsertCategory} className="row catrow" style={{ padding: "8px 12px", flexWrap: "nowrap" }}>
                    <input type="hidden" name="id" value={c.id} /><input type="hidden" name="event_id" value={e.id} /><input type="hidden" name="sort" value={c.sort} />
                    <label className="cf wide"><span>Name</span><input name="name" defaultValue={c.name} style={{ minWidth: 180 }} /></label>
                    <label className="cf wide"><span>Beschreibung</span><input name="description" defaultValue={c.description ?? ""} style={{ minWidth: 180 }} /></label>
                    <label className="cf"><span>Preis €</span><input name="price" inputMode="decimal" defaultValue={euroInput(c.price_cents)} style={{ width: 90, textAlign: "right" }} /></label>
                    <label className="cf"><span>Kontingent</span><input name="capacity" type="number" defaultValue={c.capacity} style={{ width: 90, textAlign: "right" }} /></label>
                    <span className="cf num" style={{ width: 60, textAlign: "right" }}><span>Verkauft</span>{int(soldBy[c.id] || 0)}</span>
                    <span className="cf num" style={{ width: 60, textAlign: "right" }}><span>Frei</span>{int(availBy[c.id] ?? 0)}</span>
                    <label className="cf check"><input type="checkbox" name="active" defaultChecked={c.active} aria-label="aktiv" /><span>Aktiv</span></label>
                    <button className="btn sm">Speichern</button>
                  </form>
                </td>
              </tr>
            ))}
            <tr><td colSpan={8} style={{ padding: 0 }}>
              <form action={upsertCategory} className="row catrow" style={{ padding: "8px 12px", flexWrap: "nowrap" }}>
                <input type="hidden" name="event_id" value={e.id} /><input type="hidden" name="sort" value={(cats?.length ?? 0) + 1} />
                <input className="wide" name="name" placeholder="Neue Kategorie, z. B. VIP" required style={{ minWidth: 180 }} />
                <input className="wide" name="description" placeholder="Beschreibung" style={{ minWidth: 180 }} />
                <input name="price" inputMode="decimal" placeholder="Preis €" required style={{ width: 90 }} />
                <input name="capacity" type="number" placeholder="Anzahl" required style={{ width: 90 }} />
                <button className="btn sm pri">Hinzufügen</button>
              </form>
            </td></tr>
          </tbody>
        </table></div>
        <p className="dim" style={{ fontSize: ".8rem" }}>Kategorien mit Verkäufen nicht löschen, sondern deaktivieren. „Frei“ zieht auch offene Reservierungen ab (20 Minuten).</p>
      </section>

      <section className="card pad stack">
        <h3>Pakete</h3>
        {((pkgs ?? []) as Package[]).map((p) => <PackageForm key={p.id} p={p} eventId={e.id} cats={(cats ?? []) as Category[]} addons={(addons ?? []) as Addon[]} />)}
        <details><summary className="btn sm" style={{ listStyle: "none", display: "inline-flex" }}>Paket hinzufügen</summary>
          <div style={{ marginTop: 12 }}><PackageForm eventId={e.id} cats={(cats ?? []) as Category[]} addons={(addons ?? []) as Addon[]} /></div>
        </details>
        <p className="dim" style={{ fontSize: ".8rem" }}>Extras (Garderobe, Getränkemarken …) gelten für alle Veranstaltungen des Bereichs und werden unter <Link href={`/admin/extras?bereich=${e.areas.slug}`}>Extras</Link> gepflegt.</p>
      </section>

      <form action={saveEvent} className="card pad stack">
        <h3>Angaben</h3>
        <input type="hidden" name="id" value={e.id} />
        <EventFields e={e} />
        <button className="btn pri" style={{ alignSelf: "flex-start" }}>Speichern</button>
      </form>
    </>
  );
}

function PackageForm({ p, eventId, cats, addons }: { p?: Package; eventId: string; cats: Category[]; addons: Addon[] }) {
  return (
    <form action={upsertPackage} className="stack" style={{ borderTop: p ? "1px solid var(--line)" : undefined, paddingTop: p ? 12 : 0 }}>
      {p && <input type="hidden" name="id" value={p.id} />}
      <input type="hidden" name="event_id" value={eventId} />
      <div className="grid3">
        <label className="field"><span>Name</span><input name="name" defaultValue={p?.name} required placeholder="Firmen-Paket für 8" /></label>
        <label className="field"><span>Kategorie der Tickets</span><select name="category_id" defaultValue={p?.category_id}>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <div className="grid2">
          <label className="field"><span>Tickets</span><input type="number" name="ticket_count" min={1} defaultValue={p?.ticket_count ?? 4} /></label>
          <label className="field"><span>Preis €</span><input name="price" defaultValue={p ? euroInput(p.price_cents) : ""} required /></label>
        </div>
      </div>
      <label className="field"><span>Beschreibung</span><input name="description" defaultValue={p?.description ?? ""} /></label>
      <div className="row" style={{ gap: 14 }}>
        <span className="label">Enthält</span>
        {addons.map((a) => <label key={a.id} className="check"><input type="checkbox" name="addon_ids" value={a.id} defaultChecked={p?.included_addon_ids.includes(a.id)} /> {a.name}</label>)}
        <label className="check"><input type="checkbox" name="active" defaultChecked={p ? p.active : true} /> aktiv</label>
      </div>
      <div className="row"><button className="btn sm pri">{p ? "Speichern" : "Paket anlegen"}</button>{p && <span className="dim">Preis je Ticket: {eur(Math.round(p.price_cents / p.ticket_count))}</span>}</div>
    </form>
  );
}
