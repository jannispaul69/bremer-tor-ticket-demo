# Bremer Tor Tickets

Ein gemeinsamer Ticketshop für alle Häuser: **Bremer Tor bei Schierenbeck, Bremer Tor Event, Hudson Eventloft, Waldbühne Bremen**.
Ersetzt Hansa-Ticket. Jede Veranstaltung und jede Bestellung gehört zu genau einem Bereich; in der Verwaltung lässt sich
alles **Gesamt** oder **je Bereich** auswerten, ohne dass Zahlen vermischt werden.

Live: https://www.bremertor-tickets.de (ohne Supabase-Zugangsdaten startet eine eingebaute Testdatenbank, siehe `src/lib/mode.ts`).
Die erste klickbare Demo (statisches HTML) liegt unter `public/demo/` und ist unter `/demo` erreichbar.

## Architektur (und warum)

| Baustein | Wahl | Begründung |
|---|---|---|
| Web-App | **Next.js 16** (App Router, TypeScript) auf **Vercel** | Shop, Verwaltung und Scanner in einer Codebasis; Seiten werden serverseitig gerendert (schnell, SEO für Veranstaltungen); Vercel ist schon im Einsatz. |
| Datenbank, Login | **Supabase** (Postgres, Auth, Region EU) | Echte relationale Datenbank mit Transaktionen. Kontingente, Ticketnummern und Gutscheinguthaben werden **in der Datenbank atomar** vergeben, so gibt es keine Überbuchung und keine doppelten Nummern, auch wenn 500 Leute gleichzeitig kaufen. Login per E-Mail-Link ohne Passwort. Rechte über Row Level Security. |
| Zahlung | **Stripe Checkout**, ohne Schlüssel **Testmodus** | Karte, PayPal, Klarna, Apple/Google Pay. Verzögerte Zahlarten (SEPA-Lastschrift, Überweisung) sind ausgeblendet, weil Tickets sofort ausgegeben werden. Anbieter ist austauschbar. |
| E-Mail | Eigenes Strato-Postfach per SMTP | Bestellbestätigung mit Link zu den Tickets, Erinnerungen, Newsletter (gestaffelt). Ohne `SMTP_PASS` nur Protokoll. |
| QR-Codes | HMAC-signiert (`BTT1.<Ticketnummer>.<Signatur>`) | Ticketnummern lassen sich nicht ausdenken. Der Einlass prüft zusätzlich online (Entwertung, Storno, richtige Veranstaltung). |

## Funktionen

**Shop** (`/`): Veranstaltungen aller Bereiche mit Filter nach Veranstalter und Kategorie · Veranstaltungsseite mit Ticketkategorien,
Restplatz-Anzeige, **Paketen** (z. B. „Firmen-Paket für 8") und **Extras/Upsells** (Garderobe, Getränkemarken, Shuttle …) ·
Warenkorb und Kasse mit **Rabattcode** und **Wertgutschein** · keine Vorverkaufsgebühr · Bestätigungsseite mit
**nummerierten Tickets und QR-Code**, druckbar als A4/PDF · **Gutscheine** kaufen (`/gutscheine`) · **Anfrageformular Feiern & Gruppen** (`/feiern`) ·
**Mein Konto** (`/konto`): Login per E-Mail-Link, alle Tickets, **Ticket umschreiben** auf andere Person (bis Einlassbeginn), Gutscheine mit Restguthaben, Bestellungen ·
Cookie-Hinweis, Pixel erst nach Zustimmung · schema.org-Daten und Sitemap für Google.

**Verwaltung** (`/admin`, mit Bereichsfilter Gesamt / je Bereich auf jeder Seite):
Übersicht (Umsatz, Tickets, Ø Bestellwert, Extras, Gutscheine, Umsatz je Tag, je Bereich, Herkunft/UTM, Zahlarten) ·
Veranstaltungen anlegen, duplizieren, Kategorien/Kontingente/Pakete pflegen, Verkauf starten/pausieren/absagen ·
Bestellungen suchen, Bestätigung erneut senden, stornieren · Kunden mit Newsletter-Einwilligung, CSV-Export ·
Einlass-Auswertung (Quote, Kurve je 15 Minuten, No-Shows, Scan-Protokoll, Gästeliste CSV) ·
Gutscheine & Rabattcodes · Extras je Bereich · Anfragen Feiern (Status, Zuordnung, Notiz) ·
Tracking je Bereich (Meta, TikTok, GA4, Google Ads) und **Link-Generator mit UTM** · Team & Rollen (Admin, Bereichsleitung, nur Einlass).

**Bildergalerie**: Verwaltung legt je Veranstaltung einen **Upload-Link für Fotografen** an (`/fotograf/<token>`, kein Konto nötig, gültig bis Datum, deaktivierbar).
Bilder werden am Handy verkleinert, hochgeladen und warten unter `/admin/galerie` auf **Freigabe** (Auswahl antippen: freigeben, ablehnen, löschen, Titelbild).
Nach „Galerie veröffentlichen“ sehen Besucher sie unter `/galerie/<veranstaltung>` (Vollbild, Wischen, Download, Teilen), verlinkt auf Veranstaltungs- und Hausseite und unter `/galerie`.
Dateien liegen im privaten Supabase-Bucket `galerie` und werden nur ausgeliefert, wenn freigegeben (Testmodus: im Arbeitsspeicher).

**Abendkasse** (`/kasse`, Tablet oder Handy): Kasse öffnen mit Wechselgeld, Veranstaltung wählen, Tickets und Extras antippen,
kassieren **bar** (Rückgeld-Rechner), mit **Karte** am Terminal oder **online** (QR-Code: Gast zahlt per Stripe auf dem eigenen Handy und bekommt die Tickets dort).
Optional Name/E-Mail (Tickets per Mail), Rabattcode, **Gast gleich einlassen**. Danach Tickets drucken (`/kasse/beleg/<id>`) oder per QR aufs Handy geben.
Verkauft auch nach Ende des Online-Vorverkaufs bis Veranstaltungsende; Kontingente sind dieselben wie online. Stornos (Kassenleitung), **Kassensturz** mit Soll/Ist-Differenz
und **Kassenbericht** (`/kasse/bericht/<id>`). Verwaltung: `/admin/kasse` (Kassenschichten je Haus, Bar/Karte/Online, Differenzen).
Kartenterminal: `POS_TERMINAL=manuell` (Standard: beliebiges EC-/Kartenterminal, Kasse bestätigt „Zahlung erfolgreich“). Direkte Anbindung (SumUp oder Stripe Terminal) ist vorbereitet, aber offen.

**Rollen & Rechte** (`src/lib/roles.ts`, Verwaltung unter `/admin/team`): Admin, Bereichsleitung, Kassenleitung, Abendkasse, Einlass. Eine Person kann mehrere Rollen haben,
Bereiche begrenzen sie auf einzelne Häuser. Neue Rolle = ein Eintrag in `ROLES`. Testmodus-Zugänge: `kasse@bremer-tor.de` (Hudson), `kassenleitung@bremer-tor.de`, `einlass@bremer-tor.de`.

**VIP-Service** (`/admin/vip`, `/vip`, `/tisch/<code>`): VIP-Ecken und Tische fest je Haus, je Tisch ein QR-Code (Druckseite mit 4 Aufstellern je A4, Code bei Verlust neu erzeugen).
Je Veranstaltung: Service aus / automatisch (2 Std. vor Einlass bis 3 Std. nach Ende) / jetzt offen, eigene Karte (Kategorie, Preis, optional nur für bestimmte Ecken; Beispielkarte oder Karte einer anderen Veranstaltung übernehmen) und Auswertung (Bestellwert, Rufe, Reaktionszeit, Renner).
Gäste scannen den Code ohne App und Konto: bestellen, Betreuer rufen, Rechnung anfordern, Status live sehen. Bezahlt wird vor Ort beim Betreuer.
Die **VIP-App** (`/vip`, Rollen *VIP-Betreuung* und *Tresen*) zeigt Aufträge live mit Ecke, Tisch, Inhalt und Wartezeit: übernehmen, servieren, zurückgeben, stornieren; Filter nach Ecke und Art, Ton und Vibration bei neuen Aufträgen, Bildschirm bleibt an.
**Push-Nachrichten** (Web Push): In der VIP-App „Push einschalten“, dann kommen neue Aufträge auch bei gesperrtem Handy (Android: Chrome; iPhone ab iOS 16.4: VIP-App über Teilen > Zum Home-Bildschirm installieren und von dort öffnen). Gefiltert nach gewählten Ecken, Tresen nur Bestellungen. Produktiv `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY` setzen (`npx web-push generate-vapid-keys`), sonst gilt ein Testschlüssel nur im Testmodus.

**Einlass** (`/einlass`): Scanner im Handy-Browser (Kamera, BarcodeDetector bzw. jsQR), Ampel grün/gelb/rot, Name, Kategorie und Extras
des Gastes, Zähler „drin / verkauft", manuelle Eingabe der Ticketnummer, letzten Scan rückgängig machen. Funktioniert auch mit
Handscannern, die als Tastatur arbeiten (in das Eingabefeld scannen).

## Datenmodell (Kurzfassung)

`areas` (Bereiche) → `events` → `ticket_categories`, `packages` · `addons` (je Bereich) · `customers` ·
`orders` (immer **ein** Bereich) → `order_items` → `tickets` (nummeriert je Veranstaltung: `BT-1231-00042-6`) ·
`vouchers`, `discount_codes` (je Bereich) · `scans`, `ticket_transfers`, `leads`, `staff`.
Logik in `supabase/migrations/*_functions.sql`: `create_order`, `finalize_order`, `release_order`, `check_in`,
`transfer_ticket`, `report_overview`, `report_events`, `report_entry_curve`, `report_customers`.

## Einrichten

1. Supabase-Projekt anlegen (Region Frankfurt `eu-central-1`).
2. Migrationen aus `supabase/migrations/` der Reihe nach im SQL-Editor ausführen (oder `supabase db push`).
   Für eine Testumgebung zusätzlich `supabase/seed.sql` (Beispielveranstaltungen, **nicht** in Produktion).
3. In Supabase unter Authentication > URL Configuration die Shop-Adresse und `https://<domain>/auth/callback` eintragen.
4. Ersten Admin anlegen: in Supabase unter Authentication einen Benutzer mit der eigenen E-Mail anlegen, dann im SQL-Editor
   `insert into staff (user_id, name, role) values ('<user-id>', 'Jannis', 'admin');` Danach weitere Zugänge unter `/admin/team`.
5. Vercel: Projekt aus diesem Repository (Framework Next.js, `vercel.json` setzt es), Umgebungsvariablen aus `.env.example` setzen. Ohne Supabase-Variablen läuft der Testmodus.
6. Lokal: `npm install`, `.env.local` aus `.env.example` füllen, `npm run dev`.

Checks: `npm run lint` (TypeScript), `npm test`, `npm run build`. Die SQL-Funktionen wurden lokal gegen Postgres 16 getestet
(Kauf, Rabatt, Gutschein, Paket, Kontingent-Grenze, gemischter Warenkorb, Check-in doppelt/falsche Veranstaltung, Umschreiben, Auswertung, Zugriffsrechte).

## Stripe einrichten

1. Konto anlegen und freischalten, unter Settings > Payment methods die Zahlarten einschalten (PayPal braucht die Verknüpfung mit einem PayPal-Geschäftskonto).
2. Webhook anlegen: `https://www.bremertor-tickets.de/api/payment/webhook/stripe` (genau diese Adresse mit www, Stripe folgt keinen Weiterleitungen) mit `checkout.session.completed`, `checkout.session.expired`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`.
3. In Vercel (Production, als Secret) `STRIPE_SECRET_KEY` und `STRIPE_WEBHOOK_SECRET` setzen, `PAYMENT_PROVIDER=stripe`, `NEXT_PUBLIC_SITE_URL=https://www.bremertor-tickets.de`, danach neu deployen.
4. Verwaltung > Zahlung zeigt, ob alles stimmt. Mit Testschlüssel (`sk_test_`) können nur angemeldete Mitarbeitende kaufen; Webhook und Schlüssel müssen beide aus demselben Modus stammen.

Erstattungen immer in der Verwaltung (Bestellung) auslösen, nicht im Stripe-Dashboard: Dort ausgelöste Erstattungen kommen im Shop nicht an.
`CHECKOUT_LOCKED=1` sperrt kostenpflichtige Online-Käufe für alle außer angemeldeten Mitarbeitenden.

## Annahmen (bitte bestätigen oder korrigieren)

- **Ein Warenkorb = ein Bereich.** Legt jemand Tickets eines zweiten Veranstalters in den Warenkorb, fragt der Shop, ob erst bezahlt oder geleert werden soll. Grund: Hinter den Bereichen stehen teils verschiedene Firmen, Geld und Belege müssen getrennt bleiben.
- **Gutscheine gelten nur im Bereich**, in dem sie gekauft wurden. Gutscheinverkäufe zählen erst bei Einlösung als Umsatz.
- Tickets laufen zunächst auf den Namen der bestellenden Person, Umschreiben ist bis Einlassbeginn möglich. Der QR-Code bleibt dabei gleich.
- Reservierung: 20 Minuten, mit Stripe 35 Minuten (Stripe-Zahlungsseiten gelten mindestens 30 Minuten).
- Gutscheine gültig 3 Jahre zum Jahresende (gesetzliche Regelverjährung).
- Newsletter: eine Anmeldung für „Bremer Tor Tickets“ mit Auswahl der Häuser (leer = alle). Aussendung je Haus geht an alle, die das Haus oder alle Häuser gewählt haben. Double-Opt-in Pflicht, Häkchen beim Kauf meldet für das Haus der Bestellung an.
- Erinnerungsmail standardmäßig 24 Std. vor Beginn (je Veranstaltung einstellbar, 0 = aus), Versand täglich 9 Uhr.
- Ticket-Präfixe: BTE, BT, HE, WB (Waldbühne), SB, B3. Farben wie in der Demo.
- Startseite = zentrale Anlaufstelle: Häuser (Bremer Tor bei Schierenbeck, Bremer Tor Event, Hudson Eventloft, Waldbühne Bremen) mit Link zur eigenen Website und Seite je Haus unter `/haus/<slug>`. Diese Adresse kommt als Ticket-Link auf die Websites der Häuser. Seebühne und Brinkumer 3Days gehören nicht dazu (Entscheidung 02.12.2026).

## Offene Punkte (Platzhalter im Code)

- **Mehrere Firmen**: Alle Häuser laufen über ein Stripe-Konto. Soll Hudson-Geld direkt an die UG gehen, braucht es ein zweites Konto (Stripe Connect oder Schlüssel je Bereich).
- **Rechnungen** (`src/lib/invoices.ts`, Verwaltung unter `/admin/rechnungen`): fertig, je Firma ausgeschaltet, bis der Steuerberater Steuersätze und Muster geprüft hat. Nummern `BTG-2027-00001` / `HUD-2027-00001`, unveränderlich, Storno als eigene Rechnung, E-Rechnung (EN 16931, CII-XML) für Firmenkunden. MwSt.-Satz je Veranstaltung und Extra, Standard 19 %. Erstattungen immer über die Verwaltung buchen (oder `creditInvoice` aufrufen), sonst fehlt die Stornorechnung.
- **Rechtstexte**: AGB, Datenschutz, Impressum und Widerruf (`/widerruf`, elektronische Widerrufsfunktion nach § 356a BGB) sind vorbereitet, anwaltliche Prüfung steht aus. Offen: Betreiber der Waldbühne, USt-IdNr. der Hudson UG.
- **Apple Wallet / Google Wallet**: fertig eingebaut (`src/lib/wallet.ts`), ohne Zugänge blendet der Shop den jeweiligen Knopf und den Hinweis in den Mails aus. Für echte Wallet-Tickets setzen: `APPLE_WALLET_PASS_TYPE_ID`, `APPLE_WALLET_TEAM_ID`, `APPLE_WALLET_CERT`, `APPLE_WALLET_KEY` (+ `APPLE_WALLET_KEY_PASSPHRASE`), `APPLE_WALLET_WWDR` (PEM, Base64) aus dem Apple Developer Program; `GOOGLE_WALLET_ISSUER_ID` und `GOOGLE_WALLET_SERVICE_ACCOUNT` (JSON-Schlüssel) aus der Google Pay & Wallet Console.
- **E-Mail-Versand**: eigenes Postfach per SMTP (`SMTP_PASS`, dazu `SMTP_USER`, `MAIL_FROM`; Standard-Server `smtp.strato.de:465`). `MAIL_PER_HOUR` (Standard 100) begrenzt Newsletter, der Cron `/api/cron/mails` verschickt alle 10 Minuten weiter und wiederholt gescheiterte Bestellmails. Alternativ `BREVO_API_KEY`, `POSTMARK_TOKEN` oder `RESEND_API_KEY`. Ohne Schlüssel landen Mails nur im Versandprotokoll (Verwaltung > Newsletter & Mails) mit Vorschau. `CRON_SECRET` für die täglichen Cron-Jobs.
- **Mevnt-Abgleich** (Events BTT → Mevnt): `MEVNT_SUPABASE_URL` (https://mbmollnaxlxvfgglgyrm.supabase.co) und `MEVNT_SERVICE_ROLE_KEY` (service_role-Schlüssel des Projekts mevnt-crm). Status, Ortszuordnung und Vorschau unter Verwaltung > Mevnt-Abgleich.
- **Abendkasse und Kassengesetz (KassenSichV)**: Barverkäufe über ein elektronisches Kassensystem brauchen in Deutschland eine **zertifizierte TSE** (z. B. Cloud-TSE von fiskaly), Belegausgabe und Meldung beim Finanzamt. Vor dem echten Einsatz mit Bargeld anbinden (mit Steuerberatung klären); bis dahin nur Karte/online oder die bisherige Kasse für Bargeld.
- **Kartenterminal** direkt anbinden (SumUp oder Stripe Terminal), damit der Betrag automatisch aufs Terminal geht.
- **Offline-Scanner** (Einlass bei schlechtem Netz): aktuell online-Prüfung.
- **Server-seitiges Tracking** (Meta Conversions API, TikTok Events API).
- Bilder-Upload in der Verwaltung (aktuell Bild-URL), Schriften lokal ausliefern statt Google Fonts.
- Saalpläne mit Sitzplatzwahl (falls für Seebühne nötig).
- Datenübernahme aus Hansa-Ticket (Kunden mit Einwilligung, bereits verkaufte Tickets).
