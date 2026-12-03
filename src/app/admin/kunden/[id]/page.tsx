import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Mail, Phone } from "lucide-react";
import { can, requirePerm, scopeFor } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { dateLong, eur, eur0, int, time } from "@/lib/format";
import { customerAccess, LOG_LABEL } from "@/lib/adminlog";
import { AreaFilter } from "@/components/admin/AreaFilter";
import { anonymizeCustomer, saveCustomer, saveCustomerNote } from "../actions";
import "../../detail.css";

const ST: Record<string, [string, string]> = { paid: ["bezahlt", "ok"], pending: ["offen", "warn"], cancelled: ["abgebrochen", ""], expired: ["abgelaufen", ""], refunded: ["storniert", "bad"] };
const OK: Record<string, string> = { gespeichert: "Kundendaten gespeichert.", notiz: "Notiz gespeichert.", anonymisiert: "Persönliche Daten wurden entfernt. Bestellungen bleiben für die Buchhaltung erhalten." };

type Customer = {
  id: string; email: string; first_name: string | null; last_name: string | null; phone: string | null; zip: string | null; city: string | null;
  marketing_optin: boolean; optin_at: string | null; first_source: string | null; created_at: string; updated_at: string | null; note: string | null; tags: string[]; user_id: string | null;
};
type Order = {
  id: string; order_no: string; status: string; area_id: string; created_at: string; subtotal_cents: number; discount_cents: number; total_cents: number; refunded_cents: number;
  order_items: { name: string; quantity: number }[];
  tickets: { id: string; status: string; checked_in_at: string | null; event_id: string; events: { title: string; starts_at: string } }[];
};
type Log = { id: string; action: string; detail: string | null; by_name: string | null; created_at: string; area_id: string | null; order_id: string | null };

export default async function CustomerDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; fehler?: string; anderer?: string; bereich?: string }> }) {
  const staff = await requirePerm("customers");
  const edit = can(staff, "customers.edit");
  const { id } = await params; const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const db = adminDb();
  const { data } = await db.from("customers").select("*").eq("id", id).maybeSingle();
  if (!data || !(await customerAccess(staff, id))) notFound();
  const c = data as Customer;
  const scope = scopeFor(staff, sp.bereich);
  const [{ data: od }, { data: ld }] = await Promise.all([
    db.from("orders").select("id, order_no, status, area_id, created_at, subtotal_cents, discount_cents, total_cents, refunded_cents, order_items(name, quantity), tickets(id, status, checked_in_at, event_id, events(title, starts_at))")
      .eq("customer_id", id).in("area_id", scope.ids).order("created_at", { ascending: false }),
    db.from("admin_log").select("id, action, detail, by_name, created_at, area_id, order_id").eq("customer_id", id).order("created_at", { ascending: false }).limit(100),
  ]);
  const orders = (od ?? []) as unknown as Order[];
  const logs = ((ld ?? []) as Log[]).filter((l) => !l.area_id || scope.ids.includes(l.area_id));
  const paid = orders.filter((o) => o.status === "paid" || o.status === "refunded");
  const revenue = paid.reduce((s, o) => s + o.subtotal_cents - o.discount_cents - o.refunded_cents, 0);
  const tickets = paid.flatMap((o) => o.tickets.filter((t) => t.status === "valid"));
  const name = [c.first_name, c.last_name].filter(Boolean).join(" ") || c.email;
  const areaName = (aid: string) => staff.areas.find((a) => a.id === aid)?.name ?? "–";
  const orderNo = Object.fromEntries(orders.map((o) => [o.id, o.order_no]));

  // Besuche je Veranstaltung
  const visits = Object.values(tickets.reduce<Record<string, { title: string; starts_at: string; n: number; inn: number }>>((m, t) => {
    const v = (m[t.event_id] ??= { title: t.events.title, starts_at: t.events.starts_at, n: 0, inn: 0 });
    v.n++; if (t.checked_in_at) v.inn++;
    return m;
  }, {})).sort((a, b) => b.starts_at.localeCompare(a.starts_at));

  const history = [
    { at: c.created_at, title: "Kundenkonto angelegt", detail: c.first_source, who: null as string | null, sys: true },
    ...paid.map((o) => ({ at: o.created_at, title: `Bestellung ${o.order_no}`, detail: `${areaName(o.area_id)} · ${eur(o.subtotal_cents - o.discount_cents)}`, who: null, sys: true })),
    ...logs.map((l) => ({ at: l.created_at, title: LOG_LABEL[l.action] ?? l.action, detail: [l.order_id ? orderNo[l.order_id] : null, l.detail].filter(Boolean).join(" · "), who: l.by_name, sys: false })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  const anonym = c.email.endsWith("@anonym.invalid");
  const back = `/admin/kunden${sp.bereich ? `?bereich=${sp.bereich}` : ""}`;

  return (
    <>
      <div className="stack" style={{ gap: 8 }}>
        <Link href={back} className="ad-back"><ChevronLeft size={16} />Kunden</Link>
        <div className="ad-head">
          <div className="ad-person">
            <span className="ad-avatar" style={{ width: 52, height: 52, fontSize: "1.1rem" }}>{(c.first_name?.[0] ?? c.email[0]).toUpperCase()}{c.last_name?.[0]?.toUpperCase() ?? ""}</span>
            <div>
              <h1>{name}</h1>
              <div className="ad-sub" style={{ overflowWrap: "anywhere" }}>{c.email}{c.city ? ` · ${[c.zip, c.city].filter(Boolean).join(" ")}` : ""}</div>
            </div>
          </div>
          {!anonym && (
            <div className="row">
              <a className="btn" href={`mailto:${c.email}`}><Mail size={15} />E-Mail</a>
              {c.phone && <a className="btn" href={`tel:${c.phone}`}><Phone size={15} />Anrufen</a>}
            </div>
          )}
        </div>
        {(c.tags.length > 0 || c.marketing_optin) && (
          <div className="ad-tags">
            {c.marketing_optin && <span className="chip ok">Newsletter</span>}
            {c.tags.map((t) => <span key={t} className="chip acc">{t}</span>)}
          </div>
        )}
      </div>
      {sp.ok && OK[sp.ok] && <div className="notice ok">{OK[sp.ok]}</div>}
      {sp.fehler && <div className="notice bad">{sp.fehler}{sp.anderer && <> <Link href={`/admin/kunden/${sp.anderer}`}>Anderes Konto öffnen</Link></>}</div>}

      <AreaFilter staff={staff} path={`/admin/kunden/${c.id}`} current={sp.bereich} />

      <div className="ad-kpis">
        <div className="ad-kpi"><b>{int(paid.length)}</b><small>Bestellungen</small></div>
        <div className="ad-kpi"><b>{int(tickets.length)}</b><small>Tickets</small></div>
        <div className="ad-kpi"><b>{eur0(revenue)}</b><small>Umsatz{scope.selected ? ` ${scope.selected.name}` : ""}</small></div>
        <div className="ad-kpi"><b>{paid[0] ? dateLong(paid[0].created_at).replace(/^\w+\.,\s*/, "") : "–"}</b><small>letzter Kauf</small></div>
      </div>

      <div className="ad-grid">
        <div className="ad-col">
          <section className="ad-card">
            <h3>Bestellungen <small>{scope.label}</small></h3>
            {orders.length === 0 ? <p className="dim">Keine Bestellungen in diesem Bereich.</p> : (
              <div className="tbl-wrap"><table>
                <thead><tr><th>Nummer</th><th>Datum</th>{!scope.selected && <th>Bereich</th>}<th>Inhalt</th><th className="r">Betrag</th><th>Status</th></tr></thead>
                <tbody>{orders.map((o) => (
                  <tr key={o.id}>
                    <td className="mono tt"><Link href={`/admin/bestellungen/${o.id}`}>{o.order_no}</Link></td>
                    <td>{dateLong(o.created_at)}</td>
                    {!scope.selected && <td>{areaName(o.area_id)}</td>}
                    <td className="wrap-cell" style={{ fontSize: ".8rem" }}>{o.order_items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}</td>
                    <td className="r num">{eur(o.subtotal_cents - o.discount_cents)}</td>
                    <td><span className={`chip ${ST[o.status]?.[1] ?? ""}`}>{ST[o.status]?.[0] ?? o.status}</span></td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
          </section>

          {visits.length > 0 && (
            <section className="ad-card">
              <h3>Besuche</h3>
              <div className="ad-items">
                {visits.map((v) => (
                  <div className="it" key={v.title + v.starts_at}>
                    <span>{v.title}<span className="dim"> · {dateLong(v.starts_at)}</span></span>
                    <span className="num">{v.n} Ticket{v.n === 1 ? "" : "s"}{v.inn ? ` · ${v.inn} eingelassen` : ""}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="ad-card late">
            <h3>Verlauf</h3>
            <ul className="ad-log">
              {history.map((e, i) => (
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
            <h3>Kundendaten</h3>
            <form action={saveCustomer} className="ad-form">
              <input type="hidden" name="id" value={c.id} />
              <label className="field"><span>Vorname</span><input name="first_name" defaultValue={c.first_name ?? ""} autoComplete="off" /></label>
              <label className="field"><span>Nachname</span><input name="last_name" defaultValue={c.last_name ?? ""} autoComplete="off" /></label>
              <label className="field full"><span>E-Mail</span><input type="email" name="email" defaultValue={c.email} required autoComplete="off" /></label>
              <label className="field full"><span>Telefon</span><input type="tel" name="phone" defaultValue={c.phone ?? ""} autoComplete="off" /></label>
              <label className="field"><span>PLZ</span><input name="zip" defaultValue={c.zip ?? ""} inputMode="numeric" autoComplete="off" /></label>
              <label className="field"><span>Ort</span><input name="city" defaultValue={c.city ?? ""} autoComplete="off" /></label>
              <label className="field full"><span>Merkmale (mit Komma getrennt)</span><input name="tags" defaultValue={c.tags.join(", ")} placeholder="z. B. VIP, Stammgast, Firma" /></label>
              <label className="check full"><input type="checkbox" name="marketing_optin" defaultChecked={c.marketing_optin} /> Newsletter-Einwilligung{c.optin_at ? ` (seit ${dateLong(c.optin_at)})` : ""}</label>
              {edit && <button className="btn pri full">Speichern</button>}
            </form>
            <dl className="ad-kv" style={{ fontSize: ".8rem" }}>
              <dt>Kunde seit</dt><dd>{dateLong(c.created_at)}</dd>
              <dt>Erste Quelle</dt><dd>{c.first_source ?? "–"}</dd>
              <dt>Konto „Mein Konto“</dt><dd>{c.user_id ? "angemeldet" : "nur Gastbestellung"}</dd>
              {c.updated_at && <><dt>Zuletzt geändert</dt><dd>{dateLong(c.updated_at)}</dd></>}
            </dl>
          </section>

          <section className="ad-card">
            <h3>Interne Notiz</h3>
            <form action={saveCustomerNote} className="stack" style={{ gap: 8 }}>
              <input type="hidden" name="id" value={c.id} />
              <textarea className="ad-note" name="note" defaultValue={c.note ?? ""} placeholder="Nur für das Team, z. B. Allergien, Wünsche, Ansprechpartner" />
              {edit && <button className="btn sm">Notiz speichern</button>}
            </form>
          </section>

          {staff.roles.includes("admin") && !anonym && (
            <section className="ad-card">
              <div className="ad-actions">
                <details>
                  <summary style={{ color: "var(--bad)" }}>Daten löschen (DSGVO)</summary>
                  <form action={anonymizeCustomer}>
                    <input type="hidden" name="id" value={c.id} />
                    <span className="hint">Entfernt Name, E-Mail, Telefon, Adresse und Notizen, auch auf den Tickets. Bestellungen und Umsätze bleiben anonym erhalten. Nicht umkehrbar.</span>
                    <label className="field"><span>Zur Sicherheit LÖSCHEN eintippen</span><input name="confirm" autoComplete="off" required /></label>
                    <button className="btn sm danger">Endgültig anonymisieren</button>
                  </form>
                </details>
              </div>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
