import { designOf } from "@/lib/voucherDesigns";
import { eur } from "@/lib/format";
import { BTT_LOGO, HOUSE_LOGOS } from "@/lib/areaLogos";
import { Logo } from "./Logo";

/** Gutscheinkarte im gewählten Design. Wird in der Vorschau, auf der Bestellseite und in der Druckansicht genutzt. */
export function VoucherCard({ design, cents, name, message, code, expires, cardRef, shine }: {
  design: string; cents: number | null; name?: string | null; message?: string | null; code?: string; expires?: string;
  cardRef?: React.Ref<HTMLDivElement>; shine?: boolean;
}) {
  const d = designOf(design);
  return (
    <div className={`vx-card vd-${d.id}`} ref={cardRef} style={{ ["--accent" as string]: d.accent }}>
      {shine && <div className="vx-shine" />}
      <div className="vd-deco" aria-hidden />
      <div className="vx-top"><img className="vx-brand" src={BTT_LOGO} alt="Bremer Tor Tickets" width={1748} height={686} /><span className="vx-label">Gutschein</span></div>
      <div className="vx-mid">
        <div className="vx-val num">{cents ? eur(cents) : "–"}</div>
        <div className="vx-for">{name ? `für ${name}` : "Wertgutschein"}</div>
        {message && <div className="vx-msg">„{message}“</div>}
      </div>
      <div className="vx-houses" aria-label="Gültig in allen Häusern">{HOUSE_LOGOS.map((h) => <Logo key={h.slug} src={h.src} name={h.name} />)}</div>
      <div className="vx-bottom"><span className="mono">{code ?? "GS-••••-••••"}</span><span>{expires ?? "Gültig in allen 4 Häusern"}</span></div>
    </div>
  );
}
