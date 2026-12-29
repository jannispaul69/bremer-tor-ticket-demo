import { requirePerm, scopeFor } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { AreaFilter } from "@/components/admin/AreaFilter";
import type { Addon } from "@/lib/types";
import { upsertAddon } from "../actions";

const euroInput = (c: number) => (c / 100).toFixed(2).replace(".", ",");

export default async function Extras({ searchParams }: { searchParams: Promise<{ bereich?: string }> }) {
  const staff = await requirePerm("addons");
  const sp = await searchParams;
  const scope = scopeFor(staff, sp.bereich);
  const { data } = await adminDb().from("addons").select("*").in("area_id", scope.ids).is("event_id", null).order("sort");
  const addons = (data ?? []) as Addon[];
  return (
    <>
      <div><h1>Extras</h1><div className="ad-scope">{scope.label}</div>
        <p className="muted" style={{ maxWidth: "70ch" }}>Extras werden auf jeder Veranstaltungsseite des Bereichs zum Dazubuchen angeboten und erscheinen auf dem Ticket, damit der Einlass sie sieht.</p></div>
      <AreaFilter staff={staff} path="/admin/extras" current={sp.bereich} />
      {staff.areas.filter((a) => scope.ids.includes(a.id)).map((area) => (
        <section className="card pad stack" key={area.id}>
          <h3><i className="dot" style={{ background: area.accent, marginRight: 8 }} />{area.name}</h3>
          {addons.filter((a) => a.area_id === area.id).map((a) => <AddonForm key={a.id} a={a} areaId={area.id} />)}
          <details><summary className="btn sm" style={{ listStyle: "none", display: "inline-flex" }}>Extra hinzufügen</summary><div style={{ marginTop: 10 }}><AddonForm areaId={area.id} /></div></details>
        </section>
      ))}
    </>
  );
}

function AddonForm({ a, areaId }: { a?: Addon; areaId: string }) {
  return (
    <form action={upsertAddon} className="row" style={{ alignItems: "flex-end", borderTop: a ? "1px solid var(--line)" : undefined, paddingTop: a ? 10 : 0 }}>
      {a && <input type="hidden" name="id" value={a.id} />}
      <input type="hidden" name="area_id" value={areaId} />
      <input type="hidden" name="sort" value={a?.sort ?? 99} />
      <label className="field" style={{ minWidth: 200 }}><span>Name</span><input name="name" required defaultValue={a?.name} /></label>
      <label className="field" style={{ minWidth: 220, flex: 1 }}><span>Beschreibung</span><input name="description" defaultValue={a?.description ?? ""} /></label>
      <label className="field" style={{ width: 90 }}><span>Preis €</span><input name="price" required defaultValue={a ? euroInput(a.price_cents) : ""} /></label>
      <label className="field" style={{ width: 100 }}><span>Kontingent</span><input name="capacity" type="number" min={0} defaultValue={a?.capacity ?? ""} placeholder="∞" /></label>
      <label className="field" style={{ width: 90 }}><span>MwSt.</span><select name="vat_rate" defaultValue={a?.vat_rate ?? 19}><option value={19}>19 %</option><option value={7}>7 %</option></select></label>
      <label className="check"><input type="checkbox" name="per_ticket" defaultChecked={a?.per_ticket} /> je Person max. 1</label>
      <label className="check"><input type="checkbox" name="active" defaultChecked={a ? a.active : true} /> aktiv</label>
      <button className="btn sm pri">{a ? "Speichern" : "Anlegen"}</button>
    </form>
  );
}
