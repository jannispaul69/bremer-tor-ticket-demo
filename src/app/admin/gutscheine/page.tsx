import { requirePerm, scopeFor } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { AreaFilter } from "@/components/admin/AreaFilter";
import { dateLong, eur, eur0, int } from "@/lib/format";
import { createDiscount, markVoucherShipped, toggleDiscount } from "../actions";
import { designOf, VOUCHER_DELIVERY } from "@/lib/voucherDesigns";

export default async function VouchersAdmin({ searchParams }: { searchParams: Promise<{ bereich?: string; q?: string }> }) {
  const staff = await requirePerm("vouchers");
  const sp = await searchParams;
  const scope = scopeFor(staff, sp.bereich);
  const db = adminDb();
  let vq = db.from("vouchers").select("code, area_id, initial_cents, balance_cents, status, recipient_name, created_at, expires_at, design, delivery, shipped_at").in("area_id", scope.ids).neq("status", "pending").order("created_at", { ascending: false }).limit(200);
  if (sp.q) vq = vq.ilike("code", `%${sp.q.trim().replace(/[%,]/g, "")}%`);
  const [{ data: vs }, { data: dcs }, { data: post }] = await Promise.all([vq, db.from("discount_codes").select("*").in("area_id", scope.ids).order("code"),
    db.from("vouchers").select("code, area_id, initial_cents, recipient_name, message, design, ship_to, created_at").in("area_id", scope.ids).eq("delivery", "post").is("shipped_at", null).neq("status", "pending").neq("status", "cancelled").order("created_at")]);
  const toShip = (post ?? []) as { code: string; area_id: string; initial_cents: number; recipient_name: string | null; message: string | null; design: string; ship_to: { name: string; street: string; zip: string; city: string } | null; created_at: string }[];
  const vouchers = vs ?? [];
  const sold = vouchers.reduce((s, v) => s + v.initial_cents, 0);
  const open = vouchers.filter((v) => v.status === "active").reduce((s, v) => s + v.balance_cents, 0);
  const an = (id: string) => staff.areas.find((a) => a.id === id)?.name;
  return (
    <>
      <div><h1>Gutscheine & Rabatte</h1><div className="ad-scope">{scope.label}</div></div>
      <AreaFilter staff={staff} path="/admin/gutscheine" current={sp.bereich} />
      <div className="kpis">
        <div className="kpi"><span className="label">Gutscheine (letzte 200)</span><b>{int(vouchers.length)}</b></div>
        <div className="kpi"><span className="label">Verkaufswert</span><b>{eur0(sold)}</b></div>
        <div className="kpi"><span className="label">Offenes Guthaben</span><b>{eur0(open)}</b><small>Verbindlichkeit bis zur Einlösung</small></div>
      </div>

      {toShip.length > 0 && (
        <section className="card pad stack">
          <h3>Gutscheinkarten verschicken ({toShip.length})</h3>
          <p className="dim" style={{ fontSize: ".85rem" }}>Karte im gewählten Design drucken (Bestellung öffnen, „Ansehen und drucken“) und an diese Adresse schicken.</p>
          <div className="tbl-wrap"><table><thead><tr><th>Code</th><th>Design</th><th className="r">Wert</th><th>Empfänger</th><th>Adresse</th><th>Bestellt</th><th></th></tr></thead>
            <tbody>{toShip.map((v) => (
              <tr key={v.code}><td className="mono tt">{v.code}</td><td>{designOf(v.design).name}</td><td className="r num">{eur(v.initial_cents)}</td>
                <td>{v.recipient_name ?? "–"}</td><td>{v.ship_to ? `${v.ship_to.name}, ${v.ship_to.street}, ${v.ship_to.zip} ${v.ship_to.city}` : "–"}</td><td>{dateLong(v.created_at)}</td>
                <td><form action={markVoucherShipped}><input type="hidden" name="code" value={v.code} /><button className="btn sm pri">Verschickt</button></form></td></tr>
            ))}</tbody></table></div>
        </section>
      )}

      <section className="card pad stack" id="neu">
        <h3>Rabattcodes</h3>
        <div className="tbl-wrap"><table><thead><tr><th>Code</th>{!scope.selected && <th>Bereich</th>}<th>Rabatt</th><th className="r">Genutzt</th><th>Gültig bis</th><th>Status</th><th></th></tr></thead>
          <tbody>{(dcs ?? []).map((d) => (
            <tr key={d.id}><td className="mono tt">{d.code}</td>{!scope.selected && <td>{an(d.area_id)}</td>}<td>{d.percent_off ? `${d.percent_off} %` : eur(d.amount_off_cents)}</td>
              <td className="r num">{d.uses}{d.max_uses ? ` / ${d.max_uses}` : ""}</td><td>{d.valid_until ? dateLong(d.valid_until) : "–"}</td>
              <td>{d.active ? <span className="chip ok">aktiv</span> : <span className="chip">aus</span>}</td>
              <td><form action={toggleDiscount}><input type="hidden" name="id" value={d.id} /><button className="btn sm">{d.active ? "Deaktivieren" : "Aktivieren"}</button></form></td></tr>
          ))}</tbody></table></div>
        <form action={createDiscount} className="row" style={{ alignItems: "flex-end" }}>
          <label className="field"><span>Bereich</span><select name="area_id" defaultValue={scope.selected?.id}>{staff.areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
          <label className="field"><span>Code</span><input name="code" required placeholder="SOMMER10" style={{ textTransform: "uppercase" }} /></label>
          <label className="field"><span>Art</span><select name="kind"><option value="percent">Prozent</option><option value="amount">Betrag €</option></select></label>
          <label className="field" style={{ width: 90 }}><span>Wert</span><input name="value" required /></label>
          <label className="field" style={{ width: 110 }}><span>Max. Nutzungen</span><input name="max_uses" type="number" min={1} /></label>
          <label className="field"><span>Gültig bis</span><input name="valid_until" type="date" /></label>
          <button className="btn pri">Anlegen</button>
        </form>
      </section>

      <section className="card pad stack">
        <div className="row between"><h3>Wertgutscheine</h3>
          <form className="row" action="/admin/gutscheine">{sp.bereich && <input type="hidden" name="bereich" value={sp.bereich} />}<input name="q" placeholder="Code suchen" defaultValue={sp.q} style={{ maxWidth: 200 }} /><button className="btn sm">Suchen</button></form></div>
        <div className="tbl-wrap"><table><thead><tr><th>Code</th>{!scope.selected && <th>Bereich</th>}<th>Verkauft</th><th>Für</th><th>Design / Versand</th><th className="r">Wert</th><th className="r">Rest</th><th>Status</th><th>Gültig bis</th></tr></thead>
          <tbody>{vouchers.map((v) => (
            <tr key={v.code}><td className="mono tt">{v.code}</td>{!scope.selected && <td>{an(v.area_id)}</td>}<td>{dateLong(v.created_at)}</td><td>{v.recipient_name ?? "–"}</td>
              <td>{designOf(v.design).name} · {VOUCHER_DELIVERY[v.delivery as keyof typeof VOUCHER_DELIVERY]?.name ?? v.delivery}{v.delivery === "post" ? (v.shipped_at ? " ✓" : " (offen)") : ""}</td>
              <td className="r num">{eur(v.initial_cents)}</td><td className="r num">{eur(v.balance_cents)}</td>
              <td><span className={`chip ${v.status === "active" ? "ok" : ""}`}>{({ active: "aktiv", used: "eingelöst", cancelled: "storniert" } as Record<string, string>)[v.status] ?? v.status}</span></td>
              <td>{v.expires_at ? dateLong(v.expires_at) : "–"}</td></tr>
          ))}</tbody></table></div>
      </section>
    </>
  );
}
