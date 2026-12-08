import Link from "next/link";
import { requirePerm, scopeFor } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { AreaFilter } from "@/components/admin/AreaFilter";
import { dateLong, eur0, int } from "@/lib/format";

type Row = { customer_id: string; email: string; first_name: string | null; last_name: string | null; zip: string | null; city: string | null; marketing_optin: boolean; orders: number; tickets: number; revenue_cents: number; first_order: string; last_order: string; first_source: string | null; total_count: number };

export default async function Customers({ searchParams }: { searchParams: Promise<{ bereich?: string; optin?: string; q?: string; seite?: string }> }) {
  const staff = await requirePerm("customers");
  const sp = await searchParams;
  const scope = scopeFor(staff, sp.bereich);
  const page = Math.max(1, Number(sp.seite) || 1);
  const { data } = await adminDb().rpc("report_customers", { p_area_ids: scope.ids, p_optin_only: !!sp.optin, p_search: sp.q?.trim() || null, p_limit: 100, p_offset: (page - 1) * 100 });
  const rows = (data ?? []) as Row[];
  const total = rows[0]?.total_count ?? 0;
  const qs = (extra: Record<string, string>) => `/admin/kunden?${new URLSearchParams({ ...(sp.bereich ? { bereich: sp.bereich } : {}), ...(sp.optin ? { optin: "1" } : {}), ...(sp.q ? { q: sp.q } : {}), ...extra })}`;
  return (
    <>
      <div className="row between"><div><h1>Kunden</h1><div className="ad-scope">{scope.label}</div></div>
        <a className="btn" href={`/api/admin/export?typ=kunden${sp.bereich ? `&bereich=${sp.bereich}` : ""}${sp.optin ? "&optin=1" : ""}`}>CSV-Export{sp.optin ? " (Newsletter)" : ""}</a></div>
      <AreaFilter staff={staff} path="/admin/kunden" current={sp.bereich} extra={{ optin: sp.optin, q: sp.q }} />
      <form className="row" action="/admin/kunden">
        {sp.bereich && <input type="hidden" name="bereich" value={sp.bereich} />}
        <input name="q" defaultValue={sp.q} placeholder="E-Mail oder Nachname" style={{ maxWidth: 300 }} />
        <label className="check"><input type="checkbox" name="optin" value="1" defaultChecked={!!sp.optin} /> nur mit Newsletter-Einwilligung</label>
        <button className="btn">Filtern</button><span className="dim">{int(total)} Kund:innen</span>
      </form>
      <div className="tbl-wrap"><table>
        <thead><tr><th>Name</th><th>E-Mail</th><th>Ort</th><th className="r">Bestellungen</th><th className="r">Tickets</th><th className="r">Umsatz</th><th>Erstkauf</th><th>Letzter Kauf</th><th>Quelle</th><th>Newsletter</th><th></th></tr></thead>
        <tbody>{rows.map((c) => (
          <tr key={c.customer_id}>
            <td className="tt"><Link href={`/admin/kunden/${c.customer_id}${sp.bereich ? `?bereich=${sp.bereich}` : ""}`}>{[c.first_name, c.last_name].filter(Boolean).join(" ") || "–"}</Link></td><td>{c.email}</td><td>{[c.zip, c.city].filter(Boolean).join(" ") || "–"}</td>
            <td className="r num">{int(c.orders)}</td><td className="r num">{int(c.tickets)}</td><td className="r num">{eur0(c.revenue_cents)}</td>
            <td>{dateLong(c.first_order)}</td><td>{dateLong(c.last_order)}</td><td>{c.first_source ?? "–"}</td>
            <td>{c.marketing_optin ? <span className="chip ok">ja</span> : <span className="chip">nein</span>}</td>
            <td><Link className="btn sm" href={`/admin/kunden/${c.customer_id}${sp.bereich ? `?bereich=${sp.bereich}` : ""}`}>Öffnen</Link></td>
          </tr>
        ))}</tbody>
      </table></div>
      <div className="row">
        {page > 1 && <Link className="btn sm" href={qs({ seite: String(page - 1) })}>Zurück</Link>}
        {total > page * 100 && <Link className="btn sm" href={qs({ seite: String(page + 1) })}>Weiter</Link>}
      </div>
      <p className="dim" style={{ fontSize: ".8rem" }}>Newsletter nur an Kund:innen mit Einwilligung senden. Die Einwilligung gilt für Bremer Tor Tickets insgesamt (Annahme, siehe README).</p>
    </>
  );
}
