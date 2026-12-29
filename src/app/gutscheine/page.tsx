import type { Metadata } from "next";
import { CalendarClock, Gift, Mail, Split, Building2 } from "lucide-react";
import { getAreas, isConfigured } from "@/lib/data";
import { VoucherForm } from "@/components/VoucherForm";
import { SetupNotice } from "@/components/Setup";
import { PageHero } from "@/components/PageHero";
import { Reveal } from "@/components/Reveal";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Gutscheine" };

const STEPS = [
  { Icon: Gift, t: "Design und Betrag wählen", d: "Sechs Designs von Klassisch bis Geburtstag, ab 5 €." },
  { Icon: Mail, t: "Digital, gedruckt oder per Post", d: "Sofort per E-Mail, als Druckvorlage zum Selbstdrucken oder als Karte im Umschlag." },
  { Icon: Building2, t: "Gilt in allen Häusern", d: "Bremer Tor bei Schierenbeck, Bremer Tor Event, Hudson Eventloft und Waldbühne Bremen." },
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
        text="Ein Abend mit Freunden, ein Brunch oder die nächste Party: Wertgutscheine für alle vier Häuser, digital, zum Selbstdrucken oder per Post."
        image="https://images.pexels.com/photos/5872351/pexels-photo-5872351.jpeg?auto=compress&cs=tinysrgb&w=1800">
        <a href="#gutschein" className="btn hs-btn">Gutschein gestalten</a>
      </PageHero>
      <section id="gutschein" style={{ scrollMarginTop: 80 }}>
        <VoucherForm areas={areas.map((a) => ({ id: a.id, name: a.name, slug: a.slug, accent: a.accent, seller: !!a.legal_entity }))} initialSlug={bereich} />
      </section>
      <Reveal>
        <section className="stack">
          <h2 className="sec-title">So funktioniert es</h2>
          <div className="steps">
            {STEPS.map(({ Icon, t, d }, i) => (
              <div key={t} className="step spot"><span className="step-n">{i + 1}</span><Icon size={22} className="step-ico" /><b>{t}</b><p className="muted">{d}</p></div>
            ))}
          </div>
        </section>
      </Reveal>
    </div>
  );
}
