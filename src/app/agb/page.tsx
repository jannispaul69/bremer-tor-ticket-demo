import type { Metadata } from "next";
import Link from "next/link";
import "../legal.css";

export const metadata: Metadata = { title: "Allgemeine Geschäftsbedingungen" };

const TOC = [
  ["geltung", "Geltung"], ["vertrag", "Vertragspartner"], ["bestellung", "Bestellung"], ["preise", "Preise und Zahlung"], ["tickets", "Tickets"],
  ["einlass", "Einlass"], ["absage", "Absage"], ["widerruf", "Widerruf"], ["gutscheine", "Gutscheine"], ["extras", "Extras und Tische"],
  ["foto", "Fotos"], ["haftung", "Haftung"], ["schluss", "Schluss"],
] as const;

export default function Page() {
  return (
    <div className="legal stack">
      <h1>Allgemeine Geschäftsbedingungen</h1>
      <p>für den Kauf von Tickets, Gutscheinen und Zusatzleistungen über Bremer Tor Tickets. Stand: 3. Dezember 2026</p>
      <nav className="toc" aria-label="Inhalt">{TOC.map(([id, t]) => <a key={id} href={`#${id}`}>{t}</a>)}</nav>

      <h2 id="geltung">1. Geltungsbereich</h2>
      <p>Diese Bedingungen gelten für alle Bestellungen über den Ticketshop „Bremer Tor Tickets“ (online, an der Abendkasse und über Tisch-QR-Codes). Betreiber des Shops ist die Bremer Tor Gefken GmbH, Luxemburger Weg 2a, 28816 Stuhr (siehe <Link href="/impressum">Impressum</Link>). Abweichende Bedingungen der Kundin oder des Kunden gelten nicht.</p>

      <h2 id="vertrag">2. Vertragspartner</h2>
      <p>Vertragspartner ist der Veranstalter, der auf der Veranstaltungsseite und auf dem Beleg genannt ist (zum Beispiel die Bremer Tor Gefken GmbH für Bremer Tor bei Schierenbeck und Bremer Tor Event oder die Bremer Tor Hudson UG (haftungsbeschränkt) für das Hudson Eventloft). Enthält ein Warenkorb Artikel mehrerer Häuser, kommt mit jedem Veranstalter ein eigener Vertrag zustande; bezahlt wird gemeinsam in einem Schritt. Gutscheine verkauft das Haus, das auf dem Beleg steht.</p>

      <h2 id="bestellung">3. Bestellung und Vertragsschluss</h2>
      <p>Die Darstellung der Veranstaltungen ist noch kein verbindliches Angebot. Mit dem Klick auf „Zahlungspflichtig bestellen“ gibst du ein verbindliches Angebot ab. Der Vertrag kommt zustande, wenn die Zahlung bestätigt ist und wir dir die Bestellbestätigung anzeigen oder per E-Mail senden. Bis zur Zahlung sind die Plätze 20 Minuten für dich reserviert. Danach werden sie wieder frei.</p>
      <p>Pro Bestellung und Veranstaltung kann die Anzahl der Tickets begrenzt sein. Bestellungen, die offensichtlich dem gewerblichen Weiterverkauf dienen, dürfen wir ablehnen.</p>

      <h2 id="preise">4. Preise und Zahlung</h2>
      <p>Alle Preise sind Endpreise in Euro inklusive der gesetzlichen Mehrwertsteuer. Wir erheben keine Vorverkaufs- oder Systemgebühr. Für Gutscheinkarten per Post berechnen wir einmalig 3,90 € Versand je Bestellung. Bezahlt wird über die im Bestellprozess angebotenen Zahlarten. Rabattcodes gelten nur für das Haus, das sie ausgegeben hat, und nicht für den Kauf von Gutscheinen. Rabattcodes und Gutscheine sind nicht bar auszahlbar.</p>

      <h2 id="tickets">5. Tickets</h2>
      <p>Tickets erhältst du nach der Zahlung sofort per E-Mail und in „Mein Konto“, zum Vorzeigen auf dem Handy, zum Ausdrucken oder in der Wallet. Jedes Ticket trägt eine Nummer und einen QR-Code, der nur einmal zum Einlass berechtigt. Bewahre deine Tickets sorgfältig auf und gib den Code nicht weiter: Wer zuerst einlässt, gilt als berechtigt.</p>
      <p>Du kannst Tickets in „Mein Konto“ auf Begleitpersonen umschreiben. Der gewerbliche Weiterverkauf und der Weiterverkauf über dem aufgedruckten Preis sind nicht gestattet. Solche Tickets dürfen wir sperren, eine Erstattung erfolgt dann nicht.</p>

      <h2 id="einlass">6. Einlass und Hausordnung</h2>
      <p>Es gilt die Hausordnung des jeweiligen Hauses. Bei Veranstaltungen mit Altersgrenze kann ein amtlicher Ausweis verlangt werden. Wer gegen die Hausordnung verstößt oder andere Gäste gefährdet, kann ohne Erstattung des Ticketpreises der Veranstaltung verwiesen werden. Einlasszeiten stehen auf der Veranstaltungsseite und dem Ticket.</p>

      <h2 id="absage">7. Absage, Verlegung und Programmänderungen</h2>
      <p>Fällt eine Veranstaltung aus, erstatten wir den Ticketpreis und gebuchte Extras auf das ursprüngliche Zahlungsmittel. Wird sie verlegt, behalten die Tickets für den neuen Termin ihre Gültigkeit. Passt dir der neue Termin nicht, erstatten wir auf Anfrage innerhalb von vier Wochen nach Bekanntgabe den Preis. Kleinere Änderungen im Programm oder in der Besetzung berechtigen nicht zur Rückgabe.</p>

      <h2 id="widerruf">8. Widerrufsrecht</h2>
      <p><strong>Tickets, Tischreservierungen und Extras für eine Veranstaltung:</strong> Ein Widerrufsrecht besteht nicht, weil es sich um Dienstleistungen im Zusammenhang mit Freizeitbetätigungen zu einem festen Termin handelt (§ 312g Abs. 2 Nr. 9 BGB). Eine Rückgabe ist nur im Rahmen von Absatz 7 möglich.</p>
      <p><strong>Gutscheine:</strong> Beim Kauf von Wertgutscheinen hast du als Verbraucherin oder Verbraucher ein Widerrufsrecht:</p>
      <div className="box stack" style={{ gap: 8 }}>
        <h3 style={{ marginTop: 0 }}>Widerrufsbelehrung</h3>
        <p>Du hast das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen. Die Widerrufsfrist beträgt vierzehn Tage ab dem Tag des Vertragsabschlusses; bei Gutscheinkarten per Post ab dem Tag, an dem du oder ein von dir benannter Dritter die Karte erhalten hat.</p>
        <p>Um dein Widerrufsrecht auszuüben, musst du uns (Bremer Tor Gefken GmbH, Luxemburger Weg 2a, 28816 Stuhr, Telefon 0421 806780, E-Mail info@bremer-tor.de) mittels einer eindeutigen Erklärung (zum Beispiel per E-Mail oder Brief) über deinen Entschluss informieren. Du kannst dafür das untenstehende Muster-Widerrufsformular verwenden, das jedoch nicht vorgeschrieben ist. Zur Wahrung der Frist reicht es aus, dass du die Mitteilung vor Ablauf der Frist absendest.</p>
        <p><strong>Folgen des Widerrufs:</strong> Wenn du den Vertrag widerrufst, zahlen wir dir alle Zahlungen, die wir von dir erhalten haben, einschließlich der Versandkosten, unverzüglich und spätestens binnen vierzehn Tagen ab dem Tag zurück, an dem die Mitteilung über deinen Widerruf bei uns eingegangen ist. Dafür verwenden wir dasselbe Zahlungsmittel wie bei der ursprünglichen Zahlung, es sei denn, mit dir wurde ausdrücklich etwas anderes vereinbart. Der Gutschein wird mit dem Widerruf gesperrt. Ein bereits eingelöster Teil wird nicht erstattet. Eine per Post erhaltene Karte musst du nicht zurücksenden.</p>
        <h3>Muster-Widerrufsformular</h3>
        <p>An Bremer Tor Gefken GmbH, Luxemburger Weg 2a, 28816 Stuhr, info@bremer-tor.de:<br />Hiermit widerrufe(n) ich/wir den von mir/uns abgeschlossenen Vertrag über den Kauf des folgenden Gutscheins: Gutscheincode und Bestellnummer, bestellt am, Name, Anschrift, Datum, Unterschrift (nur bei Mitteilung auf Papier).</p>
      </div>

      <h2 id="gutscheine">9. Gutscheine</h2>
      <ul>
        <li>Wertgutscheine gelten in allen Häusern von Bremer Tor Tickets: Bremer Tor bei Schierenbeck, Bremer Tor Event, Hudson Eventloft und Waldbühne Bremen.</li>
        <li>Sie können online beim Ticketkauf und, wo angeboten, vor Ort eingelöst werden, auch in Teilbeträgen. Das Restguthaben bleibt erhalten.</li>
        <li>Gutscheine sind drei Jahre gültig, gerechnet ab dem Ende des Jahres, in dem sie gekauft wurden. Eine Barauszahlung ist ausgeschlossen. Gutscheine können nicht zum Kauf weiterer Gutscheine verwendet werden.</li>
        <li>Gutscheine gibt es per E-Mail, zum Selbstdrucken oder als gedruckte Karte per Post. Der Gutschein gilt für alle, die den Code vorlegen. Für verlorene oder weitergegebene Codes haften wir nicht; eine Sperrung ist nach Nachweis des Kaufs möglich, solange der Code noch nicht eingelöst ist.</li>
      </ul>

      <h2 id="extras">10. Extras, Pakete und Tischreservierungen</h2>
      <p>Gebuchte Extras (zum Beispiel Getränkemarken, Garderobe oder Essen) gelten nur für die gebuchte Veranstaltung und verfallen danach ohne Erstattung. Bei Tischreservierungen mit Mindestverzehr wird der Mindestverzehr vorab bezahlt und vor Ort mit dem Verzehr verrechnet. Nicht verbrauchte Beträge werden nicht ausgezahlt. Ein reservierter Tisch kann nach einer Stunde ab Einlass anderweitig vergeben werden, wenn ihn niemand belegt hat.</p>

      <h2 id="foto">11. Foto- und Videoaufnahmen</h2>
      <p>Bei Veranstaltungen können Fotos und Videos gemacht werden, die in der Bildergalerie, auf den Websites und in den sozialen Kanälen der Häuser erscheinen. Wer auf einem Bild nicht zu sehen sein möchte, kann sich jederzeit an uns wenden; wir entfernen das Bild dann. Näheres steht in der <Link href="/datenschutz">Datenschutzerklärung</Link>.</p>

      <h2 id="haftung">12. Haftung</h2>
      <p>Wir haften unbeschränkt bei Vorsatz und grober Fahrlässigkeit sowie für Schäden aus der Verletzung von Leben, Körper oder Gesundheit. Bei leichter Fahrlässigkeit haften wir nur bei Verletzung wesentlicher Vertragspflichten und begrenzt auf den vertragstypischen, vorhersehbaren Schaden. Für Garderobe haften wir nur, wenn sie kostenpflichtig gebucht wurde. Die Haftung nach dem Produkthaftungsgesetz bleibt unberührt.</p>

      <h2 id="schluss">13. Schlussbestimmungen</h2>
      <p>Es gilt deutsches Recht unter Ausschluss des UN-Kaufrechts. Gegenüber Verbraucherinnen und Verbrauchern gilt diese Rechtswahl nur, soweit dadurch nicht zwingende Schutzvorschriften des Staates entzogen werden, in dem sie ihren gewöhnlichen Aufenthalt haben. Wir sind nicht bereit und nicht verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen. Sollte eine Bestimmung unwirksam sein, bleiben die übrigen wirksam.</p>
    </div>
  );
}
