import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getAreas, isConfigured } from "@/lib/data";
import { adminDb } from "@/lib/supabase/admin";
import { sendMail } from "@/lib/email";
import { SetupNotice } from "@/components/Setup";
import Link from "next/link";
import { ArrowRight, Baby, Briefcase, CalendarCheck, Check, Gem, Leaf, MailCheck, PartyPopper, Send, Sparkles, TreePine, Users } from "lucide-react";
import { PageHero } from "@/components/PageHero";
import { Reveal } from "@/components/Reveal";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Feiern & Gruppen", description: "Weihnachtsfeier, Firmenevent, Geburtstag: unverbindlich anfragen, Angebot in 24 Stunden." };

const EXTRAS = ["Buffet", "Getränkepauschale", "DJ", "Fotobox", "Shuttle"];
const OCCASIONS = ["Weihnachtsfeier", "Firmenevent", "Geburtstag", "Hochzeit", "Kohlfahrt", "Sonstiges"];
const OCC_ICON = { Weihnachtsfeier: TreePine, Firmenevent: Briefcase, Geburtstag: Baby, Hochzeit: Gem, Kohlfahrt: Leaf, Sonstiges: Sparkles } as const;
const STEPS = [
  { Icon: Send, t: "Anfrage senden", d: "Anlass, Termin und Personenzahl reichen für den Anfang." },
  { Icon: MailCheck, t: "Angebot in 24 Stunden", d: "Location, Essen, Getränke und Programm aus einer Hand." },
  { Icon: CalendarCheck, t: "Bestätigen", d: "Online zusagen, Anzahlung leisten, Termin ist fest." },
  { Icon: PartyPopper, t: "Feiern", d: "Auf Wunsch bekommen alle Gäste eigene Tickets mit QR-Code." },
];

async function sendLead(formData: FormData) {
  "use server";
  const g = (k: string) => String(formData.get(k) ?? "").trim();
  if (g("website")) redirect("/feiern?gesendet=1"); // Honeypot gegen Spam-Bots
  const email = g("email");
  if (!g("name") || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) redirect("/feiern?fehler=1");
  const areaId = /^[0-9a-f-]{36}$/.test(g("area_id")) ? g("area_id") : null;
  const store = await cookies();
  let utm: { source?: string } = {};
  try { utm = JSON.parse(store.get("btt_utm")?.value || "{}"); } catch {}
  const db = adminDb();
  await db.from("leads").insert({
    area_id: areaId, occasion: g("occasion").slice(0, 60), preferred_date: g("date") || null,
    guests: Number(g("guests")) || null, name: g("name").slice(0, 120), company: g("company").slice(0, 120) || null,
    email: email.slice(0, 200), phone: g("phone").slice(0, 40) || null, extras: formData.getAll("extras").map(String).filter((x) => EXTRAS.includes(x)),
    message: g("message").slice(0, 2000) || null, utm_source: utm.source ?? null,
  });
  if (areaId) {
    const { data: a } = await db.from("areas").select("contact_email, name").eq("id", areaId).single();
    if (a?.contact_email) await sendMail(a.contact_email, `Neue Anfrage: ${g("occasion")} (${g("guests")} Pers.)`, `<p>Neue Anfrage über Bremer Tor Tickets für ${a.name}.</p><p>Details in der Verwaltung unter „Anfragen“.</p>`);
  }
  redirect("/feiern?gesendet=1");
}

export default async function Groups({ searchParams }: { searchParams: Promise<{ gesendet?: string; fehler?: string; haus?: string }> }) {
  if (!isConfigured()) return <SetupNotice />;
  const { gesendet, fehler, haus } = await searchParams;
  const areas = await getAreas();
  const sel = areas.find((a) => a.slug === haus);
  return (
    <div className="stack lg">
      <PageHero kicker="Feiern & Gruppen" title="Eure Feier, unser Haus" accent={sel?.accent}
        text="Weihnachtsfeier, Geburtstag, Hochzeit oder Firmenevent: Ab 10 Personen machen wir euch ein Angebot, mit Location, Catering, Getränken und Programm aus einer Hand."
        image={sel?.hero_image_url ?? "https://images.pexels.com/photos/14636315/pexels-photo-14636315.jpeg?auto=compress&cs=tinysrgb&w=1800"}>
        <a href="#anfrage" className="btn hs-btn">Jetzt anfragen<ArrowRight size={18} /></a>
        <a href="#haeuser" className="btn hs-ghost">Locations ansehen</a>
      </PageHero>

      <Reveal>
        <section className="stack">
          <h2 className="sec-title">So läuft es ab</h2>
          <div className="steps">
            {STEPS.map(({ Icon, t, d }, i) => (
              <div key={t} className="step spot"><span className="step-n">{i + 1}</span><Icon size={22} className="step-ico" /><b>{t}</b><p className="muted">{d}</p></div>
            ))}
          </div>
        </section>
      </Reveal>

      <section className="fx" id="anfrage" style={{ scrollMarginTop: 80 }}>
        {gesendet ? (
          <div className="card pad stack fx-done">
            <span className="fx-done-ico"><Check size={28} strokeWidth={3} /></span>
            <h2>Danke! Wir melden uns innerhalb von 24 Stunden.</h2>
            <p className="muted">Ihr bekommt das Angebot per E-Mail. Bei Fragen könnt ihr einfach darauf antworten.</p>
            <Link href="/" className="btn" style={{ alignSelf: "flex-start" }}>Zu den Veranstaltungen</Link>
          </div>
        ) : (
          <form action={sendLead} className="card pad stack fx-form">
            <div><div className="label">Unverbindlich anfragen</div><h2 className="sec-title" style={{ marginTop: 4 }}>Was wollt ihr feiern?</h2></div>
            {fehler && <div className="notice bad">Bitte Name und eine gültige E-Mail-Adresse angeben.</div>}
            <div className="fx-occ" role="radiogroup" aria-label="Anlass">
              {OCCASIONS.map((o, i) => {
                const Icon = OCC_ICON[o as keyof typeof OCC_ICON];
                return <label key={o} className="fx-tile"><input type="radio" name="occasion" value={o} defaultChecked={i === 0} /><Icon size={22} /><span>{o}</span></label>;
              })}
            </div>
            <div className="vx-step"><span>2</span>Wo und wann?</div>
            <div className="fx-areas" role="radiogroup" aria-label="Location">
              <label className="fx-chip"><input type="radio" name="area_id" value="" defaultChecked={!sel} /><span>Noch offen, beratet mich</span></label>
              {areas.map((a) => <label key={a.id} className="fx-chip" style={{ ["--c" as string]: a.accent }}><input type="radio" name="area_id" value={a.id} defaultChecked={sel?.id === a.id} /><span><i className="dot" style={{ background: a.accent }} />{a.name}</span></label>)}
            </div>
            <div className="grid2">
              <label className="field"><span>Wunschtermin</span><input type="date" name="date" /></label>
              <label className="field"><span>Personen</span><input type="number" name="guests" min={1} defaultValue={30} /></label>
            </div>
            <div className="vx-step"><span>3</span>Was darf dazu?</div>
            <div className="fx-areas">{EXTRAS.map((x) => <label className="fx-chip" key={x}><input type="checkbox" name="extras" value={x} /><span>{x}</span></label>)}</div>
            <div className="vx-step"><span>4</span>Eure Kontaktdaten</div>
            <div className="grid2">
              <label className="field"><span>Name *</span><input name="name" required autoComplete="name" /></label>
              <label className="field"><span>Firma (optional)</span><input name="company" autoComplete="organization" /></label>
              <label className="field"><span>E-Mail *</span><input type="email" name="email" required autoComplete="email" /></label>
              <label className="field"><span>Telefon</span><input type="tel" name="phone" autoComplete="tel" /></label>
            </div>
            <label className="field"><span>Nachricht</span><textarea name="message" rows={4} placeholder="Wünsche, Fragen, Ideen …" /></label>
            <input name="website" tabIndex={-1} autoComplete="off" style={{ position: "absolute", left: -9999 }} aria-hidden="true" />
            <p className="dim" style={{ fontSize: ".8rem" }}>Mit dem Absenden willigst du ein, dass wir deine Angaben zur Bearbeitung der Anfrage speichern (siehe <a href="/datenschutz">Datenschutz</a>).</p>
            <button className="btn pri vx-buy"><Send size={18} />Anfrage senden</button>
          </form>
        )}
      </section>

      <Reveal>
        <section className="stack" id="haeuser" style={{ scrollMarginTop: 80 }}>
          <div><div className="label">Locations</div><h2 className="sec-title">Vier Häuser, viele Möglichkeiten</h2></div>
          <div className="venues">
            {areas.map((a) => {
              const first = (a.highlights ?? "").split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 3);
              return (
                <Link key={a.id} href={`/haus/${a.slug}`} className="venue spot" style={{ ["--accent" as string]: a.accent }}>
                  <div className="venue-img" style={a.hero_image_url ? { backgroundImage: `url('${a.hero_image_url}')` } : undefined} />
                  <div className="venue-body">
                    <span className="venue-area"><i className="dot" style={{ background: a.accent }} />{a.city}</span>
                    <h3>{a.name}</h3>
                    {a.tagline && <p className="muted" style={{ fontSize: ".9rem" }}>{a.tagline}</p>}
                    {first.length > 0 && <ul className="venue-list">{first.map((h) => <li key={h}><Check size={13} />{h}</li>)}</ul>}
                    <span className="venue-go">Zum Haus <ArrowRight size={15} /></span>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      </Reveal>
    </div>
  );
}
