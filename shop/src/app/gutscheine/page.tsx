import type { Metadata } from "next";
import { getAreas, isConfigured } from "@/lib/data";
import { VoucherForm } from "@/components/VoucherForm";
import { SetupNotice } from "@/components/Setup";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Gutscheine" };

export default async function Vouchers({ searchParams }: { searchParams: Promise<{ bereich?: string }> }) {
  if (!isConfigured()) return <SetupNotice />;
  const areas = await getAreas();
  const { bereich } = await searchParams;
  return (
    <div className="detail">
      <div className="stack lg">
        <div className="stack" style={{ gap: 6 }}>
          <div className="label">Gutscheine</div>
          <h1>Abende verschenken</h1>
          <p className="muted" style={{ maxWidth: "58ch" }}>Wertgutschein sofort per E-Mail, zum Ausdrucken oder Weiterleiten. Einlösbar beim Kauf von Tickets und Extras des gewählten Veranstalters, auch in mehreren Teilen. Gültig 3 Jahre zum Jahresende.</p>
        </div>
        <VoucherForm areas={areas.map((a) => ({ id: a.id, name: a.name, slug: a.slug, accent: a.accent }))} initialSlug={bereich} />
      </div>
      <div className="card pad stack">
        <h3>So funktioniert es</h3>
        <ol className="muted" style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 8 }}>
          <li>Veranstalter und Betrag wählen</li>
          <li>Bezahlen, Gutschein kommt sofort per E-Mail</li>
          <li>Beim Ticketkauf den Code im Feld „Gutscheincode“ eingeben</li>
        </ol>
        <p className="dim" style={{ fontSize: ".82rem" }}>Gutscheine gelten nur beim jeweiligen Veranstalter, weil jeder Bereich getrennt abrechnet.</p>
      </div>
    </div>
  );
}
