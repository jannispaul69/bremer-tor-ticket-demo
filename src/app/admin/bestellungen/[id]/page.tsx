import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ExternalLink, Mail, Phone, Printer } from "lucide-react";
import { can, canArea, requirePerm } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { dateLong, dateTime, eur, time } from "@/lib/format";
import { refundsViaStripe } from "@/lib/orders";
import { LOG_LABEL } from "@/lib/adminlog";
import { invoicesForOrder, type Billing } from "@/lib/invoices";
import { CopyText } from "@/components/admin/CopyText";
import { cancelOrder, cancelTicket, markPaid, recordRefund, renameTicket, resendOrder, restoreTicket, saveBilling, saveOrderNote, undoCheckIn } from "../actions";
import "../../detail.css";

const ORDER_STATUS: Record<string, [string, string]> = { paid: ["bezahlt", "ok"], pending: ["offen", "warn"], cancelled: ["abgebrochen", ""], expired: ["abgelaufen", ""], refunded: ["storniert", "bad"] };
const OK: Record<string, string> = {
  notiz: "Notiz gespeichert.", gesendet: "Bestätigung mit Tickets wurde gesendet.", storniert: "Bestellung storniert. Bitte das Geld selbst zurückzahlen.",
  erstattet: "Erstattung vermerkt.", "storniert-stripe": "Bestellung storniert, das Geld geht über Stripe zurück.", "erstattet-stripe": "Erstattung über Stripe ausgelöst.", bezahlt: "Als bezahlt verbucht, Tickets sind ausgestellt.", ticket: "Ticket aktualisiert.", rechnung: "Rechnungsanschrift gespeichert.",
};

type Ticket = {
  id: string; ticket_no: string; holder_name: string; price_cents: number; addon_names: string[]; status: string; checked_in_at: string | null; checked_in_device: string | null;
  events: { title: string; starts_at: string }; ticket_categories: { name: string }; ticket_transfers: { from_name: string; to_name: string; created_at: string }[];
};
type Order = {
  id: string; order_no: string; status: string; area_id: string; customer_id: string; created_at: string; paid_at: string | null; expires_at: string;
  subtotal_cents: number; discount_cents: number; voucher_cents: number; total_cents: number; refunded_cents: number;
  payment_provider: string | null; payment_method: string | null; payment_ref: string | null; access_token: string; internal_note: string | null;
  utm_source: string | null; utm_medium: string | null; utm_campaign: string | null; utm_content: string | null; referrer: string | null; channel: string | null; consent_marketing: boolean; billing: Billing | null; shift_id: string | null;
  areas: { name: string; slug: string; accent: string }; discount_codes: { code: string } | null;
  customers: { id: string; email: string; first_name: string | null; last_name: string | null; phone: string | null; zip: string | null; city: string | null; tags: string[]; note: string | null };
  order_items: { id: string; kind: string; name: string; quantity: number; unit_price_cents: number; total_cents: number }[];
  tickets: Ticket[];
  vouchers: { code: string; initial_cents: number; balance_cents: number; status: string }[];
};
type Log = { id: string; action: string; detail: string | null; by_name: string | null; created_at: string };

export default async function OrderDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; fehler?: string; bereich?: string }> }) {
  const staff = await requirePerm("orders");
  const edit = can(staff, "orders.edit");
  const crm = can(staff, "customers");
  const { id } = await params; const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const db = adminDb();
  const { data } = await db.from("orders")
    .select("*, areas(name, slug, accent), discount_codes(code), customers(id, email, first_name, last_name, phone, zip, city, tags, note), order_items(*), tickets(*, events(title, starts_at), ticket_categories(name), ticket_transfers(from_name, to_name, created_at)), vouchers!vouchers_order_fk(code, initial_cents, balance_cents, status)")
    .eq("id", id).maybeSingle();
  if (!data || !canArea(staff, data.area_id)) notFound();
  const o = data as unknown as Order;
  const [{ data: logs }, { count: otherOrders }] = await Promise.all([
    db.from("admin_log").select("id, action, detail, by_name, created_at").eq("order_id", id).order("created_at", { ascending: false }).limit(100),
    db.from("orders").select("id", { count: "exact", head: true }).eq("customer_id", o.customer_id).eq("status", "paid"),
  ]);
  const invoices = await invoicesForOrder(o.id);
  const mixed = o.order_items.some((i) => i.kind === "voucher") && o.order_items.some((i) => i.kind !== "voucher");
  const c = o.customers;
  const name = [c.first_name, c.last_name].filter(Boolean).join(" ") || c.email;
  const tickets = [...o.tickets].sort((a, b) => a.ticket_no.localeCompare(b.ticket_no));
  const paid = o.total_cents; // tatsächlich bezahlt (ohne Gutscheinanteil)
  const auto = refundsViaStripe(o); // Geld geht beim Erstatten automatisch zurück
  const refundable = paid - o.refunded_cents;
  const validCount = tickets.filter((t) => t.status === "valid").length;
  const inCount = tickets.filter((t) => t.checked_in_at && t.status === "valid").length;
  const custLink = `/bestellung/${o.id}?t=${o.access_token}`;
  const listHref = `/admin/bestellungen${sp.bereich ? `?bereich=${sp.bereich}` : ""}`;
  const st = ORDER_STATUS[o.status] ?? [o.status, ""];

  // Verlauf: Systemereignisse + Änderungen aus der Verwaltung
  const events: { at: string; title: string; detail?: string | null; who?: string | null; sys?: boolean }[] = [
    { at: o.created_at, title: "Bestellung angelegt", detail: o.channel ?? o.utm_source ?? null, sys: true },
    ...(o.paid_at ? [{ at: o.paid_at, title: "Bezahlt", detail: [o.payment_method, eur(paid)].filter(Boolean).join(" · "), sys: true }] : []),
    ...tickets.flatMap((t) => t.ticket_transfers.map((x) => ({ at: x.created_at, title: "Ticket umgeschrieben", detail: `${t.ticket_no}: ${x.from_name} → ${x.to_name}`, sys: true }))),
    ...tickets.filter((t) => t.checked_in_at).map((t) => ({ at: t.checked_in_at!, title: "Eingelassen", detail: `${t.ticket_no}${t.checked_in_device ? ` · ${t.checked_in_device}` : ""}`, sys: true })),
    ...((logs ?? []) as Log[]).filter((l) => l.action !== "ticket_rename").map((l) => ({ at: l.created_at, title: LOG_LABEL[l.action] ?? l.action, detail: l.detail, who: l.by_name })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  return (
    <>
      <div className="stack" style={{ gap: 8 }}>
        <Link href={listHref} className="ad-back"><ChevronLeft size={16} />Bestellungen</Link>
        <div className="ad-head">
          <div>
            <h1><span className="mono">{o.order_no}</span><span className={`chip ${st[1]}`}>{st[0]}</span></h1>
            <div className="ad-sub"><i className="dot" style={{ background: o.areas.accent }} /> {o.areas.name} · {dateTime(o.created_at)}</div>
          </div>
          <div className="row">
            <a className="btn" href={custLink} target="_blank" rel="noreferrer"><ExternalLink size={15} />Kundenansicht</a>
            <CopyText path={custLink} label="Ticket-Link kopieren" />
            {validCount > 0 && <a className="btn" href={`/druck/hardticket/${o.id}`} target="_blank" rel="noreferrer"><Printer size={15} />Hardtickets drucken</a>}
          </div>
        </div>
      </div>
      {sp.ok && OK[sp.ok] && <div className="notice ok">{OK[sp.ok]}</div>}
      {sp.fehler && <div className="notice bad">{sp.fehler}</div>}

      <div className="ad-kpis">
        <div className="ad-kpi"><b>{eur(o.subtotal_cents - o.discount_cents)}</b><small>Bestellwert</small></div>
        <div className="ad-kpi"><b>{validCount}</b><small>gültige Tickets</small></div>
        <div className="ad-kpi"><b>{inCount}/{validCount}</b><small>eingelassen</small></div>
        <div className="ad-kpi"><b>{o.refunded_cents ? eur(o.refunded_cents) : "–"}</b><small>erstattet</small></div>
      </div>

      <div className="ad-grid">
        <div className="ad-col">
          {tickets.length > 0 && (
            <section className="ad-card">
              <h3>Tickets <small>{tickets.length} Stück</small></h3>
              {tickets.map((t) => (
                <div key={t.id} className={`ad-tk ${t.status !== "valid" ? "off" : ""}`}>
                  <div className="ad-tk-top">
                    <div className="grow">
                      <div className="ad-tk-name">{t.holder_name}</div>
                      <div className="ad-tk-meta">{t.ticket_categories.name} · {t.events.title} · {dateLong(t.events.starts_at)}</div>
                      <div className="ad-tk-meta mono">{t.ticket_no}{t.addon_names.length > 0 && <span style={{ fontFamily: "var(--f-body)" }}> · {t.addon_names.join(", ")}</span>}</div>
                    </div>
                    {t.status !== "valid" ? <span className="chip bad">storniert</span>
                      : t.checked_in_at ? <span className="chip ok">eingelassen {time(t.checked_in_at)}</span>
                      : <span className="chip">gültig</span>}
                  </div>
                  {edit && <details>
                    <summary>Ticket bearbeiten</summary>
                    <div className="tk-forms">
                      {t.status === "valid" && !t.checked_in_at && (
                        <form action={renameTicket} className="wide">
                          <input type="hidden" name="ticket_id" value={t.id} />
                          <input name="name" defaultValue={t.holder_name} aria-label="Name auf dem Ticket" required minLength={3} />
                          <button className="btn sm">Umschreiben</button>
                        </form>
                      )}
                      {t.checked_in_at && t.status === "valid" && (
                        <form action={undoCheckIn}><input type="hidden" name="ticket_id" value={t.id} /><button className="btn sm block">Einlass zurücksetzen</button></form>
                      )}
                      {t.status === "valid" ? (
                        <form action={cancelTicket}>
                          <input type="hidden" name="ticket_id" value={t.id} />
                          <input name="reason" placeholder="Grund (optional)" aria-label="Grund" />
                          <button className="btn sm danger">Stornieren</button>
                        </form>
                      ) : (
                        <form action={restoreTicket}><input type="hidden" name="ticket_id" value={t.id} /><button className="btn sm block">Wieder gültig machen</button></form>
                      )}
                    </div>
                  </details>}
                </div>
              ))}
            </section>
          )}

          <section className="ad-card">
            <h3>Positionen</h3>
            <div className="ad-items">
              {o.order_items.map((i) => (
                <div className="it" key={i.id}><span>{i.quantity}× {i.name}<span className="dim"> à {eur(i.unit_price_cents)}</span></span><span className="num">{eur(i.total_cents)}</span></div>
              ))}
            </div>
            {o.vouchers.length > 0 && (
              <div className="ad-items">
                {o.vouchers.map((v) => (
                  <div className="it" key={v.code}><span>Gutschein <span className="mono">{v.code}</span></span><span className="num">{eur(v.balance_cents)} von {eur(v.initial_cents)} · {v.status === "active" ? "aktiv" : v.status === "used" ? "eingelöst" : v.status === "cancelled" ? "storniert" : "offen"}</span></div>
                ))}
              </div>
            )}
          </section>

          <section className="ad-card late">
            <h3>Verlauf</h3>
            <ul className="ad-log">
              {events.map((e, i) => (
                <li key={i} className={e.sys ? "sys" : ""}>
                  <div>
                    <b>{e.title}</b>
                    {e.detail && <div className="d">{e.detail}</div>}
                    <small>{dateLong(e.at)}, {time(e.at)} Uhr{e.who ? ` · ${e.who}` : ""}</small>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="ad-col">
          <section className="ad-card">
            <h3>Kunde</h3>
            <Link href={crm ? `/admin/kunden/${c.id}` : "#"} className="ad-person">
              <span className="ad-avatar">{(c.first_name?.[0] ?? c.email[0]).toUpperCase()}{c.last_name?.[0]?.toUpperCase() ?? ""}</span>
              <span className="grow"><b>{name}</b><div className="dim" style={{ fontSize: ".82rem", overflowWrap: "anywhere" }}>{c.email}</div></span>
            </Link>
            {c.tags.length > 0 && <div className="ad-tags">{c.tags.map((t) => <span key={t} className="chip acc">{t}</span>)}</div>}
            {c.note && <div className="notice" style={{ fontSize: ".82rem" }}>{c.note}</div>}
            <div className="row" style={{ gap: 8 }}>
              <a className="btn sm" href={`mailto:${c.email}?subject=${encodeURIComponent(`Deine Bestellung ${o.order_no}`)}`}><Mail size={14} />E-Mail</a>
              {c.phone && <a className="btn sm" href={`tel:${c.phone}`}><Phone size={14} />Anrufen</a>}
              {crm && <Link className="btn sm ghost" href={`/admin/kunden/${c.id}`}>Kundenprofil{(otherOrders ?? 0) > 1 ? ` (${otherOrders} Bestellungen)` : ""}</Link>}
            </div>
          </section>

          <section className="ad-card">
            <h3>Zahlung</h3>
            <dl className="ad-kv">
              <dt>Zwischensumme</dt><dd className="num">{eur(o.subtotal_cents)}</dd>
              {o.discount_cents > 0 && <><dt>Rabatt{o.discount_codes ? ` (${o.discount_codes.code})` : ""}</dt><dd className="num">−{eur(o.discount_cents)}</dd></>}
              {o.voucher_cents > 0 && <><dt>mit Gutschein bezahlt</dt><dd className="num">−{eur(o.voucher_cents)}</dd></>}
              <dt className="strong">Bezahlt</dt><dd className="num strong">{eur(paid)}</dd>
              {o.refunded_cents > 0 && <><dt>Erstattet</dt><dd className="num" style={{ color: "var(--bad)" }}>−{eur(o.refunded_cents)}</dd></>}
              <span className="sep" />
              <dt>Zahlart</dt><dd>{o.payment_method ?? "–"}</dd>
              {o.payment_provider && <><dt>Anbieter</dt><dd>{o.payment_provider}</dd></>}
              {o.payment_ref && <><dt>Referenz</dt><dd className="mono" style={{ fontSize: ".8rem" }}>{o.payment_ref}</dd></>}
              <dt>{o.paid_at ? "Bezahlt am" : "Reserviert bis"}</dt><dd>{dateTime(o.paid_at ?? o.expires_at)}</dd>
              <span className="sep" />
              <dt>Herkunft</dt><dd>{o.utm_source ?? o.channel ?? "Direkt"}{o.utm_medium ? ` / ${o.utm_medium}` : ""}</dd>
              {o.utm_campaign && <><dt>Kampagne</dt><dd>{o.utm_campaign}</dd></>}
              {o.referrer && <><dt>Verweis</dt><dd style={{ fontSize: ".8rem" }}>{o.referrer}</dd></>}
              <dt>Newsletter</dt><dd>{o.consent_marketing ? "eingewilligt" : "nein"}</dd>
            </dl>
          </section>

          {!o.shift_id && <section className="ad-card">
            <h3>Rechnung</h3>
            {invoices.map((i) => <a key={i.id} className="row between" href={`/rechnung/${i.id}`} target="_blank" rel="noreferrer"><span>{i.kind === "credit" ? "Storno " : ""}{i.invoice_no}{i.replaced_at ? " (ersetzt)" : ""}</span><span className="num">{eur(i.gross_cents)}</span></a>)}
            {!invoices.length && <p className="dim" style={{ fontSize: ".85rem" }}>Noch keine Rechnung ausgestellt.</p>}
            {o.billing && <p style={{ fontSize: ".85rem" }}>{o.billing.company}, {o.billing.street}, {o.billing.zip} {o.billing.city}</p>}
            {edit && ["paid", "pending"].includes(o.status) && <div className="ad-actions"><details>
              <summary>Auf eine Firma ausstellen</summary>
              <form action={saveBilling}>
                <input type="hidden" name="id" value={o.id} />
                <label className="field"><span>Firma (leer = Name des Kunden)</span><input name="company" defaultValue={o.billing?.company} /></label>
                <label className="field"><span>Straße und Hausnummer</span><input name="street" defaultValue={o.billing?.street} /></label>
                <label className="field"><span>PLZ</span><input name="zip" defaultValue={o.billing?.zip} /></label>
                <label className="field"><span>Ort</span><input name="city" defaultValue={o.billing?.city} /></label>
                <label className="field"><span>USt-IdNr. (optional)</span><input name="vat_id" defaultValue={o.billing?.vat_id ?? ""} /></label>
                <button className="btn sm">Speichern</button>
                {invoices.length > 0 && <span className="hint">Die bisherige Rechnung wird storniert und neu ausgestellt.</span>}
              </form>
            </details></div>}
          </section>}

          {edit && <section className="ad-card">
            <h3>Aktionen</h3>
            <div className="ad-actions">
              {o.status === "paid" && (
                <details>
                  <summary>Bestätigung erneut senden</summary>
                  <form action={resendOrder}>
                    <input type="hidden" name="id" value={o.id} />
                    <label className="field"><span>An E-Mail-Adresse</span><input type="email" name="email" defaultValue={c.email} /></label>
                    <button className="btn sm">Senden</button>
                    <span className="hint">Enthält den Link zu allen Tickets. Eine andere Adresse ändert nicht die Kundendaten.</span>
                  </form>
                </details>
              )}
              {["pending", "expired"].includes(o.status) && (
                <details open>
                  <summary>Als bezahlt verbuchen</summary>
                  <form action={markPaid}>
                    <input type="hidden" name="id" value={o.id} />
                    <label className="field"><span>Zahlart</span>
                      <select name="method" defaultValue="Überweisung">
                        <option>Überweisung</option><option>Bar</option><option>Karte vor Ort</option><option>Rechnung</option><option>Kulanz / Freikarte</option>
                      </select>
                    </label>
                    <label className="field"><span>Referenz (optional)</span><input name="ref" placeholder="z. B. Verwendungszweck" /></label>
                    <label className="check"><input type="checkbox" name="notify" defaultChecked /> Tickets per E-Mail senden</label>
                    <button className="btn sm pri">Verbuchen und Tickets ausstellen</button>
                  </form>
                </details>
              )}
              {o.status !== "pending" && refundable > 0 && ["paid", "refunded"].includes(o.status) && (
                <details>
                  <summary>{auto ? "Geld erstatten" : "Erstattung vermerken"}</summary>
                  <form action={recordRefund}>
                    <input type="hidden" name="id" value={o.id} />
                    <label className="field"><span>Betrag in € (max. {eur(refundable)})</span><input name="amount" inputMode="decimal" placeholder="0,00" required /></label>
                    {mixed && <label className="field"><span>Erstattet wird</span><select name="scope"><option value="leistung">Tickets, Extras oder Versand</option><option value="gutschein">ein gekaufter Gutschein</option></select></label>}
                    <label className="field"><span>Grund</span><input name="reason" placeholder="z. B. Kulanz, Teilstorno" /></label>
                    <button className="btn sm">{auto ? "Jetzt erstatten" : "Vermerken"}</button>
                    <span className="hint">{auto ? "Tickets bleiben gültig. Stripe zahlt den Betrag auf das ursprüngliche Zahlungsmittel zurück." : "Tickets bleiben gültig. Das Geld selbst bitte vor Ort oder per Überweisung zurückzahlen."}</span>
                  </form>
                </details>
              )}
              {o.status === "paid" && (
                <details>
                  <summary style={{ color: "var(--bad)" }}>Komplett stornieren</summary>
                  <form action={cancelOrder}>
                    <input type="hidden" name="id" value={o.id} />
                    <label className="field"><span>Erstattung in € (leer = {eur(refundable)})</span><input name="amount" inputMode="decimal" placeholder={(refundable / 100).toFixed(2).replace(".", ",")} /></label>
                    <label className="field"><span>Grund</span><input name="reason" placeholder="z. B. Kunde krank" /></label>
                    <label className="field"><span>Zur Sicherheit STORNO eintippen</span><input name="confirm" autoComplete="off" required /></label>
                    <button className="btn sm danger">Alle Tickets ungültig machen</button>
                    <span className="hint">{auto && "Der Betrag geht über Stripe automatisch zurück. "}Eingelöste Gutscheine werden wieder gutgeschrieben.</span>
                  </form>
                </details>
              )}
            </div>
          </section>}

          <section className="ad-card">
            <h3>Interne Notiz</h3>
            <form action={saveOrderNote} className="stack" style={{ gap: 8 }}>
              <input type="hidden" name="id" value={o.id} />
              <textarea className="ad-note" name="note" defaultValue={o.internal_note ?? ""} placeholder="Nur für das Team sichtbar, z. B. Absprachen, Sonderwünsche" />
              {edit && <button className="btn sm">Notiz speichern</button>}
            </form>
          </section>
        </div>
      </div>
    </>
  );
}
