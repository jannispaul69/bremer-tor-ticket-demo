import type { Metadata } from "next";

export const metadata: Metadata = { title: "Impressum" };

// Angaben aus https://www.bremer-tor.de/impressum (Stand 02.12.2026), Betreiber laut Jannis: Bremer Tor Gefken GmbH.
// OFFEN: Verantwortliche Person nach § 18 Abs. 2 MStV und Angaben der übrigen Veranstalter (Hudson Eventloft, Seebühne, Brinkumer 3Days) bestätigen lassen.
export default function Page() {
  return (
    <div className="stack lg" style={{ maxWidth: "70ch" }}>
      <h1>Impressum</h1>
      <section className="stack" style={{ gap: 4 }}>
        <div className="label">Betreiber von Bremer Tor Tickets</div>
        <p>Bremer Tor Gefken GmbH<br />Luxemburger Weg 2a<br />28816 Stuhr</p>
        <p className="muted">Betriebsadresse: Bremer Tor Event bei Schierenbeck, Bremer Straße 327, 27751 Delmenhorst</p>
      </section>
      <section className="stack" style={{ gap: 4 }}>
        <div className="label">Kontakt</div>
        <p>Telefon: 0421 806780<br />Fax: 0421 8064830<br />E-Mail: <a href="mailto:info@bremer-tor.de">info@bremer-tor.de</a></p>
      </section>
      <section className="stack" style={{ gap: 4 }}>
        <div className="label">Vertreten durch</div>
        <p>Geschäftsführer: Jörn Gefken</p>
      </section>
      <section className="stack" style={{ gap: 4 }}>
        <div className="label">Register und Steuern</div>
        <p>Amtsgericht Walsrode, HRB 204984<br />Steuernummer: 46/210/19901<br />USt-IdNr.: DE297023802</p>
      </section>
      <section className="stack" style={{ gap: 4 }}>
        <div className="label">Veranstalter</div>
        <p className="muted">Bremer Tor Tickets verkauft Tickets im Namen und auf Rechnung des jeweiligen Veranstalters. Der Veranstalter steht auf jeder Veranstaltungsseite und auf dem Beleg.</p>
      </section>
      <section className="stack" style={{ gap: 4 }}>
        <div className="label">Streitschlichtung</div>
        <p className="muted">Plattform der EU-Kommission zur Online-Streitbeilegung: <a href="https://ec.europa.eu/consumers/odr/">ec.europa.eu/consumers/odr</a>. Wir sind nicht verpflichtet und nicht bereit, an einem Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.</p>
      </section>
    </div>
  );
}
