import Link from "next/link";
import { requirePerm, scopeFor } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { AreaFilter } from "@/components/admin/AreaFilter";
import { dateLong, eur, time } from "@/lib/format";
import { refundOrder, resendConfirmation } from "../actions";

const ST: Record<string, [string, string]> = { paid: ["bezahlt", "ok"], pending: ["offen", "warn"], cancelled: ["abgebrochen", ""], expired: ["abgelaufen", ""], refunded: ["erstattet", "bad"] };

export default async function Orders({ searchParams }: { searchParams: Promise<{ bereich?: string; q?: string; status?: string; seite?: string }> }) {
  const staff = await requirePerm("orders");
  const sp = await searchParams;
  const scope = scopeFor(staff, sp.bereich);
  const page = Math.max(1, Number(sp.seite) || 1);
  const status = sp.status ?? "paid";
  let q = adminDb().from("orders")
    .select("id, order_no, status, total_cents, subtotal_cents, discount_cents, voucher_cents, created_at, payment_method, utm_source, channel, area_id, customers!inner(email, first_name, last_name), order_items(name, quantity)", { count: "exact" })
    .in("area_id", scope.ids).order("created_at", { ascending: false }).range((page - 1) * 50, page * 50 - 1);
  if (status !== "alle") q = q.eq("status", status);
  const term = sp.q?.trim();
  if (term) {
    if (/^BTT-\d+$/i.test(term)) q = q.eq("order_no", term.toUpperCase());
    else q = q.or(`email.ilike.%${term.replace(/[,%()]/g, "")}%,last_name.ilike.%${term.replace(/[,%()]/g, "")}%`, { referencedTable: "customers" });
  }
  const { data, count } = await q;
  const rows = (data ?? []) as unknown as { id: string; order_no: string; status: string; total_cents: number; subtotal_cents: number; discount_cents: number; voucher_cents: number; created_at: string; payment_method: string | null; utm_source: string | null; channel: string | null; area_id: string; customers: { email: string; first_name: string | null; last_name: string | null }; order_items: { name: string; quantity: number }[] }[];
  const base = (extra: Record<string, string>) => `/admin/bestellungen?${new URLSearchParams({ ...(sp.bereich ? { bereich: sp.bereich } : {}), ...(sp.q ? { q: sp.q } : {}), status, ...extra })}`;
  return (
    <>
      <div className="row between"><div><div className="label">Bestellungen</div><h1>{scope.label}</h1></div>
        <a className="btn" href={`/api/admin/export?typ=bestellungen${sp.bereich ? `&bereich=${sp.bereich}` : ""}`}>CSV-Export</a></div>
      <AreaFilter staff={staff} path="/admin/bestellungen" current={sp.bereich} extra={{ status, q: sp.q }} />
      <form className="row" action="/admin/bestellungen">
        {sp.bereich && <input type="hidden" name="bereich" value={sp.bereich} />}
        <input name="q" defaultValue={sp.q} placeholder="Bestellnummer, E-Mail oder Nachname" style={{ maxWidth: 340 }} />
        <select name="status" defaultValue={status} style={{ maxWidth: 160 }}>
          <option value="paid">bezahlt</option><option value="pending">offen</option><option value="refunded">erstattet</option><option value="alle">alle</option>
        </select>
        <button className="btn">Suchen</button>
        <span className="dim">{count ?? 0} Treffer</span>
      </form>
      <div className="tbl-wrap"><table>
        <thead><tr><th>Nummer</th><th>Datum</th>{!scope.selected && <th>Bereich</th>}<th>Kunde</th><th>Inhalt</th><th>Herkunft</th><th>Zahlart</th><th className="r">Betrag</th><th>Status</th><th></th></tr></thead>
        <tbody>
          {rows.map((o) => (
            <tr key={o.id}>
              <td className="mono tt">{o.order_no}</td>
              <td>{dateLong(o.created_at)} {time(o.created_at)}</td>
              {!scope.selected && <td>{staff.areas.find((a) => a.id === o.area_id)?.name}</td>}
              <td>{[o.customers.first_name, o.customers.last_name].filter(Boolean).join(" ")}<div className="dim" style={{ fontSize: ".78rem" }}>{o.customers.email}</div></td>
              <td className="wrap-cell" style={{ fontSize: ".8rem" }}>{o.order_items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}</td>
              <td>{o.utm_source ?? o.channel ?? "–"}</td>
              <td>{o.payment_method ?? "–"}</td>
              <td className="r num">{eur(o.subtotal_cents - o.discount_cents)}{o.voucher_cents > 0 && <div className="dim" style={{ fontSize: ".75rem" }}>davon Gutschein {eur(o.voucher_cents)}</div>}</td>
              <td><span className={`chip ${ST[o.status]?.[1] ?? ""}`}>{ST[o.status]?.[0] ?? o.status}</span></td>
              <td>
                {o.status === "paid" && (
                  <details><summary className="btn sm ghost" style={{ listStyle: "none" }}>Aktionen</summary>
                    <div className="stack" style={{ marginTop: 8, minWidth: 220 }}>
                      <form action={resendConfirmation}><input type="hidden" name="id" value={o.id} /><button className="btn sm block">Bestätigung erneut senden</button></form>
                      <form action={refundOrder} className="stack" style={{ gap: 6 }}>
                        <input type="hidden" name="id" value={o.id} />
                        <input name="confirm" placeholder="STORNO eintippen" />
                        <button className="btn sm danger block">Stornieren (Tickets ungültig)</button>
                        <span className="dim" style={{ fontSize: ".75rem", whiteSpace: "normal" }}>Geld bitte im Zahlungsanbieter erstatten.</span>
                      </form>
                    </div>
                  </details>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table></div>
      <div className="row">
        {page > 1 && <Link className="btn sm" href={base({ seite: String(page - 1) })}>Zurück</Link>}
        {(count ?? 0) > page * 50 && <Link className="btn sm" href={base({ seite: String(page + 1) })}>Weiter</Link>}
      </div>
    </>
  );
}
