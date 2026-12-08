import Link from "next/link";
import { can, requirePerm, scopeFor } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { AreaFilter } from "@/components/admin/AreaFilter";
import { dateLong, eur, time } from "@/lib/format";
import { shiftSummary, staffNames, type ShiftRow } from "@/lib/pos";

export default async function KassenAuswertung({ searchParams }: { searchParams: Promise<{ bereich?: string }> }) {
  const staff = await requirePerm("pos.manage");
  const sp = await searchParams;
  const scope = scopeFor(staff, sp.bereich);
  const { data } = await adminDb().from("pos_shifts").select("*").in("area_id", scope.ids).order("opened_at", { ascending: false }).limit(60);
  const shifts = (data ?? []) as ShiftRow[];
  const [sums, names] = await Promise.all([Promise.all(shifts.map((s) => shiftSummary(s.id))), staffNames(shifts.map((s) => s.opened_by))]);
  const tot = sums.reduce((a, s) => ({ total: a.total + s.total_cents, bar: a.bar + s.bar_cents, karte: a.karte + s.karte_cents, online: a.online + s.online_cents, tickets: a.tickets + s.tickets }), { total: 0, bar: 0, karte: 0, online: 0, tickets: 0 });
  const area = (id: string) => staff.areas.find((a) => a.id === id);
  return (
    <>
      <div className="row between">
        <div><h1>Kassenschichten</h1><div className="ad-scope">Abendkasse · {scope.label}</div></div>
        {can(staff, "pos") && <Link href="/kasse" className="btn pri">Abendkasse öffnen</Link>}
      </div>
      <AreaFilter staff={staff} path="/admin/kasse" current={sp.bereich} />
      <div className="kpis">
        <div className="kpi"><span className="label">Umsatz (letzte 60 Schichten)</span><b>{eur(tot.total)}</b></div>
        <div className="kpi"><span className="label">Tickets</span><b>{tot.tickets}</b></div>
        <div className="kpi"><span className="label">Bar</span><b>{eur(tot.bar)}</b></div>
        <div className="kpi"><span className="label">Karte</span><b>{eur(tot.karte)}</b></div>
        <div className="kpi"><span className="label">Online (QR)</span><b>{eur(tot.online)}</b></div>
      </div>
      <section className="card pad stack">
        {shifts.length === 0 && <p className="muted">Noch keine Kassenschichten. Mitarbeitende mit der Rolle Abendkasse öffnen die Kasse unter /kasse.</p>}
        {shifts.length > 0 && <div className="tbl-wrap"><table><thead><tr><th>Kasse</th><th>Haus</th><th>Wer</th><th>Geöffnet</th><th>Status</th><th>Umsatz</th><th>Bar / Karte / Online</th><th>Differenz</th><th></th></tr></thead>
          <tbody>{shifts.map((s, i) => {
            const sum = sums[i];
            const diff = s.counted_cash_cents != null && s.expected_cash_cents != null ? s.counted_cash_cents - s.expected_cash_cents : null;
            return (
              <tr key={s.id}>
                <td className="tt">{s.register_name}</td>
                <td><i className="dot" style={{ background: area(s.area_id)?.accent, marginRight: 6 }} />{area(s.area_id)?.name}</td>
                <td>{names.get(s.opened_by)}</td>
                <td>{dateLong(s.opened_at)}, {time(s.opened_at)}</td>
                <td>{s.closed_at ? <span className="chip">geschlossen {time(s.closed_at)}</span> : <span className="chip ok">offen</span>}</td>
                <td className="num">{eur(sum.total_cents)} · {sum.tickets} Tickets</td>
                <td className="num">{eur(sum.bar_cents)} / {eur(sum.karte_cents)} / {eur(sum.online_cents)}</td>
                <td className="num" style={{ color: diff ? "var(--bad)" : undefined }}>{diff == null ? "–" : (diff > 0 ? "+" : "") + eur(diff)}</td>
                <td><Link href={`/kasse/bericht/${s.id}`} className="btn sm">Bericht</Link></td>
              </tr>
            );
          })}</tbody></table></div>}
      </section>
    </>
  );
}
