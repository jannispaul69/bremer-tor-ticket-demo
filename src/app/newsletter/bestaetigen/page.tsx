import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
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
