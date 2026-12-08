import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, GlassWater } from "lucide-react";
import { confirm } from "@/lib/newsletter";
import "@/app/engage.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Newsletter bestätigt", robots: { index: false } };

export default async function Confirm({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const r = await confirm((await searchParams).t ?? "");
  return (
    <div className="card pad stack nl-done" style={{ maxWidth: 560, margin: "0 auto" }}>
      {r ? (
        <>
          <CheckCircle2 size={30} />
          <h1>Danke{r.first_name ? `, ${r.first_name}` : ""}!</h1>
          <p className="muted">Deine Anmeldung ist bestätigt. Du bekommst ab jetzt Neuigkeiten von: {r.names.join(", ")}.</p>
          {r.drinks.some((d) => !d.redeemed_at) && (
            <div className="card pad stack drink-teaser" style={{ gap: 8 }}>
              <b className="row" style={{ gap: 8 }}><GlassWater size={18} />Dein Dankeschön: ein Freigetränk</b>
              <span className="muted" style={{ fontSize: ".88rem" }}>Wir haben dir den Link auch per Mail geschickt. Zeig ihn vor Ort an der Bar, das Personal löst ihn ein.</span>
              <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                {r.drinks.filter((d) => !d.redeemed_at).map((d) => <Link key={d.token} href={`/freigetraenk/${d.token}`} className="btn">{r.drinks.length > 1 ? d.areas.name : "Freigetränk anzeigen"}</Link>)}
              </div>
            </div>
          )}
          <Link href="/" className="btn pri" style={{ alignSelf: "flex-start" }}>Zu den Veranstaltungen</Link>
        </>
      ) : (
        <>
          <h1>Link ungültig</h1>
          <p className="muted">Der Bestätigungslink ist abgelaufen oder falsch. Melde dich einfach noch einmal an.</p>
          <Link href="/newsletter" className="btn" style={{ alignSelf: "flex-start" }}>Zur Anmeldung</Link>
        </>
      )}
    </div>
  );
}
