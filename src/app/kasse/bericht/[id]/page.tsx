import { notFound } from "next/navigation";
import Link from "next/link";
import { can, canArea, requirePerm } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { PrintButton } from "@/components/PrintButton";
import { dateTime, eur } from "@/lib/format";
import { shiftSummary, staffNames, type ShiftRow } from "@/lib/pos";

export const dynamic = "force-dynamic";

/** Kassenbericht einer Schicht (Kassensturz). */
export default async function Bericht({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requirePerm("pos");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const db = adminDb();
  const { data } = await db.from("pos_shifts").select("*").eq("id", id).maybeSingle();
  const s = data as ShiftRow | null;
  if (!s || !canArea(staff, s.area_id) || (s.opened_by !== staff.userId && !can(staff, "pos.manage"))) notFound();
  const [sum, names, { data: area }, { data: sales }] = await Promise.all([
    shiftSummary(s.id), staffNames([s.opened_by, s.closed_by ?? s.opened_by]),
    db.from("areas").select("name, legal_entity").eq("id", s.area_id).single(),
    db.from("orders").select("order_no, total_cents, payment_method, status, paid_at, created_at").eq("shift_id", s.id).in("status", ["paid", "refunded"]).order("created_at"),
  ]);
  const diff = s.counted_cash_cents != null && s.expected_cash_cents != null ? s.counted_cash_cents - s.expected_cash_cents : null;
  return (
    <div className="stack lg beleg">
      <div className="row between noprint">
        <Link href={can(staff, "pos.manage") ? "/admin/kasse" : "/kasse"} className="btn sm">Zurück</Link><PrintButton label="Drucken" />
      </div>
      <section className="card pad stack receipt">
        <div className="label">Kassenbericht</div>
        <h2>{s.register_name} · {area?.name}</h2>
        <div className="muted">{area?.legal_entity}</div>
        <table><tbody>
          <tr><td>Geöffnet</td><td style={{ textAlign: "right" }}>{dateTime(s.opened_at)} · {names.get(s.opened_by)}</td></tr>
          <tr><td>Geschlossen</td><td style={{ textAlign: "right" }}>{s.closed_at ? `${dateTime(s.closed_at)} · ${names.get(s.closed_by!)}` : "noch offen"}</td></tr>
          <tr><td>Verkäufe / Tickets</td><td className="num" style={{ textAlign: "right" }}>{sum.sales} / {sum.tickets}</td></tr>
          <tr><td>Bar</td><td className="num" style={{ textAlign: "right" }}>{eur(sum.bar_cents)}</td></tr>
          <tr><td>Karte</td><td className="num" style={{ textAlign: "right" }}>{eur(sum.karte_cents)}</td></tr>
          <tr><td>Online (QR)</td><td className="num" style={{ textAlign: "right" }}>{eur(sum.online_cents)}</td></tr>
          <tr><td><b>Umsatz gesamt</b></td><td className="num" style={{ textAlign: "right" }}><b>{eur(sum.total_cents)}</b></td></tr>
          <tr><td>Stornos</td><td className="num" style={{ textAlign: "right" }}>{sum.refunds} ({eur(sum.refund_cents)})</td></tr>
          <tr><td>Wechselgeld Anfang</td><td className="num" style={{ textAlign: "right" }}>{eur(s.opening_cash_cents)}</td></tr>
          <tr><td>Soll Bargeld</td><td className="num" style={{ textAlign: "right" }}>{eur(s.expected_cash_cents ?? sum.expected_cash_cents)}</td></tr>
          <tr><td>Gezählt</td><td className="num" style={{ textAlign: "right" }}>{s.counted_cash_cents != null ? eur(s.counted_cash_cents) : "–"}</td></tr>
          <tr><td><b>Differenz</b></td><td className="num" style={{ textAlign: "right", color: diff ? "var(--bad)" : undefined }}><b>{diff == null ? "–" : (diff > 0 ? "+" : "") + eur(diff)}</b></td></tr>
        </tbody></table>
        {s.note && <p>Notiz: {s.note}</p>}
      </section>
      <section className="card pad stack">
        <h3>Einzelne Verkäufe</h3>
        <div className="tbl-wrap"><table><thead><tr><th>Beleg</th><th>Zeit</th><th>Zahlart</th><th>Betrag</th><th>Status</th></tr></thead>
          <tbody>{((sales ?? []) as { order_no: string; total_cents: number; payment_method: string | null; status: string; created_at: string }[]).map((o) => (
            <tr key={o.order_no}><td className="tt mono">{o.order_no}</td><td>{dateTime(o.created_at)}</td><td>{o.payment_method === "bar" ? "Bar" : o.payment_method === "karte" ? "Karte" : "Online"}</td>
              <td className="num">{eur(o.total_cents)}</td><td>{o.status === "paid" ? "bezahlt" : "storniert"}</td></tr>
          ))}</tbody></table></div>
      </section>
      {!s.closed_at && <Link href="/kasse" className="btn noprint">Zur Kasse</Link>}
    </div>
  );
}
