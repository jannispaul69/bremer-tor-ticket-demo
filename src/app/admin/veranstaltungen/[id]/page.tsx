import Link from "next/link";
import { notFound } from "next/navigation";
import { canArea, requirePerm } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { EventFields } from "@/components/admin/EventForm";
import { dateTime, eur, int, toLocalInput } from "@/lib/format";
import { WAIT_STATUS, type WaitlistEntry } from "@/lib/waitlist";
import type { Addon, Category, EventRow, Package } from "@/lib/types";
import { SERIES_MODES } from "@/lib/series";
import { EventLounges } from "@/components/admin/EventLounges";
import { leaveSeries, repeatEvent } from "../actions";
import { deleteEarlyBird, duplicateEvent, saveEarlyBird, saveEvent, setStatus, upsertCategory, upsertPackage, waitlistRun, waitlistSet } from "../actions";

const euroInput = (c: number) => (c / 100).toFixed(2).replace(".", ",");

export default async function EditEvent({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ gespeichert?: string; neu?: string; eb?: string; warteliste?: string; serie?: string }> }) {
  const staff = await requirePerm("events");
  const { id } = await params; const sp = await searchParams;
  const db = adminDb();
  const { data: ev } = await db.from("events").select("*, areas(name, slug)").eq("id", id).maybeSingle();
  if (!ev || !canArea(staff, ev.area_id)) notFound();
  const e = ev as EventRow & { areas: { name: string; slug: string } };
  const [{ data: allCats }, { data: pkgs }, { data: addons }, { data: avail }, { data: wl }] = await Promise.all([
    db.from("ticket_categories").select("*").eq("event_id", id).order("sort"),
    db.from("packages").select("*").eq("event_id", id).order("sort"),
    db.from("addons").select("*").eq("area_id", e.area_id).order("sort"),
    db.rpc("category_availability", { p_event_id: id }),
    db.from("waitlist").select("*").eq("event_id", id).order("created_at"),
  ]);
  const cats = ((allCats ?? []) as Category[]).filter((c) => !c.early_bird_for);
  const ebOf = (cid: string) => ((allCats ?? []) as Category[]).find((c) => c.early_bird_for === cid);
  const waitlist = (wl ?? []) as WaitlistEntry[];
  const wlOpen = waitlist.filter((w) => w.status === "waiting" || w.status === "notified");
  const wlOrder = { notified: 0, waiting: 1, bought: 2, cancelled: 3 } as const;
  const seriesId = (e as { series_id?: string | null }).series_id ?? null;
  const [{ data: ser }, { data: serEvents }] = seriesId
    ? await Promise.all([db.from("event_series").select("label").eq("id", seriesId).maybeSingle(), db.from("events").select("id, title, starts_at, status").eq("series_id", seriesId).order("starts_at")])
    : [{ data: null }, { data: [] }];
  const series = (serEvents ?? []) as { id: string; title: string; starts_at: string; status: string }[];
  const later = series.filter((x) => x.starts_at > e.starts_at).length;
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
          <Link className="btn" href={`/admin/tische?event=${e.id}`}>Tische</Link>
          <Link className="btn" href={`/admin/newsletter?event=${e.id}#neu`}>Newsletter dazu</Link>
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
            {cats.map((c) => (
              <tr key={c.id}>
                <td colSpan={8} style={{ padding: 0 }}>
                  <form action={upsertCategory} className="row catrow" style={{ padding: "8px 12px", flexWrap: "nowrap" }}>
                    <input type="hidden" name="id" value={c.id} /><input type="hidden" name="event_id" value={e.id} /><input type="hidden" name="sort" value={c.sort} />
                    <label className="cf wide"><span>Name</span><input name="name" defaultValue={c.name} style={{ minWidth: 180 }} /></label>
                    <label className="cf wide"><span>Beschreibung</span><input name="description" defaultValue={c.description ?? ""} style={{ minWidth: 180 }} /></label>
                    <label className="cf"><span>Preis €</span><input name="price" inputMode="decimal" defaultValue={euroInput(c.price_cents)} style={{ width: 90, textAlign: "right" }} /></label>
                    <label className="cf"><span>Kontingent</span><input name="capacity" type="number" defaultValue={c.capacity} style={{ width: 90, textAlign: "right" }} /></label>
                    <span className="cf num" style={{ width: 60, textAlign: "right" }}><span>Verkauft</span>{int((soldBy[c.id] || 0) + (soldBy[ebOf(c.id)?.id ?? ""] || 0))}</span>
                    <span className="cf num" style={{ width: 60, textAlign: "right" }}><span>Frei</span>{int(availBy[c.id] ?? 0)}</span>
                    <label className="cf check"><input type="checkbox" name="active" defaultChecked={c.active} aria-label="aktiv" /><span>Aktiv</span></label>
                    <button className="btn sm">Speichern</button>
                  </form>
                </td>
              </tr>
            ))}
            <tr><td colSpan={8} style={{ padding: 0 }}>
              <form action={upsertCategory} className="row catrow" style={{ padding: "8px 12px", flexWrap: "nowrap" }}>
                <input type="hidden" name="event_id" value={e.id} /><input type="hidden" name="sort" value={cats.length + 1} />
                <input className="wide" name="name" placeholder="Neue Kategorie, z. B. VIP" required style={{ minWidth: 180 }} />
                <input className="wide" name="description" placeholder="Beschreibung" style={{ minWidth: 180 }} />
                <input name="price" inputMode="decimal" placeholder="Preis €" required style={{ width: 90 }} />
                <input name="capacity" type="number" placeholder="Anzahl" required style={{ width: 90 }} />
                <button className="btn sm pri">Hinzufügen</button>
              </form>
            </td></tr>
          </tbody>
        </table></div>
        <p className="dim" style={{ fontSize: ".8rem" }}>Kategorien mit Verkäufen nicht löschen, sondern deaktivieren. „Frei“ zieht auch offene Reservierungen ab (20 Minuten). „Verkauft“ und „Frei“ enthalten die Early-Bird-Tickets.</p>
      </section>

      <section className="card pad stack" id="early-bird">
        <div><h3>Early Bird</h3><p className="muted" style={{ fontSize: ".88rem" }}>Vorteilspreis je Kategorie, bis zu einem Datum und/oder für die ersten Tickets – was zuerst eintritt. Danach gilt automatisch der reguläre Preis. Early-Bird-Tickets zählen ins Kontingent der Kategorie.</p></div>
        {sp.eb && <div className="notice bad">Bitte ein Enddatum oder eine Anzahl angeben.</div>}
        {cats.map((c) => {
          const eb = ebOf(c.id);
          const ebSold = eb ? soldBy[eb.id] || 0 : 0;
          const now = Date.now();
          const state = !eb ? null : !eb.active ? "pausiert" : eb.sale_ends_at && new Date(eb.sale_ends_at).getTime() <= now ? "abgelaufen"
            : (availBy[eb.id] ?? 0) === 0 ? "ausverkauft" : "läuft";
          return (
            <details key={c.id} open={!!eb} style={{ borderTop: "1px solid var(--line)", paddingTop: 10 }}>
              <summary className="row between" style={{ cursor: "pointer", listStyle: "none" }}>
                <span><b>{c.name}</b> <span className="dim">· regulär {eur(c.price_cents)}</span></span>
                {eb ? <span className={`chip ${state === "läuft" ? "ok" : ""}`}>Early Bird {eur(eb.price_cents)} · {state} · {int(ebSold)} verkauft</span> : <span className="btn sm">Early Bird anlegen</span>}
              </summary>
              <form action={saveEarlyBird} className="row" style={{ marginTop: 10, alignItems: "flex-end" }}>
                <input type="hidden" name="event_id" value={e.id} /><input type="hidden" name="regular_id" value={c.id} />
                {eb && <input type="hidden" name="id" value={eb.id} />}
                <label className="field"><span>Early-Bird-Preis €</span><input name="price" inputMode="decimal" required defaultValue={eb ? euroInput(eb.price_cents) : ""} style={{ width: 110 }} /></label>
                <label className="field"><span>gilt bis (leer = ohne Datum)</span><input type="datetime-local" name="until" defaultValue={toLocalInput(eb?.sale_ends_at)} /></label>
                <label className="field"><span>für die ersten … Tickets (leer = alle)</span><input type="number" name="quota" min={1} defaultValue={eb && eb.capacity < c.capacity ? eb.capacity : ""} style={{ width: 120 }} /></label>
                <label className="field grow"><span>Hinweis im Shop</span><input name="description" defaultValue={eb?.description ?? ""} placeholder="z. B. Nur bis Freitag" /></label>
                {eb && <label className="check"><input type="checkbox" name="active" defaultChecked={eb.active} /> aktiv</label>}
                <button className="btn sm pri">{eb ? "Speichern" : "Early Bird anlegen"}</button>
              </form>
              {eb && <form action={deleteEarlyBird} style={{ marginTop: 6 }}><input type="hidden" name="event_id" value={e.id} /><input type="hidden" name="id" value={eb.id} /><button className="btn sm danger">{ebSold ? "Early Bird beenden" : "Early Bird löschen"}</button></form>}
            </details>
          );
        })}
      </section>

      <section className="card pad stack" id="warteliste">
        <div className="row between">
          <div><h3>Warteliste ({wlOpen.length} offen)</h3><p className="muted" style={{ fontSize: ".88rem" }}>Erscheint im Shop, sobald ausverkauft ist. Werden Plätze frei (Storno, verfallene Reservierung, mehr Kontingent), bekommen die Wartenden der Reihe nach automatisch eine E-Mail und haben 12 Stunden Vorrang.</p></div>
          <form action={waitlistRun}><input type="hidden" name="event_id" value={e.id} /><button className="btn sm">Freie Plätze jetzt vergeben</button></form>
        </div>
        {sp.warteliste !== undefined && <div className="notice ok">{sp.warteliste === "0" ? "Gerade keine passenden freien Plätze, niemand wurde benachrichtigt." : `${sp.warteliste} Person(en) benachrichtigt.`}</div>}
        {waitlist.length === 0 ? <p className="dim">Noch niemand auf der Warteliste.</p> : (
          <div className="tbl-wrap"><table>
            <thead><tr><th>#</th><th>Name / E-Mail</th><th className="r">Anzahl</th><th>Kategorie</th><th>Eingetragen</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {[...waitlist].sort((a, b) => wlOrder[a.status] - wlOrder[b.status] || a.created_at.localeCompare(b.created_at)).map((w, i) => (
                <tr key={w.id}>
                  <td className="num">{w.status === "waiting" || w.status === "notified" ? i + 1 : "–"}</td>
                  <td className="tt">{w.name ?? "–"}<br /><span className="dim" style={{ fontSize: ".82rem" }}>{w.email}</span></td>
                  <td className="r num">{w.quantity}</td>
                  <td>{w.category_id ? (cats.find((c) => c.id === w.category_id)?.name ?? "–") : "egal"}</td>
                  <td>{dateTime(w.created_at)}</td>
                  <td><span className={`chip ${w.status === "notified" ? "warn" : w.status === "bought" ? "ok" : ""}`}>{WAIT_STATUS[w.status]}</span>{w.notified_at && <div className="dim" style={{ fontSize: ".78rem" }}>{dateTime(w.notified_at)}</div>}</td>
                  <td>{(w.status === "waiting" || w.status === "notified") && (
                    <div className="row" style={{ gap: 6 }}>
                      <form action={waitlistSet}><input type="hidden" name="event_id" value={e.id} /><input type="hidden" name="id" value={w.id} /><input type="hidden" name="do" value="notify" /><button className="btn sm">Benachrichtigen</button></form>
                      <form action={waitlistSet}><input type="hidden" name="event_id" value={e.id} /><input type="hidden" name="id" value={w.id} /><input type="hidden" name="do" value="remove" /><button className="btn sm danger">Entfernen</button></form>
                    </div>
                  )}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </section>

      <section className="card pad stack">
        <h3>Pakete</h3>
        {((pkgs ?? []) as Package[]).map((p) => <PackageForm key={p.id} p={p} eventId={e.id} cats={cats} addons={(addons ?? []) as Addon[]} />)}
        <details><summary className="btn sm" style={{ listStyle: "none", display: "inline-flex" }}>Paket hinzufügen</summary>
          <div style={{ marginTop: 12 }}><PackageForm eventId={e.id} cats={cats} addons={(addons ?? []) as Addon[]} /></div>
        </details>
        <p className="dim" style={{ fontSize: ".8rem" }}>Extras (Garderobe, Getränkemarken …) gelten für alle Veranstaltungen des Bereichs und werden unter <Link href={`/admin/extras?bereich=${e.areas.slug}`}>Extras</Link> gepflegt.</p>
      </section>

      <EventLounges eventId={e.id} areaId={e.area_id} />

      <section className="card pad stack" id="wiederholen">
        <div className="row between"><h3>Wiederholen</h3>{seriesId && <span className="chip ok">Reihe: {ser?.label ?? "mehrere Termine"} · {series.length} Termine</span>}</div>
        {sp.serie === "leer" && <p className="chip bad">Keine neuen Termine gefunden. Bitte „bis“ bzw. Daten prüfen.</p>}
        {sp.serie && sp.serie !== "leer" && <p className="chip ok">{sp.serie} Termin(e) angelegt.</p>}
        <p className="muted" style={{ fontSize: ".88rem" }}>Legt weitere Termine mit denselben Angaben, Ticketkategorien und Lounges an, z. B. jeden Sonntag Frühschoppen. Jeder Termin ist ein eigenes Event und kann einzeln geändert werden (z. B. anderer Künstler). Änderungen für alle folgenden Termine: unten beim Speichern das Häkchen setzen. Ohne Enddatum läuft die Reihe unbegrenzt: Es gibt immer die nächsten 4 Termine, weitere werden täglich automatisch angelegt (als Kopie des letzten Termins).</p>
        <form action={repeatEvent} className="stack">
          <input type="hidden" name="id" value={e.id} />
          <div className="grid3">
            <label className="field"><span>Rhythmus</span><select name="mode" defaultValue="weekly">{Object.entries(SERIES_MODES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label className="field"><span>bis einschließlich (leer = ohne Ende)</span><input type="date" name="until" /></label>
            <label className="field"><span>oder einzelne Daten (z. B. 24.12.2026, 31.12.2026)</span><input name="dates" placeholder="TT.MM.JJJJ, TT.MM.JJJJ" /></label>
          </div>
          <label className="check"><input type="checkbox" name="publish" defaultChecked={e.status === "published"} /> neue Termine direkt in den Verkauf (sonst als Entwurf)</label>
          <button className="btn" style={{ alignSelf: "flex-start" }}>Termine anlegen</button>
        </form>
        {series.length > 1 && (
          <div className="tbl-wrap"><table><thead><tr><th>Termin</th><th>Titel</th><th>Status</th></tr></thead>
            <tbody>{series.map((x) => (
              <tr key={x.id}><td>{x.id === e.id ? <b>{dateTime(x.starts_at)} (dieser)</b> : <Link href={`/admin/veranstaltungen/${x.id}`}>{dateTime(x.starts_at)}</Link>}</td><td className="tt">{x.title}</td>
                <td>{({ draft: "Entwurf", published: "im Verkauf", cancelled: "abgesagt" } as Record<string, string>)[x.status] ?? x.status}</td></tr>
            ))}</tbody></table></div>
        )}
        {seriesId && <form action={leaveSeries}><input type="hidden" name="id" value={e.id} /><button className="btn sm ghost">Diesen Termin aus der Reihe lösen</button></form>}
      </section>

      <form action={saveEvent} className="card pad stack">
        <h3>Angaben</h3>
        <input type="hidden" name="id" value={e.id} />
        <EventFields e={e} />
        {seriesId && later > 0 && <label className="check"><input type="checkbox" name="apply_series" /> Auch für die {later} folgenden Termine der Reihe übernehmen (Texte, Bild, Ort, Einstellungen; Datum und Uhrzeit bleiben)</label>}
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
