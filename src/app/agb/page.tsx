import type { Metadata } from "next";

export const metadata: Metadata = { title: "Allgemeine Geschäftsbedingungen" };

// OFFEN: Rechtstext von der Geschäftsleitung bzw. Kanzlei einsetzen.
export default function Page() {
  return (
    <div className="stack" style={{ maxWidth: "70ch" }}>
      <h1>Allgemeine Geschäftsbedingungen</h1>
      <div className="notice">Platzhalter: Der rechtsgültige Text wird vor dem Start von der Geschäftsleitung geliefert. Bremer Tor Tickets verkauft im Namen der jeweiligen Veranstalter (siehe Angabe auf jeder Veranstaltungsseite).</div>
    </div>
  );
}
