import { requirePerm } from "@/lib/staff";
import { EventFields } from "@/components/admin/EventForm";
import { createEvent } from "../actions";

export default async function NewEvent({ searchParams }: { searchParams: Promise<{ bereich?: string; fehler?: string }> }) {
  const staff = await requirePerm("events");
  const sp = await searchParams;
  const pre = staff.areas.find((a) => a.slug === sp.bereich)?.id;
  return (
    <form action={createEvent} className="stack lg">
      <div><div className="label">Veranstaltungen</div><h1>Neue Veranstaltung</h1></div>
      {sp.fehler && <div className="notice bad">Titel und Beginn sind Pflicht.</div>}
      <div className="card pad stack">
        <label className="field"><span>Bereich *</span>
          <select name="area_id" required defaultValue={pre}>{staff.areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
        </label>
        <EventFields />
        <div className="grid2">
          <label className="field"><span>Preis erste Ticketkategorie (€)</span><input name="price" inputMode="decimal" defaultValue="15,00" /></label>
          <label className="field"><span>Kontingent</span><input type="number" name="capacity" defaultValue={200} min={0} /></label>
        </div>
        <p className="dim" style={{ fontSize: ".82rem" }}>Die Veranstaltung wird als Entwurf angelegt. Weitere Kategorien, Pakete und die Freigabe zum Verkauf im nächsten Schritt.</p>
        <button className="btn pri" style={{ alignSelf: "flex-start" }}>Anlegen</button>
      </div>
    </form>
  );
}
