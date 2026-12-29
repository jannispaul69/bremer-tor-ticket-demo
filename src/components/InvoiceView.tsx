import { eur } from "@/lib/format";
import type { InvoiceRow } from "@/lib/invoices";
import "@/app/invoice.css";

const d = (iso: string) => iso.split("-").reverse().join(".");

/** Rechnung oder Stornorechnung (A4, druckbar). Zeigt nur den eingefrorenen Inhalt der Rechnung. */
export function InvoiceView({ inv }: { inv: InvoiceRow }) {
  const { data } = inv;
  const s = data.seller, credit = inv.kind === "credit";
  return (
    <article className="inv">
      <div className="inv-head">
        <div><b className="inv-seller">{s.name}</b><br />{s.street}<br />{s.zip} {s.city}</div>
        <div className="inv-contact">{s.phone && <>Telefon {s.phone}<br /></>}{s.email}</div>
      </div>
      <section className="inv-top">
        <address>
          {data.buyer.name}<br />
          {data.buyer.street && <>{data.buyer.street}<br /></>}
          {data.buyer.zip} {data.buyer.city}
          {data.buyer.vat_id && <><br />USt-IdNr. {data.buyer.vat_id}</>}
        </address>
        <dl>
          <dt>{credit ? "Stornorechnung Nr." : "Rechnung Nr."}</dt><dd><b>{inv.invoice_no}</b></dd>
          <dt>Rechnungsdatum</dt><dd>{d(inv.issued_on)}</dd>
          {data.service_dates.length > 0 && <><dt>Leistungsdatum</dt><dd>{data.service_dates.map(d).join(", ")}</dd></>}
          <dt>Bezahlt am</dt><dd>{d(data.paid_on)}</dd>
          <dt>Bestellung</dt><dd>{data.order_no}</dd>
        </dl>
      </section>
      <h1>{credit ? "Stornorechnung" : "Rechnung"}</h1>
      {credit
        ? <p>Zur Rechnung {data.ref_no} vom {d(data.ref_date!)}{data.reason ? `. Grund: ${data.reason}` : ""}</p>
        : <p>{data.area}</p>}
      <table>
        <thead><tr><th>Menge</th><th>Leistung</th><th>MwSt.</th><th>Brutto</th></tr></thead>
        <tbody>
          {data.lines.map((l, i) => <tr key={i}><td>{l.quantity}</td><td>{l.name}</td><td>{l.rate} %</td><td>{eur(l.gross)}</td></tr>)}
          {data.discount > 0 && <tr><td /><td>Rabatt</td><td /><td>−{eur(data.discount)}</td></tr>}
        </tbody>
      </table>
      <table className="inv-sum">
        <tbody>
          {data.rates.map((r) => (
            <tr key={r.rate}><td>Netto {r.rate} %: {eur(r.net)}</td><td>MwSt. {r.rate} %: {eur(r.tax)}</td><td>{eur(r.gross)}</td></tr>
          ))}
          <tr><td>Netto gesamt: {eur(data.net)}</td><td>MwSt. gesamt: {eur(data.tax)}</td><td><b>{eur(data.gross)}</b></td></tr>
        </tbody>
      </table>
      {!credit && data.voucher_cents > 0 && <p>Davon mit Wertgutschein bezahlt: {eur(data.voucher_cents)}</p>}
      <p>{data.replaced ? "Diese Rechnung wird durch eine neue ersetzt. Es wird nichts erstattet." : credit ? "Der Betrag wird auf dem ursprünglichen Zahlungsweg erstattet." : `Der Betrag ist bereits bezahlt${data.payment_method ? ` (${data.payment_method})` : ""}. Bitte nicht überweisen.`}</p>
      <div className="inv-foot">
        {[s.name, [s.register_court, s.register_no].filter(Boolean).join(" "), s.managing_director && `Geschäftsführer: ${s.managing_director}`, s.vat_id && `USt-IdNr. ${s.vat_id}`, s.tax_number && `Steuernummer ${s.tax_number}`].filter(Boolean).join(" · ")}
      </div>
    </article>
  );
}
