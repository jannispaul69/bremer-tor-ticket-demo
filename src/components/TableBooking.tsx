"use client";
import { useState } from "react";
import { Users } from "lucide-react";
import { eur } from "@/lib/format";

type T = { table_id: string; label: string; seats: number | null; description: string | null; min_spend_cents: number; deposit_cents: number; available: boolean;
  kind?: "table" | "lounge"; images?: string[]; conditions?: string | null; rent_cents?: number };
type Z = { id: string; name: string; tables: T[] };

export function TableBooking({ eventId, zones, initial = null }: { eventId: string; zones: Z[]; initial?: string | null }) {
  const all = zones.flatMap((z) => z.tables.map((t) => ({ ...t, zone: z.name })));
  const [sel, setSel] = useState<string | null>(initial);
  const [guests, setGuests] = useState(4);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const t = all.find((x) => x.table_id === sel);
  const maxGuests = t?.seats ?? 20;

  async function submit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (!t) return;
    setBusy(true); setErr(null);
    const f = new FormData(ev.currentTarget);
    const g = (k: string) => String(f.get(k) ?? "").trim();
    const res = await fetch("/api/tisch", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        event_id: eventId, table_id: t.table_id, guests: Math.min(guests, maxGuests), note: g("note") || undefined,
        customer: { email: g("email"), first_name: g("first_name"), last_name: g("last_name"), phone: g("phone"), marketing_optin: f.get("optin") === "on" },
        accept_terms: f.get("terms") === "on",
      }),
    }).catch(() => null);
    const json = res ? await res.json().catch(() => ({})) : {};
    if (!res?.ok || !json.redirect) { setErr(json.error || "Verbindung fehlgeschlagen. Bitte erneut versuchen."); setBusy(false); return; }
    window.location.href = json.redirect;
  }

  return (
    <form className="detail" onSubmit={submit}>
      <div className="stack lg">
        {zones.map((z) => (
          <section key={z.id} className="stack">
            <h3>{z.name}</h3>
            <div className="tables-zone">
              {z.tables.map((x) => (
                <button key={x.table_id} type="button" className="tbl-pick" disabled={!x.available} aria-pressed={sel === x.table_id}
                  onClick={() => {
                    setSel(x.table_id); if (x.seats && guests > x.seats) setGuests(x.seats);
                    // Handy: Auswahl steht unter den Tischen, also dorthin scrollen
                    if (window.innerWidth < 760) setTimeout(() => document.getElementById("res-sum")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
                  }}>
                  {!x.available && <span className="chip bad taken">vergeben</span>}
                  {x.images?.[0] && <img src={x.images[0]} alt="" style={{ width: "100%", aspectRatio: "16 / 10", objectFit: "cover", borderRadius: 8, marginBottom: 6 }} />}
                  <b>{x.label}</b>
                  {x.seats && <small className="row" style={{ gap: 4 }}><Users size={13} />bis {x.seats} Personen</small>}
                  <small>Mindestverzehr {eur(x.min_spend_cents)}</small>
                  {x.deposit_cents > 0 && <small>Anzahlung {eur(x.deposit_cents)}</small>}
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>

      <div className="stack res-summary" id="res-sum" style={{ scrollMarginTop: 80 }}>
        <div className="card pad stack">
          <h3>Deine Reservierung</h3>
          {!t ? <p className="muted">Bitte links einen freien Tisch wählen.</p> : (
            <>
              <div><b>{t.label}</b>{t.kind !== "lounge" && <> · {t.zone}</>}</div>
              {t.description && <p className="muted" style={{ fontSize: ".88rem" }}>{t.description}</p>}
              {t.conditions && <p className="dim" style={{ fontSize: ".82rem", whiteSpace: "pre-line" }}>{t.conditions}</p>}
              <label className="field"><span>Personen</span>
                <select value={guests} onChange={(e) => setGuests(Number(e.target.value))}>
                  {Array.from({ length: maxGuests }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <div className="sumline"><span>Mindestverzehr</span><span className="num">{eur(t.min_spend_cents)}</span></div>
              {t.min_spend_cents > 0 && <div className="sumline"><span className="dim">pro Person bei {guests}</span><span className="num dim">{eur(Math.ceil(t.min_spend_cents / guests))}</span></div>}
              {(t.rent_cents ?? 0) > 0 && <div className="sumline"><span>Miete (vor Ort)</span><span className="num">{eur(t.rent_cents!)}</span></div>}
              <div className="sumline total"><span>Jetzt zahlen (Anzahlung)</span><span className="num">{eur(t.deposit_cents)}</span></div>
              {t.deposit_cents > 0 && <p className="dim" style={{ fontSize: ".8rem" }}>Wird vor Ort voll angerechnet. Noch zu verzehren: {eur(Math.max(t.min_spend_cents - t.deposit_cents, 0))}.</p>}
            </>
          )}
        </div>
        {t && (
          <div className="card pad stack">
            <h3>Deine Angaben</h3>
            <div className="grid2">
              <label className="field"><span>Vorname *</span><input name="first_name" required autoComplete="given-name" /></label>
              <label className="field"><span>Nachname *</span><input name="last_name" required autoComplete="family-name" /></label>
            </div>
            <label className="field"><span>E-Mail *</span><input type="email" name="email" required autoComplete="email" /></label>
            <label className="field"><span>Handy * <span className="dim">(für Rückfragen am Abend)</span></span><input type="tel" name="phone" required autoComplete="tel" /></label>
            <label className="field"><span>Wünsche</span><textarea name="note" rows={2} maxLength={500} placeholder="z. B. Geburtstag, Ankunft gegen 23 Uhr" /></label>
            <label className="check"><input type="checkbox" name="terms" required /> <span style={{ fontSize: ".86rem" }}>Ich akzeptiere die <a href="/agb" target="_blank">AGB</a> und den Mindestverzehr und habe die <a href="/datenschutz" target="_blank">Datenschutzerklärung</a> gelesen. *</span></label>
            <label className="check"><input type="checkbox" name="optin" /> <span style={{ fontSize: ".86rem" }}>Ja, ich möchte über neue Veranstaltungen per E-Mail informiert werden.</span></label>
            {err && <div className="notice bad">{err}</div>}
            <button className="btn pri block" disabled={busy}>{busy ? "Einen Moment …" : t.deposit_cents > 0 ? `Anzahlung ${eur(t.deposit_cents)} bezahlen` : "Verbindlich reservieren"}</button>
          </div>
        )}
      </div>
    </form>
  );
}
