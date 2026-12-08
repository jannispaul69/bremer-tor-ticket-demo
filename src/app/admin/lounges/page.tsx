import Link from "next/link";
import { requirePerm, scopeFor } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { AreaFilter } from "@/components/admin/AreaFilter";
import { ImageListField } from "@/components/admin/ImageListField";
import { areaLounges, type Lounge } from "@/lib/lounges";
import { eur } from "@/lib/format";
import { saveLounge } from "./actions";

export const dynamic = "force-dynamic";
const euroInput = (c: number) => (c ? (c / 100).toFixed(2).replace(".", ",") : "");

export default async function LoungesAdmin({ searchParams }: { searchParams: Promise<{ bereich?: string; ok?: string; fehler?: string; neu?: string }> }) {
  const staff = await requirePerm("tables");
  const sp = await searchParams;
  const scope = scopeFor(staff, sp.bereich);
  const back = sp.bereich ? `/admin/lounges?bereich=${sp.bereich}` : "/admin/lounges";
  const [lounges, { data: zones }] = await Promise.all([
    areaLounges(scope.ids),
    adminDb().from("vip_zones").select("id, area_id, name").in("area_id", scope.ids).eq("active", true).order("sort"),
  ]);
  const areas = staff.areas.filter((a) => scope.ids.includes(a.id));
  const an = (id: string) => areas.find((a) => a.id === id)?.name ?? "–";

  return (
    <>
      <div><h1>VIP-Lounges</h1><div className="ad-scope">{scope.label}</div></div>
      <AreaFilter staff={staff} path="/admin/lounges" current={sp.bereich} />
      {sp.ok && <p className="chip ok" style={{ alignSelf: "flex-start" }}>Gespeichert.</p>}
      {sp.fehler === "name" && <p className="chip bad" style={{ alignSelf: "flex-start" }}>Bitte einen Namen angeben.</p>}
      <p className="muted" style={{ maxWidth: "75ch" }}>
        Lounges mit Bildern, Beschreibung, Bedingungen und Preisen je Haus. In der Veranstaltung unter „VIP-Lounges“ wählt ihr, welche Lounge dort buchbar ist
        (Preise je Event abweichend möglich). Gäste buchen online mit Anzahlung oder schicken eine Anfrage, je nach Einstellung.
        Eine Lounge funktioniert auch als VIP-Tisch: QR-Code und VIP-Service laufen über <Link href="/admin/vip">VIP-Service</Link>.
      </p>

      {lounges.map((l) => <LoungeForm key={l.id} l={l} areas={areas} zones={(zones ?? []) as Z[]} back={back} />)}
      {lounges.length === 0 && <p className="muted">Noch keine Lounges angelegt.</p>}

      <details className="card pad stack" open={!lounges.length || !!sp.neu}>
        <summary className="row between"><h3>Neue Lounge anlegen</h3><span className="btn sm pri">Neu</span></summary>
        <LoungeForm areas={areas} zones={(zones ?? []) as Z[]} back={back} bare />
      </details>

      {lounges.length > 0 && (
        <div className="tbl-wrap"><table><thead><tr><th>Lounge</th><th>Haus</th><th className="r">Personen</th><th className="r">Mindestverzehr</th><th className="r">Miete</th><th className="r">Anzahlung</th><th>Buchung</th></tr></thead>
          <tbody>{lounges.map((l) => (
            <tr key={l.id}><td className="tt"><a href={`#l-${l.id}`}>{l.label}</a>{!l.active && " (inaktiv)"}</td><td>{an(l.area_id)}</td><td className="r">{l.seats ?? "–"}</td>
              <td className="r num">{eur(l.min_spend_cents)}</td><td className="r num">{l.rent_cents ? eur(l.rent_cents) : "–"}</td><td className="r num">{l.deposit_cents ? eur(l.deposit_cents) : "–"}</td>
              <td>{l.booking_mode === "request" ? "Anfrage" : "online"}</td></tr>
          ))}</tbody></table></div>
      )}
    </>
  );
}

type Z = { id: string; area_id: string; name: string };
type A = { id: string; name: string };

function LoungeForm({ l, areas, zones, back, bare }: { l?: Lounge; areas: A[]; zones: Z[]; back: string; bare?: boolean }) {
  const body = (
    <form action={saveLounge} className="stack">
      {l && <input type="hidden" name="id" value={l.id} />}
      <input type="hidden" name="back" value={back} />
      <div className="grid3">
        <label className="field"><span>Name *</span><input name="label" required maxLength={80} defaultValue={l?.label} placeholder="VIP-Lounge Empore" /></label>
        <label className="field"><span>Haus</span><select name="area_id" defaultValue={l?.area_id ?? areas[0]?.id}>{areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
        <label className="field"><span>Ecke (VIP-Service)</span>
          <select name="zone_id" defaultValue={l?.zone_id ?? ""}>
            {!l && <option value="">eigene Ecke anlegen</option>}
            {zones.map((z) => <option key={z.id} value={z.id}>{z.name}{areas.length > 1 ? ` · ${areas.find((a) => a.id === z.area_id)?.name ?? ""}` : ""}</option>)}
          </select></label>
        <label className="field"><span>Personen bis</span><input type="number" name="seats" min={1} max={500} defaultValue={l?.seats ?? ""} /></label>
        <label className="field"><span>Mindestverzehr (€)</span><input name="min_spend" inputMode="decimal" defaultValue={euroInput(l?.min_spend_cents ?? 0)} placeholder="800,00" /></label>
        <label className="field"><span>Miete (€, optional)</span><input name="rent" inputMode="decimal" defaultValue={euroInput(l?.rent_cents ?? 0)} placeholder="0,00" /></label>
        <label className="field"><span>Anzahlung online (€)</span><input name="deposit" inputMode="decimal" defaultValue={euroInput(l?.deposit_cents ?? 0)} placeholder="200,00" /></label>
        <label className="field"><span>Buchung</span><select name="booking_mode" defaultValue={l?.booking_mode ?? "online"}><option value="online">online mit Anzahlung</option><option value="request">nur auf Anfrage</option></select></label>
        <label className="field"><span>Reihenfolge</span><input type="number" name="sort" defaultValue={l?.sort ?? 0} /></label>
      </div>
      <label className="field"><span>Beschreibung (was ist dabei?)</span><textarea name="description" rows={3} defaultValue={l?.description ?? ""} placeholder="Eigene Lounge auf der Empore mit Blick auf die Bühne, Obstteller inklusive, eigener Service." /></label>
      <label className="field"><span>Bedingungen</span><textarea name="conditions" rows={2} defaultValue={l?.conditions ?? ""} placeholder="800 € Mindestverzehr, Anzahlung wird angerechnet. Eintritt nicht enthalten. Ab 21 Jahren." /></label>
      <div className="field"><span>Bilder (erstes Bild = Titelbild)</span><ImageListField initial={l?.images ?? []} /></div>
      <label className="check"><input type="checkbox" name="active" defaultChecked={l?.active ?? true} /> aktiv</label>
      <button className="btn pri" style={{ alignSelf: "flex-start" }}>{l ? "Speichern" : "Lounge anlegen"}</button>
    </form>
  );
  if (bare) return body;
  return (
    <section className="card pad stack" id={`l-${l!.id}`}>
      <div className="row between"><h3>{l!.label}</h3>{!l!.active && <span className="chip">inaktiv</span>}</div>
      {body}
    </section>
  );
}
