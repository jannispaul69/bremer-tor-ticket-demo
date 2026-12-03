import { TICKET_DESIGNS, DEFAULT_TICKET_DESIGN, designAsset } from "@/lib/ticketDesigns";

/** Auswahl des Ticket-Designs je Event (Radio-Kacheln mit Vorschau). */
export function TicketDesignPicker({ value }: { value?: string | null }) {
  const cur = value ?? DEFAULT_TICKET_DESIGN;
  return (
    <fieldset className="field td-pick">
      <span>Ticket-Design (digital, Wallet, Druck)</span>
      <div className="td-grid">
        {TICKET_DESIGNS.map((d) => (
          <label key={d.key} className="td-opt" style={{ ["--accent" as string]: d.accent }}>
            <input type="radio" name="ticket_design" value={d.key} defaultChecked={cur === d.key} />
            <span className="td-img" style={{ backgroundImage: `url('${designAsset(d.key, "digital.webp")}')` }} />
            <b>{d.label}</b>
            <small className="dim">{d.hint}</small>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
