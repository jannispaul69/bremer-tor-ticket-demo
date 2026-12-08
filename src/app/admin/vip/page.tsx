import Link from "next/link";
import { QrCode, Smartphone } from "lucide-react";
import { scopeFor } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { AreaFilter } from "@/components/admin/AreaFilter";
import { dateLong, time, eur } from "@/lib/format";
import { requireVipManage, vipOpenNow, MODE_LABEL, type VipMode, type VipTable, type VipZone } from "@/lib/vip";
import { addTables, newTableToken, saveTable, saveZone } from "./actions";

type Ev = { id: string; title: string; starts_at: string; doors_at: string | null; ends_at: string | null; status: "published" | "draft" | "cancelled"; area_id: string; vip_mode: VipMode };

export default async function AdminVip({ searchParams }: { searchParams: Promise<{ bereich?: string; ansicht?: string }> }) {
  const staff = await requireVipManage();
  const sp = await searchParams;
  const scope = scopeFor(staff, sp.bereich);
  const tab = sp.ansicht === "tische" ? "tische" : "events";
  const db = adminDb();
  const q = (a: string) => `/admin/vip?${new URLSearchParams({ ...(sp.bereich ? { bereich: sp.bereich } : {}), ...(a !== "events" ? { ansicht: a } : {}) })}`;
  const area = (id: string) => staff.areas.find((a) => a.id === id);

  const [{ data: zs }, { data: ts }] = await Promise.all([
    db.from("vip_zones").select("*").in("area_id", scope.ids).order("sort").order("name"),
    db.from("vip_tables").select("*").in("area_id", scope.ids).order("sort").order("label"),
  ]);
  const zones = (zs ?? []) as VipZone[];
  const tables = (ts ?? []) as VipTable[];

  let body: React.ReactNode;
  if (tab === "events") {
    const [{ data: evs }, { data: menu }, { data: reqs }] = await Promise.all([
      db.from("events").select("id, title, starts_at, doors_at, ends_at, status, area_id, vip_mode").in("area_id", scope.ids).neq("status", "cancelled")
        .gte("starts_at", new Date(Date.now() - 2 * 86400e3).toISOString()).order("starts_at").limit(80),
      db.from("vip_menu_items").select("event_id").in("area_id", scope.ids).eq("active", true),
      db.from("vip_requests").select("event_id, kind, status, total_cents").in("area_id", scope.ids).gte("created_at", new Date(Date.now() - 4 * 86400e3).toISOString()),
    ]);
    const menuCount = ((menu ?? []) as { event_id: string }[]).reduce<Record<string, number>>((m, x) => ((m[x.event_id] = (m[x.event_id] || 0) + 1), m), {});
    const stats = ((reqs ?? []) as { event_id: string; kind: string; status: string; total_cents: number }[]).reduce<Record<string, { n: number; open: number; sum: number }>>((m, r) => {
      const s = (m[r.event_id] ??= { n: 0, open: 0, sum: 0 });
      s.n++; if (r.status === "new" || r.status === "accepted") s.open++; if (r.kind === "order" && r.status !== "cancelled") s.sum += r.total_cents;
      return m;
    }, {});
    const events = (evs ?? []) as Ev[];
    body = (
      <>
        <p className="muted" style={{ fontSize: ".88rem" }}>Je Veranstaltung den VIP-Service einschalten und die Karte festlegen. <b>Automatisch</b> öffnet ihn 2 Stunden vor Einlass bis 3 Stunden nach Ende, <b>jetzt offen</b> sofort.</p>
        <div className="tbl-wrap"><table>
          <thead><tr><th>Datum</th><th>Veranstaltung</th>{!scope.selected && <th>Bereich</th>}<th>VIP-Service</th><th className="r">Karte</th><th className="r">Aufträge</th><th className="r">Bestellwert</th></tr></thead>
          <tbody>
            {events.length === 0 && <tr><td colSpan={7} className="muted">Keine kommenden Veranstaltungen.</td></tr>}
            {events.map((e) => {
              const st = stats[e.id];
              return (
                <tr key={e.id}>
                  <td>{dateLong(e.starts_at)}, {time(e.starts_at)}</td>
                  <td className="tt"><Link href={`/admin/vip/${e.id}${sp.bereich ? `?bereich=${sp.bereich}` : ""}`}>{e.title}</Link>{e.status === "draft" && <span className="chip" style={{ marginLeft: 6 }}>Entwurf</span>}</td>
                  {!scope.selected && <td><i className="dot" style={{ background: area(e.area_id)?.accent, marginRight: 6 }} />{area(e.area_id)?.name}</td>}
                  <td>{vipOpenNow(e) ? <span className="chip ok">läuft</span> : e.vip_mode === "off" ? <span className="chip">aus</span> : <span className="chip acc">{MODE_LABEL[e.vip_mode]}</span>}</td>
                  <td className="r num">{menuCount[e.id] ?? 0}</td>
                  <td className="r num">{st ? <>{st.n}{st.open ? <> · <span className="chip warn">{st.open} offen</span></> : null}</> : 0}</td>
                  <td className="r num">{st?.sum ? eur(st.sum) : "–"}</td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
      </>
    );
  } else {
    const areas = scope.selected ? [scope.selected] : staff.areas;
    body = (
      <>
        <p className="muted" style={{ fontSize: ".88rem" }}>Ecken und Tische gehören fest zum Haus. Der QR-Code bleibt auf dem Tisch und gilt automatisch für die Veranstaltung, die gerade läuft.</p>
        {areas.map((a) => {
          const az = zones.filter((z) => z.area_id === a.id);
          return (
            <section key={a.id} className="stack">
              <div className="row between">
                <h2><i className="dot" style={{ background: a.accent, marginRight: 8 }} />{a.name}</h2>
                {az.length > 0 && <Link className="btn sm" href={`/admin/vip/qr?bereich=${a.slug}`}><QrCode size={15} />Alle QR-Codes drucken</Link>}
              </div>
              {az.map((z) => {
                const zt = tables.filter((t) => t.zone_id === z.id);
                return (
                  <div key={z.id} className="card pad stack">
                    <form action={saveZone} className="row" style={{ alignItems: "flex-end" }}>
                      <input type="hidden" name="id" value={z.id} />
                      <label className="field grow"><span>Ecke</span><input name="name" defaultValue={z.name} required /></label>
                      <label className="field grow"><span>Hinweis fürs Personal</span><input name="note" defaultValue={z.note ?? ""} /></label>
                      <label className="field" style={{ width: 70 }}><span>Reihenf.</span><input name="sort" type="number" defaultValue={z.sort} /></label>
                      <label className="check"><input type="checkbox" name="active" defaultChecked={z.active} /> aktiv</label>
                      <button className="btn sm">Speichern</button>
                      <Link className="btn sm" href={`/admin/vip/qr?ecke=${z.id}`}><QrCode size={15} />QR-Codes</Link>
                    </form>
                    <div className="tbl-wrap"><table>
                      <thead><tr><th colSpan={3}>Tisch · Plätze · aktiv</th><th>Code</th><th></th></tr></thead>
                      <tbody>
                        {zt.length === 0 && <tr><td colSpan={5} className="muted">Noch keine Tische.</td></tr>}
                        {zt.map((t) => (
                          <tr key={t.id}>
                            <td colSpan={3} style={{ padding: 0 }}>
                              <form action={saveTable} className="row" style={{ padding: "6px 10px", gap: 8 }}>
                                <input type="hidden" name="id" value={t.id} />
                                <input name="label" defaultValue={t.label} aria-label="Name" style={{ width: 120 }} />
                                <input name="seats" type="number" min={0} defaultValue={t.seats ?? ""} aria-label="Plätze" style={{ width: 70 }} />
                                <label className="check"><input type="checkbox" name="active" defaultChecked={t.active} /> aktiv</label>
                                <button className="btn sm ghost">Speichern</button>
                              </form>
                            </td>
                            <td><Link className="mono" href={`/tisch/${t.token}`} target="_blank" style={{ fontSize: ".78rem" }}>/tisch/{t.token.slice(0, 8)}…</Link></td>
                            <td>
                              <form action={newTableToken}><input type="hidden" name="id" value={t.id} /><button className="btn sm ghost" title="Neuer Code: der alte Aufkleber funktioniert danach nicht mehr">Neuer Code</button></form>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table></div>
                    <form action={addTables} className="row" style={{ alignItems: "flex-end" }}>
                      <input type="hidden" name="zone_id" value={z.id} />
                      <label className="field"><span>Tische hinzufügen</span><input name="prefix" defaultValue="Tisch" style={{ width: 110 }} /></label>
                      <label className="field" style={{ width: 70 }}><span>von</span><input name="from" type="number" min={0} defaultValue={zt.length + 1} /></label>
                      <label className="field" style={{ width: 70 }}><span>bis</span><input name="to" type="number" min={0} defaultValue={zt.length + 4} /></label>
                      <label className="field" style={{ width: 80 }}><span>Plätze</span><input name="seats" type="number" min={0} /></label>
                      <button className="btn sm">Hinzufügen</button>
                    </form>
                  </div>
                );
              })}
              <form action={saveZone} className="card pad row" style={{ alignItems: "flex-end", borderStyle: "dashed" }}>
                <input type="hidden" name="area_id" value={a.id} />
                <label className="field grow"><span>Neue VIP-Ecke</span><input name="name" placeholder="z. B. VIP-Lounge Empore" required /></label>
                <label className="field grow"><span>Hinweis fürs Personal</span><input name="note" placeholder="z. B. Treppe rechts neben der Bar" /></label>
                <button className="btn sm pri">Ecke anlegen</button>
              </form>
            </section>
          );
        })}
      </>
    );
  }

  return (
    <>
      <div className="row between">
        <div><h1>VIP-Service</h1><div className="ad-scope">{scope.label}</div></div>
        <Link className="btn" href="/vip"><Smartphone size={16} />VIP-App öffnen</Link>
      </div>
      <AreaFilter staff={staff} path="/admin/vip" current={sp.bereich} extra={{ ansicht: tab === "tische" ? "tische" : undefined }} />
      <div className="filters">
        <Link href={q("events")} className={tab === "events" ? "on" : ""}>Veranstaltungen & Karte</Link>
        <Link href={q("tische")} className={tab === "tische" ? "on" : ""}>Ecken, Tische & QR-Codes ({zones.length} / {tables.length})</Link>
      </div>
      {body}
    </>
  );
}
