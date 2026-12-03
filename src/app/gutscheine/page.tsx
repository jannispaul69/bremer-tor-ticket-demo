import type { Metadata } from "next";
import { CalendarClock, Gift, Mail, Split } from "lucide-react";
import { getAreas, isConfigured } from "@/lib/data";
import { VoucherForm } from "@/components/VoucherForm";
import { SetupNotice } from "@/components/Setup";
import { PageHero } from "@/components/PageHero";
import { Reveal } from "@/components/Reveal";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Gutscheine" };

const STEPS = [
  { Icon: Gift, t: "Haus und Betrag wählen", d: "Für Bremer Tor, Bremer Tor Event, Hudson Eventloft oder Waldbühne, ab 5 €." },
  { Icon: Mail, t: "Sofort per E-Mail", d: "Nach dem Bezahlen kommt der Gutschein per E-Mail, zum Ausdrucken oder Weiterleiten." },
  { Icon: Split, t: "In Teilen einlösen", d: "Beim Ticketkauf den Code eingeben. Ein Restbetrag bleibt für das nächste Mal." },
  { Icon: CalendarClock, t: "3 Jahre gültig", d: "Bis zum Ende des dritten Jahres nach dem Kauf." },
];

export default async function Vouchers({ searchParams }: { searchParams: Promise<{ bereich?: string }> }) {
  if (!isConfigured()) return <SetupNotice />;
  const areas = await getAreas();
  const { bereich } = await searchParams;
  const sel = areas.find((a) => a.slug === bereich);
  return (
    <div className="stack lg">
      <PageHero kicker="Gutscheine" title="Abende verschenken" accent={sel?.accent}
        text="Ein Abend mit Freunden, ein Brunch oder die nächste Party: Wertgutscheine sofort per E-Mail."
        image="https://images.pexels.com/photos/5872351/pexels-photo-5872351.jpeg?auto=compress&cs=tinysrgb&w=1800">
        <a href="#gutschein" className="btn hs-btn">Gutschein gestalten</a>
      </PageHero>
      <section id="gutschein" style={{ scrollMarginTop: 80 }}>
        <VoucherForm areas={areas.map((a) => ({ id: a.id, name: a.name, slug: a.slug, accent: a.accent }))} initialSlug={bereich} />
      </section>
      <Reveal>
        <section className="stack">
          <h2 className="sec-title">So funktioniert es</h2>
          <div className="steps">
            {STEPS.map(({ Icon, t, d }, i) => (
              <div key={t} className="step spot"><span className="step-n">{i + 1}</span><Icon size={22} className="step-ico" /><b>{t}</b><p className="muted">{d}</p></div>
            ))}
          </div>
          <p className="dim" style={{ fontSize: ".82rem" }}>Gutscheine gelten nur im jeweiligen Haus, weil jedes Haus getrennt abrechnet.</p>
        </section>
      </Reveal>
    </div>
  );
}
