import type { Metadata } from "next";
import Script from "next/script";

export const metadata: Metadata = { title: "Popup-Test", robots: { index: false } };

/** Testseite fürs Newsletter-Popup, so wie es auf den Wix-Seiten erscheint. */
export default async function PopupTest({ searchParams }: { searchParams: Promise<{ haus?: string }> }) {
  const haus = ((await searchParams).haus ?? "alle").replace(/[^a-z0-9-]/g, "").slice(0, 60) || "alle";
  return (
    <div className="card pad stack" style={{ maxWidth: 640, margin: "24px auto" }}>
      <h1>Popup-Test: {haus}</h1>
      <p className="muted">So sieht das Newsletter-Popup auf der Website aus. Hier erscheint es sofort und merkt sich nichts. Eine Anmeldung hier ist echt (Bestätigungsmail).</p>
      <Script src={`/api/newsletter/popup?haus=${haus}&test=1`} strategy="afterInteractive" />
    </div>
  );
}
