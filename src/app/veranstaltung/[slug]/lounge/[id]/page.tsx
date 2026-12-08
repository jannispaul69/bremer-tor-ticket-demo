import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";
import { ArrowLeft, Crown, Users } from "lucide-react";
import { getEventPage } from "@/lib/data";
import { eventTables } from "@/lib/tables";
import { dateLong, eur, time } from "@/lib/format";
import { adminDb } from "@/lib/supabase/admin";
import { sendMail, esc } from "@/lib/email";
import "@/app/booking.css";

export const dynamic = "force-dynamic";

async function load(slug: string, id: string) {
  const d = await getEventPage(slug);
  if (!d || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const open = d.event.status === "published" && new Date(d.event.starts_at).getTime() > Date.now() - 3600e3;
  const l = open ? (await eventTables(d.event.id)).find((t) => t.table_id === id && t.kind === "lounge") : undefined;
  return l ? { ...d, l } : null;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string; id: string }> }): Promise<Metadata> {
  const p = await params;
  const x = await load(p.slug, p.id);
  return x ? { title: `${x.l.label} · ${x.event.title}`, openGraph: x.l.images[0] ? { images: [x.l.images[0]] } : undefined } : {};
}

/** Anfrage für eine Lounge „nur auf Anfrage“: landet unter Verwaltung > Anfragen, Mail an das Haus. */
async function requestLounge(f: FormData) {
  "use server";
  const g = (k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
  const slug = g("slug"), id = g("id");
  const x = await load(slug, id);
  if (!x) redirect(`/veranstaltung/${slug}`);
  if (g("website")) redirect(`/veranstaltung/${slug}/lounge/${id}?gesendet=1`);
  const email = g("email");
  if (!g("name") || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) redirect(`/veranstaltung/${slug}/lounge/${id}?fehler=1#anfrage`);
  let utm: { source?: string } = {};
  try { utm = JSON.parse((await cookies()).get("btt_utm")?.value || "{}"); } catch {}
  const db = adminDb();
  const date = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(new Date(x.event.starts_at));
  await db.from("leads").insert({
    area_id: x.event.area_id, occasion: `VIP-Lounge: ${x.l.label}`.slice(0, 60), preferred_date: date, guests: Number(g("guests", 4)) || null,
    name: g("name", 120), email: email.slice(0, 200), phone: g("phone", 40) || null, extras: [],
    message: [`Veranstaltung: ${x.event.title} (${dateLong(x.event.starts_at)})`, g("message", 1500)].filter(Boolean).join("\n\n"), utm_source: utm.source ?? null,
  });
  if (x.area.contact_email) {
    await sendMail(x.area.contact_email, `Lounge-Anfrage: ${x.l.label} · ${x.event.title}`,
      `<p>Neue Anfrage für <b>${esc(x.l.label)}</b> bei <b>${esc(x.event.title)}</b> (${esc(dateLong(x.event.starts_at))}).</p><p>${esc(g("name", 120))}, ${esc(email)}${g("phone", 40) ? `, ${esc(g("phone", 40))}` : ""}, ${esc(g("guests", 4))} Personen</p><p>Details in der Verwaltung unter „Anfragen Feiern“.</p>`,
      { areaId: x.event.area_id, replyTo: email }).catch(() => undefined);
  }
  redirect(`/veranstaltung/${slug}/lounge/${id}?gesendet=1`);
}

export default async function LoungePage({ params, searchParams }: { params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ gesendet?: string; fehler?: string }> }) {
  const p = await params; const sp = await searchParams;
  const x = await load(p.slug, p.id);
  if (!x) notFound();
  const { event: e, area, l } = x;
  const imgs = l.images;
  return (
    <div className="stack lg" style={{ ["--accent" as string]: area.accent }}>
      <Link href={`/veranstaltung/${e.slug}#lounges`} className="dim row" style={{ gap: 6, textDecoration: "none", fontSize: ".9rem" }}><ArrowLeft size={15} />{e.title}</Link>
      {imgs.length > 0 && (
        <div className={`lounge-gallery ${imgs.length === 1 ? "one" : ""}`}>
          <img src={imgs[0]} alt={l.label} />
          {imgs.length > 1 && <div className="side">{imgs.slice(1, 3).map((u) => <img key={u} src={u} alt="" />)}</div>}
        </div>
      )}
      <div className="detail">
        <div className="stack">
          <span className="label">{area.name} · {dateLong(e.starts_at)}, {time(e.starts_at)} Uhr</span>
          <h1 className="row" style={{ gap: 10 }}><Crown size={26} />{l.label}</h1>
          {l.seats && <span className="muted row" style={{ gap: 6 }}><Users size={15} />bis {l.seats} Personen</span>}
          {l.description && l.description.split(/\n{2,}/).map((t, i) => <p key={i} style={{ maxWidth: "65ch", whiteSpace: "pre-line" }}>{t}</p>)}
          {imgs.length > 3 && <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>{imgs.slice(3).map((u) => <img key={u} src={u} alt="" style={{ width: 160, height: 100, objectFit: "cover", borderRadius: 10 }} />)}</div>}
        </div>
        <div className="sticky stack">
          <div className="card pad stack">
            <h3>Konditionen</h3>
            {l.min_spend_cents > 0 && <div className="sumline"><span>Mindestverzehr</span><span className="num">{eur(l.min_spend_cents)}</span></div>}
            {l.rent_cents > 0 && <div className="sumline"><span>Miete</span><span className="num">{eur(l.rent_cents)}</span></div>}
            {l.deposit_cents > 0 && l.booking_mode === "online" && <div className="sumline"><span>Anzahlung online</span><span className="num">{eur(l.deposit_cents)}</span></div>}
            {l.conditions && <p className="muted" style={{ fontSize: ".86rem", whiteSpace: "pre-line" }}>{l.conditions}</p>}
            {l.rent_cents > 0 && <p className="dim" style={{ fontSize: ".78rem" }}>Die Miete wird vor Ort bezahlt. Die Anzahlung wird auf den Verzehr angerechnet.</p>}
            {!l.available ? <div className="notice">Diese Lounge ist für diesen Termin bereits vergeben.</div>
              : l.booking_mode === "online" ? <Link href={`/veranstaltung/${e.slug}/tisch?lounge=${l.table_id}`} className="btn pri block">Jetzt buchen</Link>
              : <a href="#anfrage" className="btn pri block">Anfrage senden</a>}
          </div>
        </div>
      </div>
      {l.available && l.booking_mode === "request" && (
        <section className="card pad stack" id="anfrage" style={{ maxWidth: 620 }}>
          <h3>Lounge anfragen</h3>
          {sp.gesendet ? <div className="notice ok">Danke! Deine Anfrage ist angekommen. Wir melden uns schnellstmöglich bei dir.</div> : (
            <form action={requestLounge} className="stack">
              <input type="hidden" name="slug" value={e.slug} /><input type="hidden" name="id" value={l.table_id} />
              <input name="website" tabIndex={-1} autoComplete="off" aria-hidden style={{ position: "absolute", left: -5000 }} />
              {sp.fehler && <p className="chip bad">Bitte Name und eine gültige E-Mail angeben.</p>}
              <div className="grid2">
                <label className="field"><span>Name *</span><input name="name" required autoComplete="name" /></label>
                <label className="field"><span>Personen</span><input type="number" name="guests" min={1} max={l.seats ?? 200} defaultValue={Math.min(l.seats ?? 8, 8)} /></label>
                <label className="field"><span>E-Mail *</span><input type="email" name="email" required autoComplete="email" /></label>
                <label className="field"><span>Telefon</span><input type="tel" name="phone" autoComplete="tel" /></label>
              </div>
              <label className="field"><span>Nachricht</span><textarea name="message" rows={3} placeholder="z. B. Geburtstag, Wünsche zu Getränken" /></label>
              <p className="dim" style={{ fontSize: ".78rem" }}>Mit dem Absenden stimmst du zu, dass wir deine Angaben zur Bearbeitung der Anfrage nutzen. <Link href="/datenschutz">Datenschutz</Link></p>
              <button className="btn pri" style={{ alignSelf: "flex-start" }}>Anfrage senden</button>
            </form>
          )}
        </section>
      )}
    </div>
  );
}
