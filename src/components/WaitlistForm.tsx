"use client";
import { useState } from "react";
import { BellRing } from "lucide-react";

/** Warteliste: bei ausverkaufter Veranstaltung groß, bei einzelnen ausverkauften Kategorien als aufklappbarer Hinweis. */
export function WaitlistForm({ eventId, soldOut, categories, maxPerOrder }: {
  eventId: string; soldOut: boolean; categories: { id: string; name: string }[]; maxPerOrder: number;
}) {
  const [open, setOpen] = useState(soldOut);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<{ position: number } | null>(null);

  async function submit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    setBusy(true); setErr(null);
    const f = new FormData(ev.currentTarget);
    const res = await fetch("/api/warteliste", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        event_id: eventId, email: String(f.get("email") ?? ""), name: String(f.get("name") ?? ""),
        quantity: Number(f.get("quantity")) || 1, category_id: String(f.get("category_id") ?? "") || undefined,
        accept_privacy: f.get("privacy") === "on",
      }),
    }).catch(() => null);
    const json = res ? await res.json().catch(() => ({})) : {};
    setBusy(false);
    if (!res?.ok) { setErr(json.error || "Das hat nicht geklappt. Bitte erneut versuchen."); return; }
    setDone({ position: json.position });
  }

  if (done) {
    return (
      <div className="card pad stack">
        <div className="row" style={{ gap: 10 }}><BellRing size={20} /><b>Du stehst auf der Warteliste</b></div>
        <div className="row" style={{ gap: 12, alignItems: "baseline" }}><span className="wl-pos">#{done.position}</span><span className="muted">Platz in der Reihe</span></div>
        <p className="muted" style={{ fontSize: ".9rem" }}>Sobald Tickets frei werden, bekommst du eine E-Mail und hast 12 Stunden Vorrang. Die Bestätigung mit Abmelde-Link ist unterwegs.</p>
      </div>
    );
  }

  if (!open) {
    return (
      <button type="button" className="card pad row" style={{ gap: 10, textAlign: "left", cursor: "pointer", font: "inherit", color: "inherit" }} onClick={() => setOpen(true)}>
        <BellRing size={18} />
        <span className="grow"><b>{categories.map((c) => c.name).join(", ")} ausverkauft?</b><br /><span className="muted" style={{ fontSize: ".86rem" }}>Auf die Warteliste setzen und benachrichtigt werden</span></span>
        <span aria-hidden>→</span>
      </button>
    );
  }

  return (
    <form className="card pad stack" onSubmit={submit}>
      {soldOut ? (
        <>
          <span className="chip bad" style={{ alignSelf: "flex-start" }}>Ausverkauft</span>
          <h3>Warteliste</h3>
          <p className="muted" style={{ fontSize: ".9rem" }}>Oft werden noch Tickets frei. Trag dich ein: Wir schreiben dir der Reihe nach, sobald es wieder welche gibt.</p>
        </>
      ) : <h3>Warteliste</h3>}
      <label className="field"><span>E-Mail *</span><input type="email" name="email" required autoComplete="email" /></label>
      <label className="field"><span>Name</span><input name="name" autoComplete="name" maxLength={80} /></label>
      <div className="grid2">
        <label className="field"><span>Anzahl Tickets</span>
          <select name="quantity" defaultValue="2">{Array.from({ length: maxPerOrder }, (_, i) => i + 1).map((n) => <option key={n}>{n}</option>)}</select>
        </label>
        {categories.length > 0 && (
          <label className="field"><span>Kategorie</span>
            <select name="category_id" defaultValue={categories.length === 1 ? categories[0].id : ""}>
              <option value="">egal</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
        )}
      </div>
      <label className="check"><input type="checkbox" name="privacy" required /> <span style={{ fontSize: ".86rem" }}>Ich bin einverstanden, dass ihr mich zu dieser Veranstaltung per E-Mail benachrichtigt. Infos in der <a href="/datenschutz" target="_blank">Datenschutzerklärung</a>. *</span></label>
      {err && <div className="notice bad">{err}</div>}
      <button className="btn pri block" disabled={busy}>{busy ? "Wird eingetragen …" : "Auf die Warteliste"}</button>
    </form>
  );
}
