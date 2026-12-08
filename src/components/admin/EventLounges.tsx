import Link from "next/link";
import { adminDb } from "@/lib/supabase/admin";
import { areaLounges } from "@/lib/lounges";
import { eur } from "@/lib/format";
import { saveEventLounge } from "@/app/admin/lounges/actions";

const euroInput = (c: number | null | undefined) => (c ? (c / 100).toFixed(2).replace(".", ",") : "");

/** Verwaltung > Veranstaltung: welche VIP-Lounges sind bei diesem Event buchbar (und zu welchen Preisen). */
export async function EventLounges({ eventId, areaId }: { eventId: string; areaId: string }) {
  const lounges = (await areaLounges([areaId])).filter((l) => l.active);
  const { data } = await adminDb().from("event_table_offers").select("*").eq("event_id", eventId).in("table_id", lounges.map((l) => l.id).concat("00000000-0000-0000-0000-000000000000"));
  const off = new Map(((data ?? []) as { table_id: string; active: boolean; min_spend_cents: number; deposit_cents: number; rent_cents: number | null; booking_mode: string | null }[]).map((o) => [o.table_id, o]));
  return (
    <section className="card pad stack" id="lounges">
      <div className="row between"><h3>VIP-Lounges</h3><Link className="btn sm" href="/admin/lounges">Lounges verwalten</Link></div>
      {lounges.length === 0 ? <p className="muted">Für dieses Haus sind noch keine Lounges angelegt.</p> : (
        <>
          <p className="muted" style={{ fontSize: ".88rem" }}>Häkchen = bei dieser Veranstaltung buchbar. Leere Preisfelder = Standard der Lounge.</p>
          {lounges.map((l) => {
            const o = off.get(l.id);
            return (
              <form key={l.id} action={saveEventLounge} className="row" style={{ gap: 10, flexWrap: "wrap", alignItems: "flex-end", borderTop: "1px solid var(--line)", paddingTop: 10 }}>
                <input type="hidden" name="event_id" value={eventId} /><input type="hidden" name="table_id" value={l.id} />
                <label className="check" style={{ minWidth: 200 }}><input type="checkbox" name="active" defaultChecked={!!o?.active} /> <b>{l.label}</b></label>
                <label className="field" style={{ width: 130 }}><span>Mindestverzehr</span><input name="min_spend" inputMode="decimal" placeholder={eur(l.min_spend_cents)} defaultValue={o && o.min_spend_cents !== l.min_spend_cents ? euroInput(o.min_spend_cents) : ""} /></label>
                <label className="field" style={{ width: 110 }}><span>Miete</span><input name="rent" inputMode="decimal" placeholder={l.rent_cents ? eur(l.rent_cents) : "–"} defaultValue={euroInput(o?.rent_cents)} /></label>
                <label className="field" style={{ width: 110 }}><span>Anzahlung</span><input name="deposit" inputMode="decimal" placeholder={eur(l.deposit_cents)} defaultValue={o && o.deposit_cents !== l.deposit_cents ? euroInput(o.deposit_cents) : ""} /></label>
                <label className="field" style={{ width: 150 }}><span>Buchung</span><select name="booking_mode" defaultValue={o?.booking_mode ?? ""}><option value="">wie Lounge ({l.booking_mode === "request" ? "Anfrage" : "online"})</option><option value="online">online</option><option value="request">nur Anfrage</option></select></label>
                <button className="btn sm">Speichern</button>
              </form>
            );
          })}
        </>
      )}
    </section>
  );
}
