import Link from "next/link";
import { requirePerm, scopeFor } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { AreaFilter } from "@/components/admin/AreaFilter";
import { dateLong, int, time } from "@/lib/format";

const RES: Record<string, [string, string]> = { ok: ["gültig", "ok"], already_used: ["schon benutzt", "warn"], invalid: ["ungültig", "bad"], wrong_event: ["andere Veranstaltung", "bad"], cancelled: ["storniert", "bad"] };

export default async function EntryReport({ searchParams }: { searchParams: Promise<{ bereich?: string; event?: string }> }) {
  const staff = await requirePerm("entry.report");
  const sp = await searchParams;
  const scope = scopeFor(staff, sp.bereich);
  const db = adminDb();
  const { data: evs } = await db.from("events").select("id, title, starts_at, area_id").in("area_id", scope.ids).neq("status", "draft").order("starts_at", { ascending: false }).limit(60);
  const events = evs ?? [];
  // Standard: letzte Veranstaltung, die schon begonnen hat (oder die nächste)
  const fallback = events.find((e) => new Date(e.starts_at).getTime() < Date.now() + 12 * 3600e3) ?? events[events.length - 1];
  const ev = events.find((e) => e.id === sp.event) ?? fallback;

  let content = <p className="muted">Keine Veranstaltung im gewählten Bereich.</p>;
  if (ev) {
    const [{ data: tickets }, { data: curve }, { data: scans }] = await Promise.all([
      db.from("tickets").select("ticket_no, holder_name, checked_in_at, checked_in_device, ticket_categories(name), orders(customers(email))").eq("event_id", ev.id).eq("status", "valid").order("ticket_no"),
      db.rpc("report_entry_curve", { p_event_id: ev.id }),
      db.from("scans").select("scanned_at, result, device, tickets(ticket_no, holder_name)").eq("event_id", ev.id).order("scanned_at", { ascending: false }).limit(40),
    ]);
    const ts = (tickets ?? []) as unknown as { ticket_no: string; holder_name: string; checked_in_at: string | null; checked_in_device: string | null; ticket_categories: { name: string }; orders: { customers: { email: string } } }[];
    const inn = ts.filter((t) => t.checked_in_at).length;
    const byCat = ts.reduce<Record<string, [number, number]>>((m, t) => { const k = t.ticket_categories.name; m[k] ||= [0, 0]; m[k][0]++; if (t.checked_in_at) m[k][1]++; return m; }, {});
    const cv = (curve ?? []) as { slot: string; entries: number }[];
    const maxC = Math.max(1, ...cv.map((c) => c.entries));
    const peak = cv.reduce((p, c) => (c.entries > (p?.entries ?? 0) ? c : p), cv[0]);
    const noShows = ts.filter((t) => !t.checked_in_at);
    const started = new Date(ev.starts_at).getTime() < Date.now();
    content = (
      <>
        <div className="kpis">
          <div className="kpi"><span className="label">Verkauft</span><b>{int(ts.length)}</b></div>
          <div className="kpi"><span className="label">Eingelassen</span><b>{int(inn)}</b><small>{ts.length ? Math.round((inn / ts.length) * 100) : 0} % Quote</small></div>
          <div className="kpi"><span className="label">{started ? "No-Shows" : "Noch nicht da"}</span><b>{int(noShows.length)}</b></div>
          <div className="kpi"><span className="label">Stärkste Viertelstunde</span><b>{peak ? `${time(peak.slot)} Uhr` : "–"}</b><small>{peak ? `${int(peak.entries)} Einlässe` : ""}</small></div>
        </div>
        <div className="card pad stack">
          <h3>Einlass im Zeitverlauf (15 Minuten)</h3>
          {cv.length === 0 ? <p className="muted">Noch keine Einlässe.</p> : (
            <>
              <div className="bars">{cv.map((c) => <i key={c.slot} title={`${time(c.slot)}: ${c.entries}`} style={{ height: `${(c.entries / maxC) * 100}%` }} />)}</div>
              <div className="row between dim" style={{ fontSize: ".78rem" }}><span>{time(cv[0].slot)}</span><span>{time(cv[cv.length - 1].slot)}</span></div>
            </>
          )}
        </div>
        <div className="grid2">
          <div className="card pad stack"><h3>Je Kategorie</h3>
            {Object.entries(byCat).map(([k, [s, i]]) => <div key={k} className="stack" style={{ gap: 4 }}><div className="sumline"><span>{k}</span><span className="num">{int(i)} / {int(s)}</span></div><div className="bar"><i style={{ width: `${(i / s) * 100}%` }} /></div></div>)}
          </div>
          <div className="card pad stack"><h3>Letzte Scans</h3>
            <div className="tbl-wrap"><table><tbody>{((scans ?? []) as unknown as { scanned_at: string; result: string; device: string | null; tickets: { ticket_no: string; holder_name: string } | null }[]).map((s, i) => (
              <tr key={i}><td>{time(s.scanned_at)}</td><td><span className={`chip ${RES[s.result]?.[1]}`}>{RES[s.result]?.[0] ?? s.result}</span></td><td className="mono">{s.tickets?.ticket_no ?? "–"}</td><td>{s.tickets?.holder_name ?? ""}</td><td className="dim">{s.device}</td></tr>
            ))}</tbody></table></div>
          </div>
        </div>
        <div className="card pad stack">
          <div className="row between"><h3>{started ? "No-Shows" : "Noch nicht eingelassen"} ({int(noShows.length)})</h3><a className="btn sm" href={`/api/admin/export?typ=tickets&event=${ev.id}`}>Gästeliste als CSV</a></div>
          <div className="tbl-wrap" style={{ maxHeight: 420, overflowY: "auto" }}><table><thead><tr><th>Ticket</th><th>Name</th><th>Kategorie</th><th>E-Mail Besteller:in</th></tr></thead>
            <tbody>{noShows.slice(0, 500).map((t) => <tr key={t.ticket_no}><td className="mono">{t.ticket_no}</td><td>{t.holder_name}</td><td>{t.ticket_categories.name}</td><td>{t.orders.customers.email}</td></tr>)}</tbody></table></div>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="row between"><div><div className="label">Einlass-Auswertung</div><h1>{ev ? ev.title : scope.label}</h1>{ev && <p className="muted">{dateLong(ev.starts_at)}, {time(ev.starts_at)} Uhr</p>}</div>
        <Link className="btn pri" href={`/einlass${ev ? `?event=${ev.id}` : ""}`}>Scanner öffnen</Link></div>
      <AreaFilter staff={staff} path="/admin/einlass" current={sp.bereich} />
      <form className="row" action="/admin/einlass">
        {sp.bereich && <input type="hidden" name="bereich" value={sp.bereich} />}
        <select name="event" defaultValue={ev?.id} style={{ maxWidth: 420 }}>{events.map((e) => <option key={e.id} value={e.id}>{dateLong(e.starts_at)} · {e.title}</option>)}</select>
        <button className="btn">Anzeigen</button>
      </form>
      {content}
    </>
  );
}
