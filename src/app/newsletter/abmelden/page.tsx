import type { Metadata } from "next";
import Link from "next/link";
import { unsubscribeAction } from "../actions";
import "@/app/engage.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Newsletter abmelden", robots: { index: false } };

// Abmelden mit Button (nicht schon beim Öffnen des Links: Virenscanner rufen Links in Mails automatisch auf).
export default async function Unsub({ searchParams }: { searchParams: Promise<{ t?: string; fertig?: string; fehler?: string }> }) {
  const sp = await searchParams;
  return (
    <div className="card pad stack nl-done" style={{ maxWidth: 560, margin: "0 auto" }}>
      {sp.fertig ? (
        <>
          <h1>Abgemeldet</h1>
          <p className="muted">Du bekommst keinen Newsletter mehr. Tickets und Erinnerungen zu gekauften Tickets erhältst du weiterhin.</p>
          <Link href="/newsletter" className="btn" style={{ alignSelf: "flex-start" }}>Doch wieder anmelden</Link>
        </>
      ) : (
        <>
          <h1>Newsletter abmelden?</h1>
          {sp.fehler && <p className="chip bad">Der Link ist ungültig.</p>}
          <p className="muted">Ein Tipp genügt, dann bekommst du keinen Newsletter mehr.</p>
          <form action={unsubscribeAction}><input type="hidden" name="t" value={sp.t ?? ""} /><button className="btn pri">Jetzt abmelden</button></form>
        </>
      )}
    </div>
  );
}
