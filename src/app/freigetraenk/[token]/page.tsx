import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Clock, GlassWater, Lock, XCircle } from "lucide-react";
import QRCode from "qrcode";
import { DRINK_TERMS, drinkUrl, getDrinkVoucher } from "@/lib/drinks";
import { canArea, getStaff } from "@/lib/staff";
import { dateLong, dateTime } from "@/lib/format";
import { redeemDrink } from "./actions";
import "@/app/engage.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Freigetränk", robots: { index: false } };

const MSG: Record<string, [string, string]> = {
  pin: ["bad", "PIN falsch. Bitte erneut versuchen."],
  gesperrt: ["bad", "Zu viele falsche PINs. Einlösen ist 15 Minuten gesperrt."],
  nurpersonal: ["warn", "Für dieses Haus ist keine PIN hinterlegt. Bitte als Mitarbeiter in der Verwaltung anmelden und den Link erneut öffnen."],
  fehler: ["bad", "Das hat nicht geklappt. Bitte erneut versuchen."],
};

export default async function DrinkPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ r?: string }> }) {
  const { token } = await params;
  const { r } = await searchParams;
  const v = await getDrinkVoucher(token);
  if (!v) notFound();
  const staff = await getStaff();
  const staffOk = !!staff && canArea(staff, v.area_id);
  const expired = !v.redeemed_at && new Date(v.valid_until) < new Date();
  // Grün nur direkt nach dem Einlösen (wer später neu lädt, sieht „bereits eingelöst“)
  const justNow = r === "ok" && v.redeemed_at && Date.now() - new Date(v.redeemed_at).getTime() < 3 * 60e3;
  const name = v.newsletter_subscribers.first_name;
  // QR für das Personal: in der Bremer-Tor-App (Verwaltung > Freigetränk einlösen) scannen, dann ohne PIN einlösen
  const qr = !v.redeemed_at && !expired && !staffOk ? await QRCode.toString(drinkUrl(v.token), { type: "svg", margin: 1, errorCorrectionLevel: "M" }) : "";

  return (
    <div className="drink-wrap" style={{ ["--accent" as string]: v.areas.accent }}>
      <div className="card drink-card">
        <div className="drink-head">
          {v.areas.logo_url ? <img src={v.areas.logo_url} alt={v.areas.name} className="drink-logo" /> : <b>{v.areas.name}</b>}
        </div>
        <div className="drink-body stack">
          <span className="drink-ico"><GlassWater size={30} /></span>
          <h1>Freigetränk</h1>
          <p className="muted">{name ? `Für ${name} · ` : ""}gültig im <b>{v.areas.name}</b> bis {dateLong(v.valid_until)}</p>

          {justNow ? (
            <div className="drink-state ok"><CheckCircle2 size={34} /><b>Berechtigt</b><span>Freigetränk ausgeben. Eingelöst um {dateTime(v.redeemed_at!).split(", ").pop()}.</span></div>
          ) : v.redeemed_at ? (
            <div className="drink-state bad"><XCircle size={34} /><b>Bereits eingelöst</b><span>am {dateTime(v.redeemed_at)}{v.redeemed_by && v.redeemed_by !== "PIN" ? ` von ${v.redeemed_by}` : ""}. Kein weiteres Freigetränk.</span></div>
          ) : expired ? (
            <div className="drink-state bad"><Clock size={34} /><b>Abgelaufen</b><span>Dieses Freigetränk war bis {dateLong(v.valid_until)} gültig.</span></div>
          ) : (
            <>
              {qr && <div className="drink-qr" aria-label="QR-Code für das Personal" dangerouslySetInnerHTML={{ __html: qr }} />}
              <div className="drink-note"><Lock size={16} /><span><b>Nur vom Personal einzulösen.</b> Bitte zeig diese Seite an der Bar (das Personal scannt den Code) und tippe nicht selbst auf „Einlösen“, sonst ist das Getränk verfallen.</span></div>
              {r && MSG[r] && <p className={`chip ${MSG[r][0]}`} style={{ whiteSpace: "normal" }}>{MSG[r][1]}</p>}
              <details className="drink-staff" open={staffOk || !!r}>
                <summary>Für das Personal</summary>
                <form action={redeemDrink} className="stack" style={{ gap: 10 }}>
                  <input type="hidden" name="token" value={v.token} />
                  {staffOk ? (
                    <p className="muted" style={{ fontSize: ".88rem" }}>Angemeldet als {staff!.name || staff!.email}. Keine PIN nötig.</p>
                  ) : (
                    <label className="field"><span>PIN des Hauses</span><input name="pin" inputMode="numeric" pattern="[0-9]*" autoComplete="off" maxLength={6} required placeholder="••••" /></label>
                  )}
                  <button className="btn pri drink-btn">Freigetränk einlösen</button>
                </form>
              </details>
            </>
          )}
          <ul className="drink-terms">{DRINK_TERMS.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
      </div>
      <Link href={`/haus/${v.areas.slug}`} className="dim" style={{ fontSize: ".85rem" }}>Nächste Veranstaltungen im {v.areas.name}</Link>
    </div>
  );
}
