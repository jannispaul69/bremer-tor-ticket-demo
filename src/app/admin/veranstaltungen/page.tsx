import Link from "next/link";
import { requirePerm, scopeFor } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { AreaFilter } from "@/components/admin/AreaFilter";
import { dateLong, eur0, int, time } from "@/lib/format";

const STATUS: Record<string, [string, string]> = { draft: ["Entwurf", ""], published: ["im Verkauf", "ok"], cancelled: ["abgesagt", "bad"] };

export default async function Events({ searchParams }: { searchParams: Promise<{ bereich?: string; vergangen?: string }> }) {
  const staff = await requirePerm("events");
  const sp = await searchParams;
  const scope = scopeFor(staff, sp.bereich);
  const { data } = await adminDb().rpc("report_events", { p_area_ids: scope.ids });
  const rows = (data ?? []) as { event_id: string; area_id: string; title: string; starts_at: string; status: string; capacity: number; sold: number; checked_in: number; revenue_cents: number }[];
  const cutoff = Date.now() - 12 * 3600e3;
  const list = sp.vergangen ? rows : rows.filter((e) => new Date(e.starts_at).getTime() >= cutoff).reverse();
  return (
    <>
      <div className="row between">
        <div><h1>Veranstaltungen</h1><div className="ad-scope">{scope.label}</div></div>
        <div className="row">
          <Link className="btn" href={`/admin/veranstaltungen?${sp.vergangen ? "" : "vergangen=1&"}${sp.bereich ? `bereich=${sp.bereich}` : ""}`}>{sp.vergangen ? "Nur kommende" : "Vergangene zeigen"}</Link>
          <Link className="btn pri" href={`/admin/veranstaltungen/neu${sp.bereich ? `?bereich=${sp.bereich}` : ""}`}>Neue Veranstaltung</Link>
        </div>
      </div>
      <AreaFilter staff={staff} path="/admin/veranstaltungen" current={sp.bereich} extra={{ vergangen: sp.vergangen }} />
      {/* Handy: kompakte Karten */}
      <div className="ad-evlist">
        {list.length === 0 && <p className="muted">Keine Veranstaltungen.</p>}
        {list.map((e) => {
          const pct = e.capacity ? Math.min(100, (e.sold / e.capacity) * 100) : 0;
          const d = new Date(e.starts_at);
          return (
            <Link key={e.event_id} href={`/admin/veranstaltungen/${e.event_id}`} className="ad-ev">
              <span className="ad-ev-date"><b>{d.toLocaleDateString("de-DE", { day: "2-digit", timeZone: "Europe/Berlin" })}</b><small>{d.toLocaleDateString("de-DE", { month: "short", timeZone: "Europe/Berlin" }).replace(".", "")}</small></span>
              <span className="ad-ev-main">
                <span className="ad-ev-title">{e.title}</span>
                <span className="ad-ev-meta">{time(e.starts_at)} Uhr · {staff.areas.find((a) => a.id === e.area_id)?.name}</span>
                <span className="bar"><i style={{ width: `${pct}%` }} /></span>
                <span className="ad-ev-meta"><b>{int(e.sold)}</b> von {int(e.capacity)} verkauft · {eur0(e.revenue_cents)}</span>
              </span>
              <span className={`chip ${STATUS[e.status]?.[1] ?? ""}`}>{STATUS[e.status]?.[0] ?? e.status}</span>
            </Link>
          );
        })}
      </div>
      <div className="tbl-wrap ad-evtable"><table>
        <thead><tr><th>Datum</th><th>Veranstaltung</th>{!scope.selected && <th>Bereich</th>}<th>Status</th><th>Auslastung</th><th className="r">Verkauft</th><th className="r">Eingelassen</th><th className="r">Umsatz</th></tr></thead>
        <tbody>
          {list.length === 0 && <tr><td colSpan={8} className="muted">Keine Veranstaltungen.</td></tr>}
          {list.map((e) => (
            <tr key={e.event_id}>
              <td>{dateLong(e.starts_at)}, {time(e.starts_at)}</td>
              <td className="tt"><Link href={`/admin/veranstaltungen/${e.event_id}`}>{e.title}</Link></td>
              {!scope.selected && <td>{staff.areas.find((a) => a.id === e.area_id)?.name}</td>}
              <td><span className={`chip ${STATUS[e.status]?.[1] ?? ""}`}>{STATUS[e.status]?.[0] ?? e.status}</span></td>
              <td><div className="bar"><i style={{ width: `${e.capacity ? Math.min(100, (e.sold / e.capacity) * 100) : 0}%` }} /></div></td>
              <td className="r num">{int(e.sold)} / {int(e.capacity)}</td>
              <td className="r num">{int(e.checked_in)}</td>
              <td className="r num">{eur0(e.revenue_cents)}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </>
  );
}
