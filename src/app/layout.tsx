import { isDemo, siteUrl } from "@/lib/mode";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/montserrat/latin-500.css";
import "@fontsource/montserrat/latin-600.css";
import "@fontsource/montserrat/latin-700.css";
import "@fontsource/jetbrains-mono/latin-500.css";
import "@fontsource/jetbrains-mono/latin-700.css";
import "./globals.css";
import { CartLink } from "@/components/CartLink";
import { TabBar } from "@/components/TabBar";
import { TableLabels } from "@/components/TableLabels";
import { Spotlight } from "@/components/Spotlight";
import "./pages.css";
import { ConsentBanner, CookieSettingsLink } from "@/components/Tracking";
import { isTestMode, noRealMoney } from "@/lib/payments";
import { AppBar } from "@/components/AppBar";
import { BTT_LOGO } from "@/lib/areaLogos";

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
      </head>
      <body>
        {isDemo() ? (
          <div className="testbar"><span className="hide-sm">Testversion mit Beispieldaten: Zahlung nur simuliert, Daten werden zwischendurch zurückgesetzt.</span><span className="show-sm">Testversion mit Beispieldaten</span> · <a href="/admin">Verwaltung</a> · <a href="/einlass">Scanner</a></div>
        ) : isTestMode() && <div className="testbar">Testmodus: Zahlungen werden nur simuliert, es fließt kein Geld.</div>}
        {!isDemo() && !isTestMode() && noRealMoney() && <div className="testbar">Der Online-Verkauf startet in Kürze.</div>}
        <AppBar />
        <header className="top">
          <div className="wrap">
            <Link href="/" className="brand" aria-label="Bremer Tor Tickets, zur Startseite"><img src={BTT_LOGO} alt="Bremer Tor Tickets" width={1748} height={686} /></Link>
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
              <Link href="/widerruf"><b>Vertrag widerrufen</b></Link>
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
