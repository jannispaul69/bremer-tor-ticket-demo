import { toLocalInput } from "@/lib/format";
import type { EventRow } from "@/lib/types";
import { TicketDesignPicker } from "./TicketDesignPicker";

const CATS = ["Party", "Konzert", "Essen & Genuss", "Ausflug", "Feiertage", "Festival", "Comedy", "Sonstiges"];

export function EventFields({ e }: { e?: Partial<EventRow> }) {
  return (
    <div className="stack">
      <div className="grid2">
        <label className="field"><span>Titel *</span><input name="title" required defaultValue={e?.title} /></label>
        <label className="field"><span>Untertitel</span><input name="subtitle" defaultValue={e?.subtitle ?? ""} /></label>
        <label className="field"><span>Beginn *</span><input type="datetime-local" name="starts_at" required defaultValue={toLocalInput(e?.starts_at)} /></label>
        <label className="field"><span>Einlass</span><input type="datetime-local" name="doors_at" defaultValue={toLocalInput(e?.doors_at)} /></label>
        <label className="field"><span>Ende</span><input type="datetime-local" name="ends_at" defaultValue={toLocalInput(e?.ends_at)} /></label>
        <label className="field"><span>Kategorie</span><select name="category" defaultValue={e?.category ?? "Party"}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="field"><span>Ort / Location</span><input name="venue" defaultValue={e?.venue ?? ""} /></label>
        <label className="field"><span>Stadt</span><input name="city" defaultValue={e?.city ?? ""} /></label>
        <label className="field" style={{ gridColumn: "1 / -1" }}><span>Adresse für die Navigation (leer = Adresse des Hauses)</span><input name="address" placeholder="z. B. Achterdiek 2, 28359 Bremen" defaultValue={e?.address ?? ""} /></label>
        <label className="field"><span>Vorverkauf ab (leer = sofort)</span><input type="datetime-local" name="sales_start_at" defaultValue={toLocalInput(e?.sales_start_at)} /></label>
        <label className="field"><span>Vorverkauf bis (leer = bis Ende)</span><input type="datetime-local" name="sales_end_at" defaultValue={toLocalInput(e?.sales_end_at)} /></label>
        <label className="field"><span>Mindestalter</span><input type="number" name="min_age" min={0} defaultValue={e?.min_age ?? ""} /></label>
        <label className="field"><span>Max. Tickets je Bestellung</span><input type="number" name="max_per_order" min={1} max={100} defaultValue={e?.max_per_order ?? 10} /></label>
        <label className="field"><span>MwSt. auf Eintritt (7 % nur nach Freigabe durch den Steuerberater)</span><select name="vat_rate" defaultValue={(e as { vat_rate?: number } | undefined)?.vat_rate ?? 19}><option value={19}>19 % (Party, Standard)</option><option value={7}>7 % (Konzert)</option></select></label>
        <label className="field"><span>Erinnerungsmail (Std. vorher, 0 = aus)</span><input type="number" name="remind_hours" min={0} max={168} defaultValue={(e as { remind_hours?: number } | undefined)?.remind_hours ?? 24} /></label>
      </div>
      <TicketDesignPicker value={e?.ticket_design} />
      <label className="field"><span>Bild-URL (16:9, mind. 1600 px breit; leer = Motiv des Ticket-Designs)</span><input type="url" name="image_url" defaultValue={e?.image_url ?? ""} /></label>
      <label className="field"><span>Vorverkauf & Abendkasse (erscheint auf der Eventseite neben dem Ticketkauf)</span><textarea name="presale_info" rows={3} placeholder="z. B. Tickets auch im Bremer Tor erhältlich. Abendkasse ab 19 Uhr, nur Barzahlung." defaultValue={e?.presale_info ?? ""} /></label>
      <label className="field"><span>Beschreibung</span><textarea name="description" rows={5} defaultValue={e?.description ?? ""} /></label>
    </div>
  );
}
