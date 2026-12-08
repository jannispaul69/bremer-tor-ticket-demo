import Link from "next/link";
import { requirePerm, scopeFor } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { AreaFilter } from "@/components/admin/AreaFilter";
import { dateTime } from "@/lib/format";
import { mevntConfigured, previewEvent } from "@/lib/mevnt";
import { saveMapping, syncAll, syncOne } from "./actions";

export const dynamic = "force-dynamic";

export default async function MevntAdmin({ searchParams }: { searchParams: Promise<{ bereich?: string; ok?: string; fehler?: string; aktion?: string; vorschau?: string }> }) {
  const staff = await requirePerm("events");
  const sp = await searchParams;
  const scope = scopeFor(staff, sp.bereich);
  const on = mevntConfigured();
  const back = sp.bereich ? `/admin/mevnt?bereich=${sp.bereich}` : "/admin/mevnt";
  const { data } = await adminDb().from("events").select("id, title, starts_at, status, area_id, mevnt_event_id, mevnt_synced_at, mevnt_error")
    .in("area_id", scope.ids).gte("starts_at", new Date(Date.now() - 2 * 864e5).toISOString()).order("starts_at").limit(300);
  const evs = (data ?? []) as { id: string; title: string; starts_at: string; status: string; area_id: string; mevnt_event_id: string | null; mevnt_synced_at: string | null; mevnt_error: string | null }[];
  const an = (id: string) => staff.areas.find((a) => a.id === id)?.name ?? "–";
  const areas = staff.areas.filter((a) => scope.ids.includes(a.id)) as (typeof staff.areas[number] & { mevnt_location?: string | null; mevnt_city?: string | null })[];
  const pv = sp.vorschau && evs.some((e) => e.id === sp.vorschau) ? await previewEvent(sp.vorschau) : null;
  const linked = evs.filter((e) => e.mevnt_event_id).length;
  const ACT: Record<string, string> = { created: "in Mevnt neu angelegt", updated: "in Mevnt aktualisiert", linked: "mit vorhandenem Mevnt-Event verknüpft" };

  return (
    <>
      <div><h1>Mevnt-Abgleich</h1><div className="ad-scope">{scope.label}</div></div>
      <AreaFilter staff={staff} path="/admin/mevnt" current={sp.bereich} />
      {sp.ok === "zuordnung" && <p className="chip ok" style={{ alignSelf: "flex-start" }}>Zuordnung gespeichert.</p>}
      {sp.aktion && <p className="chip ok" style={{ alignSelf: "flex-start" }}>Event {ACT[sp.aktion] ?? "übertragen"}.</p>}
      {sp.ok && !sp.aktion && sp.ok !== "zuordnung" && <p className="chip ok" style={{ alignSelf: "flex-start" }}>{sp.ok} Event(s) übertragen{sp.fehler && sp.fehler !== "0" ? `, ${sp.fehler} mit Fehler` : ""}.</p>}
      {sp.fehler === "1" && !sp.ok && <p className="chip bad" style={{ alignSelf: "flex-start" }}>Übertragung fehlgeschlagen, siehe Fehler in der Liste.</p>}

      <section className="card pad stack">
        <div className="row between"><h3>Verbindung</h3>{on ? <span className="chip ok">verbunden</span> : <span className="chip warn">noch nicht verbunden</span>}</div>
        <p className="muted" style={{ fontSize: ".9rem" }}>
          Jede Veranstaltung aus BTT wird automatisch nach Mevnt übertragen: beim Anlegen, Speichern, Statuswechsel und beim Wiederholen, dazu täglich um 9 Uhr alle kommenden Termine (für die Verkaufszahlen).
          In Mevnt landen Titel, Beginn, Ende, Ort, Stadt und Status, alle weiteren Angaben (Haus, Einlass, Tickets und Preise, verkaufte Tickets, Vorverkauf, Links, Beschreibung) stehen in den Notizen in einem eigenen Block.
          Eigene Notizen in Mevnt bleiben erhalten. Gibt es in Mevnt am selben Tag und Ort schon genau ein Event, wird es verknüpft statt doppelt angelegt. Richtung vorerst nur BTT → Mevnt.
        </p>
        {!on && <p className="notice" style={{ fontSize: ".88rem" }}>Zum Verbinden in Vercel zwei Umgebungsvariablen setzen: <code>MEVNT_SUPABASE_URL</code> (https://mbmollnaxlxvfgglgyrm.supabase.co) und <code>MEVNT_SERVICE_ROLE_KEY</code> (Supabase › Projekt mevnt-crm › Project Settings › API Keys › service_role). Danach neu deployen.</p>}
        {on && <form action={syncAll}><input type="hidden" name="back" value={back} /><button className="btn pri">Alle kommenden Events jetzt übertragen</button></form>}
      </section>

      <section className="card pad stack" id="zuordnung">
        <h3>Ort in Mevnt je Haus</h3>
        <p className="muted" style={{ fontSize: ".88rem" }}>So heißen die Häuser in Mevnt (Feld „Ort“). Danach werden vorhandene Mevnt-Events erkannt.</p>
        <div className="tbl-wrap keep"><table><thead><tr><th>Haus</th><th>Ort in Mevnt</th><th>Stadt</th><th></th></tr></thead>
          <tbody>{areas.map((a) => (
            <tr key={a.id}><td className="tt">{a.name}</td>
              <td><input form={`m-${a.id}`} name="mevnt_location" defaultValue={a.mevnt_location ?? ""} placeholder={a.name} /></td>
              <td><input form={`m-${a.id}`} name="mevnt_city" defaultValue={a.mevnt_city ?? ""} placeholder={a.city ?? ""} /></td>
              <td className="r"><form id={`m-${a.id}`} action={saveMapping}><input type="hidden" name="area_id" value={a.id} /><button className="btn sm">Speichern</button></form></td></tr>
          ))}</tbody></table></div>
      </section>

      {pv && (
        <section className="card pad stack" id="vorschau">
          <div className="row between"><h3>Vorschau: so kommt es in Mevnt an</h3><Link href={back} className="btn sm">Schließen</Link></div>
          <div className="tbl-wrap keep"><table><tbody>
            <tr><th>Titel</th><td>{pv.title}</td></tr><tr><th>Beginn</th><td>{dateTime(pv.starts_at)}</td></tr><tr><th>Ende</th><td>{pv.ends_at ? dateTime(pv.ends_at) : "–"}</td></tr>
            <tr><th>Ort / Stadt</th><td>{pv.location_name} / {pv.city}</td></tr><tr><th>Status</th><td>{pv.status}</td></tr>
          </tbody></table></div>
          <pre style={{ whiteSpace: "pre-wrap", fontSize: ".8rem", background: "var(--bg2, #0d0e11)", padding: 12, borderRadius: 10 }}>{pv.block}</pre>
        </section>
      )}

      <section className="card pad stack">
        <div className="row between"><h3>Kommende Veranstaltungen</h3><span className="muted">{linked} von {evs.length} in Mevnt</span></div>
        <div className="tbl-wrap"><table><thead><tr><th>Termin</th><th>Event</th><th>Haus</th><th>Mevnt</th><th></th></tr></thead>
          <tbody>{evs.map((e) => (
            <tr key={e.id} id={`e-${e.id}`}><td>{dateTime(e.starts_at)}</td><td className="tt"><Link href={`/admin/veranstaltungen/${e.id}`}>{e.title}</Link>{e.status === "draft" ? " (Entwurf)" : e.status === "cancelled" ? " (abgesagt)" : ""}</td><td>{an(e.area_id)}</td>
              <td>{e.mevnt_error ? <span className="chip bad" title={e.mevnt_error}>Fehler</span> : e.mevnt_event_id ? <span className="chip ok">übertragen {e.mevnt_synced_at ? dateTime(e.mevnt_synced_at).split(", ").slice(0, 2).join(", ") : ""}</span> : <span className="chip">noch nicht</span>}</td>
              <td className="r row" style={{ gap: 6, justifyContent: "flex-end" }}>
                <Link className="btn sm" href={`${back}${back.includes("?") ? "&" : "?"}vorschau=${e.id}#vorschau`}>Vorschau</Link>
                {on && <form action={syncOne}><input type="hidden" name="id" value={e.id} /><button className="btn sm">Jetzt übertragen</button></form>}
              </td></tr>
          ))}</tbody></table></div>
      </section>
    </>
  );
}
