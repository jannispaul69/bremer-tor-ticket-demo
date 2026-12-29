"use client";
import { useState } from "react";
import { submitWithdrawal } from "@/app/widerruf/actions";
import { PrintButton } from "./PrintButton";

/** Zweistufig nach § 356a BGB: Angaben machen, dann „Widerruf bestätigen“. Nach dem Grund darf nicht gefragt werden. */
export function WithdrawalForm({ initialContract = "" }: { initialContract?: string }) {
  const [v, setV] = useState({ name: "", contract: initialContract, email: "", website: "" });
  const [step, setStep] = useState<"form" | "confirm" | "done">("form");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<{ at: string; mailed: boolean } | null>(null);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value });
  const summary = <><div className="sumline"><span>Name</span><b>{v.name}</b></div><div className="sumline"><span>Vertrag</span><b>{v.contract}</b></div><div className="sumline"><span>E-Mail</span><b>{v.email}</b></div></>;

  if (step === "done" && res) return (
    <div className="card pad stack" role="status">
      <h2>Dein Widerruf ist eingegangen</h2>
      <p>Du hast erklärt: „Hiermit widerrufe ich den unten genannten Vertrag.“</p>
      {summary}
      <div className="sumline"><span>Eingegangen</span><b>{res.at}</b></div>
      <p className="muted">{res.mailed ? "Die Eingangsbestätigung ist auch per E-Mail unterwegs." : "Die Bestätigung per E-Mail konnte gerade nicht verschickt werden. Bitte speichere oder drucke diese Seite, wir melden uns bei dir."} Bestätigt ist damit der Eingang. Wir prüfen den Widerruf und melden uns.</p>
      <PrintButton />
    </div>
  );
  if (step === "confirm") return (
    <div className="card pad stack">
      <h2>Angaben prüfen</h2>
      <p>Hiermit widerrufe ich den folgenden Vertrag:</p>
      {summary}
      {err && <div className="notice bad" role="alert">{err}</div>}
      <div className="row">
        <button type="button" className="btn pri" disabled={busy} onClick={async () => {
          setBusy(true); setErr(null);
          const r = await submitWithdrawal(v).catch(() => ({ ok: false as const, error: "Verbindung fehlgeschlagen. Bitte erneut versuchen." }));
          setBusy(false);
          if (r.ok) { setRes(r); setStep("done"); } else setErr(r.error);
        }}>{busy ? "Einen Moment …" : "Widerruf bestätigen"}</button>
        <button type="button" className="btn" disabled={busy} onClick={() => setStep("form")}>Zurück</button>
      </div>
    </div>
  );
  return (
    <form className="card pad stack" onSubmit={(e) => { e.preventDefault(); setErr(null); setStep("confirm"); }}>
      <h2>Vertrag widerrufen</h2>
      <label className="field"><span>Name *</span><input value={v.name} onChange={set("name")} required minLength={2} maxLength={120} autoComplete="name" /></label>
      <label className="field"><span>Bestellnummer oder Gutscheincode *</span><input value={v.contract} onChange={set("contract")} required minLength={3} maxLength={200} placeholder="z. B. BTT-100123" /></label>
      <label className="field"><span>E-Mail für die Eingangsbestätigung *</span><input type="email" value={v.email} onChange={set("email")} required maxLength={200} autoComplete="email" /></label>
      <input name="website" value={v.website} onChange={set("website")} tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: "absolute", left: "-9999px" }} />
      <button className="btn pri" style={{ alignSelf: "flex-start" }}>Weiter</button>
    </form>
  );
}
