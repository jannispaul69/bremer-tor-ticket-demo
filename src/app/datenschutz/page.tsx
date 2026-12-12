import type { Metadata } from "next";
import Link from "next/link";
import "../legal.css";

export const metadata: Metadata = { title: "Datenschutzerklärung" };

export default function Page() {
  return (
    <div className="legal stack">
      <h1>Datenschutzerklärung</h1>
      <p>Stand: 3. Dezember 2026. Hier erklären wir, welche Daten wir beim Besuch und bei Bestellungen über Bremer Tor Tickets verarbeiten, wofür und welche Rechte du hast.</p>

      <h2>1. Verantwortlicher</h2>
      <p>Bremer Tor Gefken GmbH, Luxemburger Weg 2a, 28816 Stuhr, vertreten durch den Geschäftsführer Jörn Gefken. Telefon 0421 806780, E-Mail <a href="mailto:info@bremer-tor.de">info@bremer-tor.de</a>.</p>
      <p>Für Bestellungen bei einem anderen Veranstalter (siehe <Link href="/impressum">Impressum</Link>, zum Beispiel Bremer Tor Hudson UG (haftungsbeschränkt) für das Hudson Eventloft) ist dieser Veranstalter für die Abwicklung seiner Bestellungen gemeinsam mit uns verantwortlich (Art. 26 DSGVO). Du kannst dich mit allen Anliegen an die oben genannte Adresse wenden.</p>

      <h2>2. Besuch der Website</h2>
      <p>Beim Aufruf der Seiten verarbeitet unser Hoster technisch notwendige Daten: IP-Adresse, Zeitpunkt, aufgerufene Seite, Browser und Betriebssystem. Das ist nötig, um die Seite auszuliefern und vor Angriffen zu schützen (Art. 6 Abs. 1 lit. f DSGVO). Die Protokolle werden nach spätestens 30 Tagen gelöscht.</p>
      <p><strong>Hosting:</strong> Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, USA. Vercel ist unter dem EU-US Data Privacy Framework zertifiziert; zusätzlich gelten Standardvertragsklauseln.</p>

      <h2>3. Bestellungen und Kundenkonto</h2>
      <p>Für eine Bestellung verarbeiten wir Name, E-Mail-Adresse, optional Telefon, Postleitzahl und Ort, die bestellten Artikel, Zahlungsstatus sowie bei Gutscheinkarten per Post die Lieferadresse. Wir brauchen diese Daten, um den Vertrag zu erfüllen, Tickets auszustellen, den Einlass zu prüfen und dich bei Änderungen der Veranstaltung zu informieren (Art. 6 Abs. 1 lit. b DSGVO). Wenn du Tickets auf Begleitpersonen umschreibst, speichern wir deren Namen.</p>
      <p>Beim Einlass wird der QR-Code gescannt. Wir speichern Zeitpunkt, Eingang und Ergebnis des Scans, um doppelte Nutzung zu verhindern (Art. 6 Abs. 1 lit. b und f DSGVO).</p>
      <p>Für „Mein Konto“ meldest du dich mit deiner E-Mail-Adresse an. Wir speichern dafür die Adresse und die Anmeldezeitpunkte. Passwörter werden nur verschlüsselt gespeichert.</p>
      <p><strong>Datenbank:</strong> Supabase Inc. (Rechenzentrum in Frankfurt am Main, Amazon Web Services). Mit Supabase besteht ein Auftragsverarbeitungsvertrag.</p>
      <p><strong>Speicherdauer:</strong> Bestell- und Rechnungsdaten bewahren wir wegen handels- und steuerrechtlicher Pflichten sechs bis zehn Jahre auf (§ 257 HGB, § 147 AO). Scan-Daten löschen wir zwölf Monate nach der Veranstaltung.</p>

      <h2>4. Zahlung</h2>
      <p>Die Zahlung wickelt ein Zahlungsdienstleister ab (vorgesehen: Stripe Payments Europe Ltd., 1 Grand Canal Street Lower, Dublin, Irland). Dorthin übermitteln wir Betrag, Bestellnummer und E-Mail-Adresse. Deine Karten- oder Kontodaten gibst du direkt beim Zahlungsdienstleister ein; wir sehen sie nicht (Art. 6 Abs. 1 lit. b DSGVO).</p>

      <h2>5. E-Mails</h2>
      <p>Bestellbestätigungen, Tickets und wichtige Hinweise zur Veranstaltung versenden wir über einen E-Mail-Dienstleister (vorgesehen: Resend, Plus Five Five Inc., USA, zertifiziert unter dem EU-US Data Privacy Framework).</p>
      <p><strong>Newsletter und Erinnerungen:</strong> Wenn du beim Bestellen zustimmst oder dich über das Anmeldeformular auf unserer Website oder den Websites unserer Häuser anmeldest, informieren wir dich per E-Mail über neue Veranstaltungen (Art. 6 Abs. 1 lit. a DSGVO). Wir speichern dafür deine E-Mail-Adresse, optional deinen Vornamen, das gewählte Haus sowie Zeitpunkt von Anmeldung und Bestätigung (Double-Opt-in, als Nachweis deiner Einwilligung). Du kannst dich jederzeit über den Link in jeder E-Mail oder in „Mein Konto“ abmelden. Erinnerungen kurz vor einer gekauften Veranstaltung sind Teil der Vertragsabwicklung.</p>

      <h2>6. Anfragen für Feiern und Kontakt</h2>
      <p>Wenn du uns über das Formular „Feiern und Gruppen“ oder per E-Mail schreibst, verarbeiten wir deine Angaben, um die Anfrage zu beantworten und ein Angebot zu erstellen (Art. 6 Abs. 1 lit. b DSGVO). Kommt kein Auftrag zustande, löschen wir die Anfrage nach zwölf Monaten.</p>

      <h2>7. VIP-Service am Tisch</h2>
      <p>Scannst du den QR-Code an einem Tisch, speichern wir Tisch, Zeitpunkt und deine Bestellung bzw. deinen Ruf nach Service, damit das Team dich bedienen kann (Art. 6 Abs. 1 lit. b DSGVO). Ein Konto ist dafür nicht nötig.</p>

      <h2>8. Bildergalerie</h2>
      <p>Bei Veranstaltungen fotografieren wir oder beauftragte Fotografinnen und Fotografen. Ausgewählte Bilder zeigen wir in der Bildergalerie, auf den Websites und in den sozialen Kanälen der Häuser. Grundlage ist unser berechtigtes Interesse, über unsere Veranstaltungen zu berichten (Art. 6 Abs. 1 lit. f DSGVO). Möchtest du auf einem Bild nicht zu sehen sein, schreib uns mit dem Link zum Bild; wir entfernen es umgehend.</p>

      <h2>9. Cookies, lokale Speicherung und Tracking</h2>
      <p><strong>Notwendig</strong> (ohne Einwilligung, § 25 Abs. 2 TDDDG): Warenkorb und Einstellungen im Speicher deines Browsers, Anmelde-Cookies für „Mein Konto“, deine Cookie-Auswahl sowie die Herkunft deines Besuchs (zum Beispiel ein Kampagnen-Link), damit wir Bestellungen der richtigen Werbeaktion zuordnen können. Diese Daten bleiben höchstens 30 Tage gespeichert, die Cookie-Auswahl zwölf Monate.</p>
      <p><strong>Marketing</strong> (nur mit Einwilligung, Art. 6 Abs. 1 lit. a DSGVO, § 25 Abs. 1 TDDDG): Einzelne Häuser messen den Erfolg ihrer Werbung mit dem Meta-Pixel (Meta Platforms Ireland Ltd.), dem TikTok-Pixel (TikTok Technology Ltd., Irland), Google Analytics und Google Ads (Google Ireland Ltd.). Dabei können Daten in die USA übertragen werden; die Anbieter sind unter dem EU-US Data Privacy Framework zertifiziert. Du kannst deine Einwilligung jederzeit über „Cookie-Einstellungen“ im Fußbereich widerrufen.</p>

      <h2>10. Karten</h2>
      <p>Auf den Seiten der Häuser zeigen wir eine Karte von Google Maps erst, wenn du auf „Karte anzeigen“ klickst. Erst dann werden Daten (unter anderem deine IP-Adresse) an Google übertragen (Art. 6 Abs. 1 lit. a DSGVO).</p>

      <h2>11. Deine Rechte</h2>
      <p>Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Widerruf erteilter Einwilligungen mit Wirkung für die Zukunft (Art. 15 bis 20 DSGVO). Gegen Verarbeitungen auf Grundlage berechtigter Interessen kannst du jederzeit Widerspruch einlegen (Art. 21 DSGVO). Schreib dafür einfach an <a href="mailto:info@bremer-tor.de">info@bremer-tor.de</a>.</p>
      <p>Du kannst dich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren, zum Beispiel bei der Landesbeauftragten für den Datenschutz Niedersachsen, Prinzenstraße 5, 30159 Hannover.</p>

      <h2>12. Pflicht zur Angabe</h2>
      <p>Ohne Name und E-Mail-Adresse können wir keine Tickets ausstellen. Alle anderen Angaben sind freiwillig.</p>
    </div>
  );
}
