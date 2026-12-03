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
        <div><div className="label">Veranstaltungen</div><h1>{scope.label}</h1></div>
        <div className="row">
          <Link className="btn" href={`/admin/veranstaltungen?${sp.vergangen ? "" : "vergangen=1&"}${sp.bereich ? `bereich=${sp.bereich}` : ""}`}>{sp.vergangen ? "Nur kommende" : "Mit vergangenen"}</Link>
          <Link className="btn pri" href={`/admin/veranstaltungen/neu${sp.bereich ? `?bereich=${sp.bereich}` : ""}`}>Neue Veranstaltung</Link>
        </div>
      </div>
      <AreaFilter staff={staff} path="/admin/veranstaltungen" current={sp.bereich} extra={{ vergangen: sp.vergangen }} />
      <div className="tbl-wrap"><table>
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
