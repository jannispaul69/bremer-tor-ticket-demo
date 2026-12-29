import type { Metadata } from "next";
import "../legal.css";

export const metadata: Metadata = { title: "Impressum" };

// Angaben aus den Impressen von bremer-tor.de und hudson-bremen.de (Stand 03.12.2026). Geschäftsführer laut Jannis: Jörn Gefken.
export default function Page() {
  return (
    <div className="legal stack">
      <h1>Impressum</h1>
      <p>Angaben gemäß § 5 Digitale-Dienste-Gesetz (DDG)</p>

      <h2>Betreiber von Bremer Tor Tickets</h2>
      <p><strong>Bremer Tor Gefken GmbH</strong><br />Luxemburger Weg 2a<br />28816 Stuhr</p>
      <p>Betriebsstätte: Bremer Tor bei Schierenbeck, Bremer Straße 327, 27751 Delmenhorst</p>
      <p>Telefon: 0421 806780<br />Fax: 0421 8064830<br />E-Mail: <a href="mailto:info@bremer-tor.de">info@bremer-tor.de</a></p>
      <p>Vertreten durch den Geschäftsführer Jörn Gefken</p>
      <p>Registergericht: Amtsgericht Walsrode, HRB 204984<br />Umsatzsteuer-Identifikationsnummer gemäß § 27a UStG: DE297023802</p>
      <p>Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV: Jörn Gefken, Luxemburger Weg 2a, 28816 Stuhr</p>

      <h2>Veranstalter im Shop</h2>
      <p>Tickets und Leistungen werden im Namen und auf Rechnung des jeweiligen Veranstalters verkauft. Der Veranstalter steht auf jeder Veranstaltungsseite und auf dem Beleg. Zahlungen nimmt die Bremer Tor Gefken GmbH für alle Veranstalter entgegen.</p>
      <div className="box stack" style={{ gap: 10 }}>
        <p><strong>Bremer Tor bei Schierenbeck und Bremer Tor Event</strong><br />Bremer Tor Gefken GmbH, Anschrift wie oben</p>
        <p><strong>Hudson Eventloft</strong><br />Bremer Tor Hudson UG (haftungsbeschränkt)<br />Luxemburger Weg 2a, 28816 Stuhr<br />Location: Konsul-Smidt-Straße 8D, 28217 Bremen<br />Geschäftsführer: Jörn Gefken<br />Amtsgericht Walsrode, HRB 213876<br />E-Mail: <a href="mailto:info@hudson-bremen.de">info@hudson-bremen.de</a>, Telefon: 0421 8067871</p>
        <p><strong>Waldbühne Bremen</strong><br />Parkallee, 28209 Bremen (im Bürgerpark)<br />Telefon: 0421 217415</p>
      </div>

      <h2>Verbraucherstreitbeilegung</h2>
      <p>Wir sind nicht bereit und nicht verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.</p>

      <h2>Haftung für Inhalte und Links</h2>
      <p>Wir erstellen die Inhalte dieser Seiten mit Sorgfalt, übernehmen aber keine Gewähr für Richtigkeit, Vollständigkeit und Aktualität. Für Inhalte verlinkter Seiten Dritter sind ausschließlich deren Betreiber verantwortlich. Werden uns Rechtsverletzungen bekannt, entfernen wir die betreffenden Inhalte oder Links umgehend.</p>

      <h2>Urheberrecht</h2>
      <p>Texte, Bilder und Gestaltung dieser Seiten unterliegen dem deutschen Urheberrecht. Veranstaltungsfotos in der Bildergalerie dürfen für private Zwecke geteilt werden; jede weitere Nutzung bedarf unserer Zustimmung.</p>
    </div>
  );
}
