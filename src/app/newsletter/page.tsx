import type { Metadata } from "next";
import { CheckCircle2, MailCheck } from "lucide-react";
import { adminDb } from "@/lib/supabase/admin";
import { NewsletterForm } from "@/components/NewsletterForm";
import { CalendarSubscribe } from "@/components/AddToCalendar";
import { feedUrlFor } from "@/lib/calendar-data";
import { isConfigured } from "@/lib/data";
import { SetupNotice } from "@/components/Setup";
import "@/app/engage.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Newsletter", description: "Neue Veranstaltungen von Bremer Tor bei Schierenbeck, Bremer Tor Event, Hudson Eventloft und Waldbühne Bremen zuerst erfahren." };

export default async function NewsletterPage({ searchParams }: { searchParams: Promise<{ ok?: string; nl?: string }> }) {
  if (!isConfigured()) return <SetupNotice />;
  const { ok, nl } = await searchParams;
  const { data } = await adminDb().from("areas").select("id, name, accent").eq("active", true).order("sort");
  const areas = (data ?? []) as { id: string; name: string; accent: string }[];
  return (
    <div className="stack lg" style={{ maxWidth: 640, margin: "0 auto" }}>
      <div className="stack" style={{ gap: 6 }}>
        <div className="label">Bremer Tor Tickets</div>
        <h1>Newsletter</h1>
        <p className="muted">Partys, Konzerte, Comedy und Specials aus unseren Häusern. Du wählst, was dich interessiert, wir melden uns nur, wenn es etwas Neues gibt.</p>
      </div>
      {ok === "sent" || ok === "pending" ? (
        <div className="card pad stack nl-done"><MailCheck size={28} /><h2>Bitte bestätige deine Anmeldung</h2><p className="muted">Wir haben dir eine Mail geschickt. Erst wenn du dort auf „Anmeldung bestätigen“ tippst, bist du dabei. Schau auch im Spam-Ordner nach.</p></div>
      ) : ok === "confirmed" ? (
        <div className="card pad stack nl-done"><CheckCircle2 size={28} /><h2>Du bist schon dabei</h2><p className="muted">Diese Adresse ist bereits angemeldet. Deine Auswahl haben wir ergänzt.</p></div>
      ) : (
        <div className="card pad">
          {nl === "fehler" && <p className="chip bad" style={{ marginBottom: 10 }}>Bitte eine gültige E-Mail-Adresse eingeben.</p>}
          <NewsletterForm areas={areas} />
        </div>
      )}
      <div className="card pad stack" id="kalender" style={{ scrollMarginTop: 72 }}>
        <b>Lieber direkt im Kalender?</b>
        <p className="muted" style={{ fontSize: ".9rem" }}>Abonniere alle Termine. Neue Veranstaltungen erscheinen automatisch in deinem Kalender.</p>
        <div><CalendarSubscribe feedUrl={feedUrlFor(null)} name="Bremer Tor Tickets" /></div>
      </div>
    </div>
  );
}
