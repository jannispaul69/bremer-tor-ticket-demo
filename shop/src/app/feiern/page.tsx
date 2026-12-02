import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getAreas, isConfigured } from "@/lib/data";
import { adminDb } from "@/lib/supabase/admin";
import { sendMail } from "@/lib/email";
import { SetupNotice } from "@/components/Setup";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Feiern & Gruppen", description: "Weihnachtsfeier, Firmenevent, Geburtstag: unverbindlich anfragen, Angebot in 24 Stunden." };

const EXTRAS = ["Buffet", "Getränkepauschale", "DJ", "Fotobox", "Shuttle"];
const OCCASIONS = ["Weihnachtsfeier", "Firmenevent", "Geburtstag", "Hochzeit", "Kohlfahrt", "Sonstiges"];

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
  return (
    <div className="stack lg">
      <section className="hero" style={{ ["--hero-img" as string]: "url('https://images.pexels.com/photos/14636315/pexels-photo-14636315.jpeg?auto=compress&cs=tinysrgb&w=1600')" }}>
        <div className="label">Feiern & Gruppen</div>
        <h1 style={{ marginTop: 6, maxWidth: "24ch" }}>Weihnachtsfeier, Geburtstag, Firmenevent</h1>
        <p className="muted" style={{ marginTop: 8 }}>Ab 10 Personen machen wir euch ein Angebot: Location, Catering, Getränke und Programm aus einer Hand.</p>
      </section>
      <div className="detail">
        {gesendet ? (
          <div className="card pad stack"><span className="chip ok" style={{ alignSelf: "flex-start" }}>Anfrage gesendet</span><h2>Danke! Wir melden uns innerhalb von 24 Stunden.</h2></div>
        ) : (
          <form action={sendLead} className="card pad stack">
            <h3>Unverbindlich anfragen</h3>
            {fehler && <div className="notice bad">Bitte Name und eine gültige E-Mail-Adresse angeben.</div>}
            <div className="grid2">
              <label className="field"><span>Anlass</span><select name="occasion">{OCCASIONS.map((o) => <option key={o}>{o}</option>)}</select></label>
              <label className="field"><span>Location</span><select name="area_id" defaultValue={areas.find((a) => a.slug === haus)?.id ?? ""}><option value="">Noch offen / beratet mich</option>{areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
              <label className="field"><span>Wunschtermin</span><input type="date" name="date" /></label>
              <label className="field"><span>Personen</span><input type="number" name="guests" min={1} defaultValue={30} /></label>
              <label className="field"><span>Name *</span><input name="name" required /></label>
              <label className="field"><span>Firma (optional)</span><input name="company" /></label>
              <label className="field"><span>E-Mail *</span><input type="email" name="email" required /></label>
              <label className="field"><span>Telefon</span><input type="tel" name="phone" /></label>
            </div>
            <div className="row" style={{ gap: 14 }}>{EXTRAS.map((x) => <label className="check" key={x}><input type="checkbox" name="extras" value={x} /> {x}</label>)}</div>
            <label className="field"><span>Nachricht</span><textarea name="message" rows={4} /></label>
            <input name="website" tabIndex={-1} autoComplete="off" style={{ position: "absolute", left: -9999 }} aria-hidden="true" />
            <p className="dim" style={{ fontSize: ".8rem" }}>Mit dem Absenden willigst du ein, dass wir deine Angaben zur Bearbeitung der Anfrage speichern (siehe <a href="/datenschutz">Datenschutz</a>).</p>
            <button className="btn pri">Anfrage senden</button>
          </form>
        )}
        <div className="card pad stack">
          <h3>So läuft es ab</h3>
          <ol className="muted" style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 8 }}>
            <li>Anfrage senden</li><li>Angebot innerhalb von 24 Stunden</li><li>Online bestätigen und Anzahlung</li><li>Gäste bekommen auf Wunsch eigene Tickets mit QR-Code</li>
          </ol>
        </div>
      </div>
    </div>
  );
}
