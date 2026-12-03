import Link from "next/link";
import { Mail } from "lucide-react";
import { subscribeAction } from "@/app/newsletter/actions";

type A = { id: string; name: string; accent?: string };

/** Newsletter-Anmeldung. Mit `areas` wählbar je Haus, mit `fixedArea` nur für ein Haus (Hausseite). */
export function NewsletterForm({ areas, fixedArea, source = "formular", back, compact }: { areas: A[]; fixedArea?: A; source?: string; back?: string; compact?: boolean }) {
  return (
    <form action={subscribeAction} className={`nl-form ${compact ? "compact" : ""}`} id="newsletter">
      <input type="hidden" name="source" value={source} />
      {back && <input type="hidden" name="back" value={back} />}
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="nl-hp" />
      <div className="nl-head">
        <span className="nl-ico"><Mail size={18} /></span>
        <div className="stack" style={{ gap: 2 }}>
          <b>{fixedArea ? `Newsletter ${fixedArea.name}` : "Newsletter"}</b>
          <span className="muted" style={{ fontSize: ".86rem" }}>Neue Events, Vorverkaufsstarts und Aktionen zuerst erfahren.</span>
        </div>
      </div>
      {fixedArea ? <input type="hidden" name="area" value={fixedArea.id} /> : (
        <fieldset className="nl-areas">
          <legend className="label">Welche Häuser?</legend>
          {areas.map((a) => (
            <label key={a.id} className="nl-area"><input type="checkbox" name="area" value={a.id} defaultChecked /><i className="dot" style={{ background: a.accent }} />{a.name}</label>
          ))}
        </fieldset>
      )}
      <div className="nl-row">
        {!compact && <input name="first_name" placeholder="Vorname (optional)" autoComplete="given-name" maxLength={80} />}
        <input name="email" type="email" required placeholder="E-Mail-Adresse" autoComplete="email" inputMode="email" maxLength={200} />
        <button className="btn pri">Anmelden</button>
      </div>
      <p className="dim" style={{ fontSize: ".76rem" }}>
        Du bekommst eine Mail zur Bestätigung (Double-Opt-in). Abmelden jederzeit per Link in jeder Mail. Mehr in der <Link href="/datenschutz">Datenschutzerklärung</Link>.
      </p>
    </form>
  );
}
