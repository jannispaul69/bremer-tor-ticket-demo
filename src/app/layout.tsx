import { isDemo, siteUrl } from "@/lib/mode";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import { CartLink } from "@/components/CartLink";
import { TabBar } from "@/components/TabBar";
import { TableLabels } from "@/components/TableLabels";
import { Spotlight } from "@/components/Spotlight";
import "./pages.css";
import { ConsentBanner, CookieSettingsLink } from "@/components/Tracking";
import { isTestMode, noRealMoney } from "@/lib/payments";
import { AppBar } from "@/components/AppBar";

export const metadata: Metadata = {
  title: { default: "Bremer Tor Tickets", template: "%s · Bremer Tor Tickets" },
  description: "Tickets für Bremer Tor bei Schierenbeck, Bremer Tor Event, Hudson Eventloft und Waldbühne Bremen. Direkt beim Veranstalter, sofort aufs Handy.",
  metadataBase: new URL(siteUrl()),
};
export const viewport: Viewport = { themeColor: "#0e0f11", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de" suppressHydrationWarning>
      <head>
        {/* Mitarbeiter-App: Shop-Kopf, -Fuß und Cookie-Hinweis ausblenden (CSS über html[data-app]) */}
        <script dangerouslySetInnerHTML={{ __html: `if(/BremerTorApp/.test(navigator.userAgent))document.documentElement.setAttribute("data-app","")` }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        {/* OFFEN: Für DSGVO-Sicherheit Schriften später lokal ausliefern statt von Google Fonts. */}
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Montserrat:wght@500;600;700&family=JetBrains+Mono:wght@500;700&display=swap" />
      </head>
      <body>
        {isDemo() ? (
          <div className="testbar"><span className="hide-sm">Testversion mit Beispieldaten: Zahlung nur simuliert, Daten werden zwischendurch zurückgesetzt.</span><span className="show-sm">Testversion mit Beispieldaten</span> · <a href="/admin">Verwaltung</a> · <a href="/einlass">Scanner</a></div>
        ) : isTestMode() && <div className="testbar">Testmodus: Zahlungen werden nur simuliert, es fließt kein Geld.</div>}
        {!isDemo() && !isTestMode() && noRealMoney() && <div className="testbar">Der Online-Verkauf startet in Kürze.</div>}
        <AppBar />
        <header className="top">
          <div className="wrap">
            <Link href="/" className="brand"><span className="brand-mark">BTT</span>Bremer Tor Tickets</Link>
            <nav className="mainnav" aria-label="Hauptmenü">
              <Link href="/">Veranstaltungen</Link>
              <Link href="/gutscheine">Gutscheine</Link>
              <Link href="/feiern">Feiern & Gruppen</Link>
              <Link href="/galerie">Fotos</Link>
              <Link href="/konto">Mein Konto</Link>
            </nav>
            <CartLink />
          </div>
        </header>
        <main><div className="wrap">{children}</div></main>
        <footer className="foot">
          <div className="wrap row between">
            <span>Bremer Tor Tickets · Tickets direkt beim Veranstalter</span>
            <span className="row" style={{ gap: 16 }}>
              <Link href="/galerie">Fotos</Link>
              <Link href="/newsletter">Newsletter</Link>
              <Link href="/newsletter#kalender">Kalender-Abo</Link>
              <Link href="/impressum">Impressum</Link>
              <Link href="/datenschutz">Datenschutz</Link>
              <CookieSettingsLink />
              <Link href="/agb">AGB</Link>
            </span>
          </div>
        </footer>
        <TabBar />
        <TableLabels />
        <Spotlight />
        <ConsentBanner />
      </body>
    </html>
  );
}
