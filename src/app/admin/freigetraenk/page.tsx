import type { Metadata } from "next";
import { requirePerm } from "@/lib/staff";
import { DrinkScanner } from "./DrinkScanner";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Freigetränk einlösen", robots: { index: false, follow: false } };

export default async function DrinkScanPage() {
  await requirePerm("drinks");
  return (
    <div className="scan-wrap stack">
      <div><div className="label">Bar</div><h1>Freigetränk einlösen</h1>
        <p className="muted">QR-Code auf der Freigetränk-Seite des Gastes scannen. Weil du angemeldet bist, brauchst du keine PIN.</p></div>
      <DrinkScanner />
    </div>
  );
}
