import Link from "next/link";
import { can, requirePerm, scopeFor } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { AreaFilter } from "@/components/admin/AreaFilter";
import { dateTime, eur } from "@/lib/format";
import { legalEntities, type InvoiceRow } from "@/lib/invoices";
import { handleWithdrawal, saveEntity } from "./actions";

type W = { id: string; name: string; contract_ref: string; email: string; order_id: string | null; area_id: string | null; mail_ok: boolean; handled_at: string | null; handled_by: string | null; created_at: string };

export default async function Rechnungen({ searchParams }: { searchParams: Promise<{ bereich?: string; monat?: string; ok?: string; fehler?: string }> }) {
  const staff = await requirePerm("orders");
  const sp = await searchParams;
  const scope = scopeFor(staff, sp.bereich);
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.monat ?? "") ? sp.monat! : new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" }).slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  const db = adminDb();
  const [{ data: inv }, { data: wd }, { data: vs }, entities] = await Promise.all([
    db.from("invoices").select("*").in("area_id", scope.ids).gte("issued_on", `${month}-01`).lt("issued_on", `${next}-01`).order("created_at", { ascending: false }).limit(500),
    db.from("withdrawals").select("*").order("created_at", { ascending: false }).limit(100),
    db.rpc("report_voucher_settlement", { p_from: `${month}-01T00:00:00+01:00`, p_to: `${next}-01T00:00:00+01:00` }),
    legalEntities(),
  ]);
  const invoices = (inv ?? []) as InvoiceRow[];
  const withdrawals = ((wd ?? []) as W[]).filter((w) => (w.area_id ? scope.ids.includes(w.area_id) : staff.areaIds === null));
  const settlement = (vs ?? []) as { sold_by: string; redeemed_by: string; orders: number; amount_cents: number }[];
  const sum = (k: "gross_cents" | "net_cents" | "tax_cents") => invoices.reduce((a, i) => a + i[k], 0);
  return (
    <>
      <div className="row between">
        <div><h1>Rechnungen & Widerrufe</h1><div className="ad-scope">{scope.label}</div></div>
        <a className="btn" href={`/api/admin/export?typ=rechnungen&monat=${month}${sp.bereich ? `&bereich=${sp.bereich}` : ""}`}>CSV für die Buchhaltung</a>
      </div>
      {sp.ok && <div className="notice ok">Gespeichert.</div>}
      {sp.fehler && <div className="notice bad">{sp.fehler === "steuernummer" ? "Zum Einschalten fehlt die USt-IdNr. oder die Steuernummer der Firma." : "Konnte nicht gespeichert werden. Straße, PLZ und Ort sind Pflicht."}</div>}
      <AreaFilter staff={staff} path="/admin/rechnungen" current={sp.bereich} />

      <section className="card pad stack">
        <h3>Widerrufe</h3>
        <p className="dim" style={{ fontSize: ".85rem" }}>Eingegangen über „Vertrag widerrufen“ im Shop. Ein Widerrufsrecht gibt es nur bei Gutscheinen (14 Tage), nicht bei Tickets mit festem Termin. Bei berechtigtem Widerruf die Bestellung stornieren und das Geld innerhalb von 14 Tagen erstatten.</p>
        {!withdrawals.length && <p className="muted">Keine Widerrufe eingegangen.</p>}
        {withdrawals.length > 0 && <div className="tbl-wrap"><table><thead><tr><th>Name</th><th>Vertrag</th><th>E-Mail</th><th>Eingang</th><th>Status</th><th></th></tr></thead><tbody>
          {withdrawals.map((w) => (
            <tr key={w.id}>
              <td className="tt">{w.name}</td>
              <td>{w.order_id ? <Link href={`/admin/bestellungen/${w.order_id}`}>{w.contract_ref}</Link> : <>{w.contract_ref} <span className="chip warn">nicht zugeordnet</span></>}</td>
              <td>{w.email}</td><td>{dateTime(w.created_at)}{!w.mail_ok && <> <span className="chip bad">Eingangsbestätigung nicht verschickt</span></>}</td>
              <td>{w.handled_at ? <span className="chip ok">erledigt{w.handled_by ? ` · ${w.handled_by}` : ""}</span> : <span className="chip warn">offen</span>}</td>
              <td>{!w.handled_at && can(staff, "orders.edit") && <form action={handleWithdrawal}><input type="hidden" name="id" value={w.id} /><button className="btn sm">Erledigt</button></form>}</td>
            </tr>
          ))}
        </tbody></table></div>}
      </section>

      <section className="card pad stack">
        <div className="row between">
          <h3>Rechnungen</h3>
          <form className="row" style={{ gap: 8 }}>{sp.bereich && <input type="hidden" name="bereich" value={sp.bereich} />}<input type="month" name="monat" defaultValue={month} aria-label="Monat" /><button className="btn sm">Anzeigen</button></form>
        </div>
        {!invoices.length && <p className="muted">In diesem Monat gibt es keine Rechnungen.{entities.every((e) => !e.invoices_enabled) ? " Rechnungen sind noch für keine Firma eingeschaltet." : ""}</p>}
        {invoices.length > 0 && <>
          <div className="kpis">
            <div className="kpi"><span className="label">Brutto</span><b>{eur(sum("gross_cents"))}</b></div>
            <div className="kpi"><span className="label">Netto</span><b>{eur(sum("net_cents"))}</b></div>
            <div className="kpi"><span className="label">MwSt.</span><b>{eur(sum("tax_cents"))}</b></div>
          </div>
          <div className="tbl-wrap"><table><thead><tr><th>Nummer</th><th>Datum</th><th>Empfänger</th><th>Firma</th><th>Bestellung</th><th>Brutto</th><th>MwSt.</th></tr></thead><tbody>
            {invoices.map((i) => (
              <tr key={i.id}>
                <td className="tt"><Link href={`/rechnung/${i.id}`} target="_blank">{i.invoice_no}</Link>{i.kind === "credit" && <> <span className="chip bad">Storno</span></>}{i.replaced_at && <> <span className="chip">ersetzt</span></>}</td>
                <td>{i.issued_on.split("-").reverse().join(".")}</td><td>{i.data.buyer.name}</td><td>{i.data.seller.name}</td>
                <td><Link href={`/admin/bestellungen/${i.order_id}`}>{i.data.order_no}</Link></td>
                <td className="num">{eur(i.gross_cents)}</td><td className="num">{eur(i.tax_cents)}</td>
              </tr>
            ))}
          </tbody></table></div>
        </>}
      </section>

      {staff.areaIds === null && <section className="card pad stack">
        <h3>Gutscheine zwischen den Firmen</h3>
        <p className="dim" style={{ fontSize: ".85rem" }}>Gutscheine, die eine andere Firma eingelöst hat als die, die sie verkauft hat. Diesen Betrag muss die verkaufende Firma intern weitergeben.</p>
        {!settlement.length && <p className="muted">Im gewählten Monat nichts zu verrechnen.</p>}
        {settlement.map((r) => <div className="sumline" key={r.sold_by + r.redeemed_by}><span>{r.sold_by} an {r.redeemed_by} ({r.orders} Bestellungen)</span><b className="num">{eur(r.amount_cents)}</b></div>)}
      </section>}

      {can(staff, "team") && <section className="stack" id="firmen">
        <h3>Firmen und Rechnungsangaben</h3>
        <div className="notice">Rechnungen erst einschalten, wenn der Steuerberater Steuersätze und Muster geprüft hat. Ausgestellte Rechnungen lassen sich nicht mehr ändern, nur stornieren.</div>
        {entities.map((e) => (
          <form action={saveEntity} className="card pad stack" key={e.id}>
            <input type="hidden" name="id" value={e.id} />
            <div className="row between"><h3>{e.name}</h3><span className="row"><span className="dim mono">{e.invoice_prefix}-{new Date().getFullYear()}-00001</span><Link className="btn sm" href={`/admin/rechnungen/muster?firma=${e.id}`} target="_blank">Muster ansehen</Link></span></div>
            <div className="grid3">
              <label className="field"><span>Straße *</span><input name="street" required defaultValue={e.street} /></label>
              <label className="field"><span>PLZ *</span><input name="zip" required defaultValue={e.zip} /></label>
              <label className="field"><span>Ort *</span><input name="city" required defaultValue={e.city} /></label>
              <label className="field"><span>USt-IdNr.</span><input name="vat_id" defaultValue={e.vat_id ?? ""} /></label>
              <label className="field"><span>Steuernummer</span><input name="tax_number" defaultValue={e.tax_number ?? ""} /></label>
              <label className="field"><span>Geschäftsführer</span><input name="managing_director" defaultValue={e.managing_director ?? ""} /></label>
              <label className="field"><span>Registergericht</span><input name="register_court" defaultValue={e.register_court ?? ""} /></label>
              <label className="field"><span>Registernummer</span><input name="register_no" defaultValue={e.register_no ?? ""} /></label>
              <label className="field"><span>E-Mail</span><input name="email" type="email" defaultValue={e.email ?? ""} /></label>
              <label className="field"><span>Telefon</span><input name="phone" defaultValue={e.phone ?? ""} /></label>
            </div>
            <div className="row"><label className="check"><input type="checkbox" name="invoices_enabled" defaultChecked={e.invoices_enabled} /> Rechnungen automatisch ausstellen</label><button className="btn sm pri">Speichern</button></div>
          </form>
        ))}
      </section>}
    </>
  );
}
