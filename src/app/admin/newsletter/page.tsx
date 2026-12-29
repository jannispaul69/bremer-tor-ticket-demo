import Link from "next/link";
import { requirePerm, scopeFor } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { AreaFilter } from "@/components/admin/AreaFilter";
import { dateLong, dateTime, int } from "@/lib/format";
import { mailProvider } from "@/lib/email";
import { deleteTemplate, runReminders, saveDrinkSettings, saveTemplate, sendCampaignAction, testCampaign } from "./actions";
import { BUILTIN_TEMPLATES, eventTemplate } from "@/lib/nlTemplates";
import { siteUrl } from "@/lib/mode";
import { CopyField } from "@/components/admin/CopyField";
import "@/app/engage.css";

export const dynamic = "force-dynamic";

const KIND: Record<string, string> = { order: "Bestellung", reminder: "Erinnerung", newsletter: "Newsletter", optin: "Bestätigung Anmeldung", other: "Sonstige" };
const STATUS: Record<string, [string, string]> = { confirmed: ["bestätigt", "ok"], pending: ["unbestätigt", "warn"], unsubscribed: ["abgemeldet", ""] };

export default async function NewsletterAdmin({ searchParams }: { searchParams: Promise<{ bereich?: string; ok?: string; n?: string; fehler?: string; status?: string; vorlage?: string; event?: string }> }) {
  const staff = await requirePerm("newsletter");
  const sp = await searchParams;
  const scope = scopeFor(staff, sp.bereich);
  const db = adminDb();
  const all = staff.areaIds === null;
  const back = sp.bereich ? `/admin/newsletter?bereich=${sp.bereich}` : "/admin/newsletter";
  const since30 = new Date(Date.now() - 30 * 864e5).toISOString();

  // Empfänger je Segment (bestätigt), Zahlen, Aussendungen, Protokoll, fällige Erinnerungen
  const segs = [...(all && !scope.selected ? [{ id: null as string | null, name: "Alle Häuser" }] : []), ...staff.areas.filter((a) => scope.ids.includes(a.id)).map((a) => ({ id: a.id as string | null, name: a.name }))];
  const segCounts = await Promise.all(segs.map(async (sg) => ((await db.rpc("newsletter_recipients", { p_area: sg.id })).data ?? []).length));
  const subsQ = db.rpc("newsletter_list", { p_areas: scope.ids, p_status: sp.status && STATUS[sp.status] ? sp.status : null, p_limit: 100 });
  let logQ = db.from("mail_log").select("id, kind, to_email, subject, ok, dry_run, created_at, area_id").order("created_at", { ascending: false }).limit(40);
  if (scope.selected || !all) logQ = logQ.in("area_id", scope.ids);
  let campQ = db.from("newsletter_campaigns").select("id, area_id, subject, recipients, created_by_name, sent_at, status").order("created_at", { ascending: false }).limit(20);
  if (scope.selected || !all) campQ = campQ.in("area_id", scope.ids);
  const [{ data: stats }, { data: subs }, { data: log }, { data: camps }, { data: due }, { count: reminded }, { data: events }] = await Promise.all([
    db.rpc("newsletter_stats", { p_areas: scope.ids }),
    subsQ, logQ, campQ,
    db.rpc("due_reminders", { p_slack_hours: 12 }),
    db.from("mail_log").select("id", { count: "exact", head: true }).eq("kind", "reminder").gte("created_at", since30).in("area_id", scope.ids),
    db.from("events").select("id, title, starts_at, area_id").in("area_id", scope.ids).eq("status", "published").gte("starts_at", new Date().toISOString()).order("starts_at").limit(30),
  ]);
  // Vorlagen (gespeicherte im Bereich + allgemeine) und Vorbelegung des Formulars
  let tplQ = db.from("newsletter_templates").select("id, area_id, name, subject, body, created_by_name, created_at").order("created_at", { ascending: false }).limit(50);
  tplQ = all ? (scope.selected ? tplQ.or(`area_id.is.null,area_id.eq.${scope.selected.id}`) : tplQ) : tplQ.in("area_id", scope.ids);
  const { data: tplData } = await tplQ;
  const tpls = (tplData ?? []) as { id: string; area_id: string | null; name: string; subject: string; body: string; created_by_name: string | null; created_at: string }[];
  let pre: { subject: string; body: string; area?: string | null; events: string[] } | null = null;
  if (sp.vorlage) {
    const b = BUILTIN_TEMPLATES.find((t) => t.key === sp.vorlage);
    const t = b ?? tpls.find((x) => x.id === sp.vorlage);
    if (t) pre = { subject: t.subject, body: t.body, area: "area_id" in t ? t.area_id : undefined, events: [] };
  }
  if (sp.event && /^[0-9a-f-]{36}$/i.test(sp.event)) {
    const { data: ev } = await db.from("events").select("id, title, subtitle, starts_at, doors_at, venue, area_id, areas(name)").eq("id", sp.event).maybeSingle();
    if (ev && scope.ids.includes(ev.area_id)) {
      const t = eventTemplate({ ...ev, area_name: (ev as unknown as { areas: { name: string } }).areas.name });
      pre = { ...t, area: ev.area_id, events: [ev.id] };
    }
  }
  // Freigetränk: Zahlen je Haus und letzte Einlösungen
  const { data: drinkRows } = await db.from("drink_vouchers").select("area_id, redeemed_at, redeemed_by, valid_until, newsletter_subscribers(email, first_name)").in("area_id", scope.ids).order("created_at", { ascending: false }).limit(1000);
  const drinks = (drinkRows ?? []) as unknown as { area_id: string; redeemed_at: string | null; redeemed_by: string | null; valid_until: string; newsletter_subscribers: { email: string; first_name: string | null } }[];
  const drinkAreas = staff.areas.filter((a) => scope.ids.includes(a.id)) as (typeof staff.areas[number] & { nl_drink?: boolean; drink_pin?: string | null })[];
  const now = Date.now();
  const redeemed = drinks.filter((d) => d.redeemed_at).sort((a, b) => b.redeemed_at!.localeCompare(a.redeemed_at!)).slice(0, 15);
  const popupUrl = (slug: string) => `${siteUrl()}/api/newsletter/popup?haus=${slug}`;
  const st = Object.fromEntries(((stats ?? []) as { status: string; n: number }[]).map((r) => [r.status, Number(r.n)]));
  const an = (id: string | null) => (id ? staff.areas.find((a) => a.id === id)?.name ?? "–" : "Alle Häuser");
  const areaList = (ids: string[]) => (ids.length ? ids.map((i) => an(i)).join(", ") : "alle Häuser");
  const dueN = ((due ?? []) as unknown[]).length;
  const provider = mailProvider();

  return (
    <>
      <div><h1>Newsletter & Mails</h1><div className="ad-scope">{scope.label}</div></div>
      <AreaFilter staff={staff} path="/admin/newsletter" current={sp.bereich} />
      {!provider && <p className="chip warn" style={{ alignSelf: "flex-start", whiteSpace: "normal" }}>Noch kein Mail-Anbieter verbunden: Mails werden nicht verschickt, sondern nur unten im Protokoll gespeichert (mit Vorschau).</p>}
      {sp.ok === "gesendet" && <p className="chip ok" style={{ alignSelf: "flex-start" }}>Newsletter an {sp.n} Empfänger verschickt.</p>}
      {sp.ok === "gestaffelt" && <p className="chip ok" style={{ alignSelf: "flex-start", whiteSpace: "normal" }}>Newsletter ist eingeplant. Der Versand startet in den nächsten 10 Minuten und läuft gestaffelt, Tickets haben Vorrang.</p>}
      {sp.fehler === "versand" && <p className="chip bad" style={{ alignSelf: "flex-start", whiteSpace: "normal" }}>Die Testmail konnte nicht verschickt werden. Bitte Postfach und Passwort prüfen.</p>}
      {sp.ok === "test" && <p className="chip ok" style={{ alignSelf: "flex-start" }}>Testmail an {staff.email} verschickt.</p>}
      {sp.ok === "vorlage" && <p className="chip ok" style={{ alignSelf: "flex-start" }}>Vorlage gespeichert.</p>}
      {sp.ok === "freigetraenk" && <p className="chip ok" style={{ alignSelf: "flex-start" }}>Freigetränk-Einstellungen gespeichert.</p>}
      {sp.fehler === "pin" && <p className="chip bad" style={{ alignSelf: "flex-start" }}>Die PIN muss 4 bis 6 Ziffern haben.</p>}
      {sp.ok === "erinnert" && <p className="chip ok" style={{ alignSelf: "flex-start" }}>{sp.n} Erinnerung(en) verschickt.</p>}

      <div className="kpis">
        <Link className="kpi" href={`${back}${back.includes("?") ? "&" : "?"}status=confirmed#empfaenger`}><span className="label">Bestätigt</span><b>{int(st.confirmed ?? 0)}</b><small>bekommen den Newsletter</small></Link>
        <Link className="kpi" href={`${back}${back.includes("?") ? "&" : "?"}status=pending#empfaenger`}><span className="label">Unbestätigt</span><b>{int(st.pending ?? 0)}</b><small>Bestätigungsmail offen</small></Link>
        <Link className="kpi" href={`${back}${back.includes("?") ? "&" : "?"}status=unsubscribed#empfaenger`}><span className="label">Abgemeldet</span><b>{int(st.unsubscribed ?? 0)}</b></Link>
        <div className="kpi"><span className="label">Erinnerungen (30 Tage)</span><b>{int(reminded ?? 0)}</b><small>{dueN ? `${dueN} jetzt fällig` : "keine fällig"}</small></div>
      </div>

      <section className="card pad stack" id="neu">
        <h3>Newsletter schreiben</h3>
        {sp.fehler === "leer" && <p className="chip bad">Bitte Betreff und Text ausfüllen.</p>}
        {sp.fehler === "bestaetigen" && <p className="chip bad">Bitte vor dem Senden das Häkchen „Vorschau geprüft“ setzen.</p>}
        <div className="stack" style={{ gap: 6 }} id="vorlagen">
          <span className="label">Vorlage verwenden</span>
          <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
            {BUILTIN_TEMPLATES.map((t) => <Link key={t.key} href={`${back}${back.includes("?") ? "&" : "?"}vorlage=${t.key}#neu`} className={`chip ${sp.vorlage === t.key ? "ok" : ""}`}>{t.name}</Link>)}
            {tpls.map((t) => <Link key={t.id} href={`${back}${back.includes("?") ? "&" : "?"}vorlage=${t.id}#neu`} className={`chip ${sp.vorlage === t.id ? "ok" : ""}`}>{t.name}{t.area_id && !scope.selected ? ` · ${an(t.area_id)}` : ""}</Link>)}
          </div>
          <span className="dim" style={{ fontSize: ".8rem" }}>Zu einer Veranstaltung: in der Veranstaltung auf „Newsletter dazu“ klicken, dann ist alles vorausgefüllt.</span>
        </div>
        <form className="stack nl-compose" key={`${sp.vorlage ?? ""}-${sp.event ?? ""}`}>
          <input type="hidden" name="back" value={back} />
          <label className="field"><span>An (Segment)</span>
            <select name="area_id" defaultValue={pre?.area ?? scope.selected?.id ?? (all ? "alle" : staff.areas[0]?.id)}>
              {segs.map((sg, i) => <option key={sg.id ?? "alle"} value={sg.id ?? "alle"}>{sg.name}: {int(segCounts[i])} Empfänger</option>)}
            </select>
          </label>
          <label className="field"><span>Betreff</span><input name="subject" required maxLength={150} placeholder="Die nächsten Partys im Hudson" defaultValue={pre?.subject} /></label>
          <label className="field"><span>Text (Absätze mit Leerzeile trennen, {"{vorname}"} wird ersetzt)</span>
            <textarea name="body" rows={7} required placeholder={"Hallo {vorname},\n\ndas Wochenende wird groß ..."} defaultValue={pre?.body} /></label>
          {(events ?? []).length > 0 && (
            <fieldset className="nl-events">
              <legend className="label">Veranstaltungen vorstellen (max. 6, mit Bild und Ticket-Link)</legend>
              {(events ?? []).map((e) => (
                <label key={e.id} className="check"><input type="checkbox" name="event" value={e.id} defaultChecked={pre?.events.includes(e.id)} /><span>{e.title} <span className="dim">· {dateLong(e.starts_at)}{!scope.selected ? ` · ${an(e.area_id)}` : ""}</span></span></label>
              ))}
            </fieldset>
          )}
          <label className="check"><input type="checkbox" name="confirm" /> Vorschau geprüft, jetzt an alle Empfänger des Segments senden</label>
          <div className="row">
            <button className="btn" formAction="/admin/newsletter/vorschau" formMethod="get" formTarget="_blank" formNoValidate>Vorschau</button>
            <button className="btn" formAction={testCampaign}>Testmail an mich</button>
            <button className="btn pri" formAction={sendCampaignAction}>Senden</button>
          </div>
          <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
            <label className="field" style={{ flex: "1 1 220px" }}><span>Als Vorlage speichern unter</span><input name="template_name" maxLength={80} placeholder="z. B. Sonntags-Frühschoppen" /></label>
            <button className="btn" formAction={saveTemplate} formNoValidate>Vorlage speichern</button>
          </div>
          <p className="dim" style={{ fontSize: ".8rem" }}>Es gehen nur Mails an bestätigte Empfänger (Double-Opt-in). Jede Mail enthält einen Abmeldelink. Ticket-Links bekommen automatisch utm_source=newsletter, so siehst du die Verkäufe unter „Tracking & Links“.</p>
        </form>
      </section>

      {tpls.length > 0 && (
        <details className="card pad stack nl-fold">
          <summary className="row between"><h3>Gespeicherte Vorlagen ({tpls.length})</h3><span className="btn sm">Anzeigen</span></summary>
          <div className="tbl-wrap"><table><thead><tr><th>Name</th><th>Betreff</th><th>Haus</th><th>Von</th><th></th></tr></thead>
            <tbody>{tpls.map((t) => (
              <tr key={t.id}><td className="tt"><Link href={`${back}${back.includes("?") ? "&" : "?"}vorlage=${t.id}#neu`}>{t.name}</Link></td><td>{t.subject}</td><td>{an(t.area_id)}</td><td>{t.created_by_name ?? "–"}</td>
                <td className="r"><form action={deleteTemplate}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="back" value={back} /><button className="btn sm">Löschen</button></form></td></tr>
            ))}</tbody></table></div>
        </details>
      )}

      <section className="card pad stack" id="freigetraenk">
        <h3>Freigetränk für neue Abonnenten</h3>
        <p className="muted" style={{ fontSize: ".9rem" }}>Wer den Newsletter bestätigt, bekommt je gewähltem Haus ein Freigetränk (Softgetränk, Bier oder Sekt; keine Cocktails und Mischgetränke), 3 Monate gültig. Der Gast zeigt den Link an der Bar, das Personal löst mit der PIN des Hauses ein oder ist in der Verwaltung angemeldet. Danach zeigt die Seite grün „Berechtigt“ oder rot „Bereits eingelöst“.</p>
        <div className="tbl-wrap keep"><table><thead><tr><th>Haus</th><th className="r">Ausgegeben</th><th className="r">Eingelöst</th><th className="r">Offen</th><th>Aktiv</th><th>PIN fürs Personal</th><th></th></tr></thead>
          <tbody>{drinkAreas.map((a) => {
            const mine = drinks.filter((d) => d.area_id === a.id);
            const used = mine.filter((d) => d.redeemed_at).length;
            const open = mine.filter((d) => !d.redeemed_at && new Date(d.valid_until).getTime() > now).length;
            const fid = `drink-${a.id}`;
            return (
              <tr key={a.id}><td className="tt">{a.name}</td><td className="r num">{int(mine.length)}</td><td className="r num">{int(used)}</td><td className="r num">{int(open)}</td>
                <td><input type="checkbox" name="nl_drink" form={fid} defaultChecked={a.nl_drink !== false} aria-label="Freigetränk aktiv" /></td>
                <td><input name="drink_pin" form={fid} inputMode="numeric" pattern="[0-9]{4,6}" maxLength={6} defaultValue={a.drink_pin ?? ""} placeholder="leer = nur Login" style={{ width: 130 }} /></td>
                <td className="r"><form id={fid} action={saveDrinkSettings}><input type="hidden" name="area_id" value={a.id} /><input type="hidden" name="back" value={back} /><button className="btn sm">Speichern</button></form></td></tr>
            );
          })}</tbody></table></div>
        {redeemed.length > 0 && (
          <div className="tbl-wrap"><table><thead><tr><th>Eingelöst</th><th>Haus</th><th>Gast</th><th>Von</th></tr></thead>
            <tbody>{redeemed.map((d, i) => <tr key={i}><td>{dateTime(d.redeemed_at!)}</td><td>{an(d.area_id)}</td><td className="tt">{d.newsletter_subscribers.first_name ?? d.newsletter_subscribers.email}</td><td>{d.redeemed_by === "PIN" ? "mit PIN" : d.redeemed_by ?? "–"}</td></tr>)}</tbody></table></div>
        )}
      </section>

      <section className="card pad stack" id="popup">
        <h3>Newsletter-Popup für die Websites (Wix)</h3>
        <p className="muted" style={{ fontSize: ".9rem" }}>Den Code je Haus in Wix einfügen: <b>Einstellungen → Benutzerdefinierter Code → Code hinzufügen</b>, „Body – Ende“, auf allen Seiten, einmal laden. Das Popup erscheint nach 8 Sekunden oder wenn jemand die Seite verlassen will, im Design des Hauses und mit Freigetränk-Hinweis. Nach dem Schließen 30 Tage Ruhe, nach der Anmeldung nie wieder. (Benutzerdefinierter Code braucht bei Wix ein Premium-Paket mit eigener Domain.)</p>
        <div className="stack" style={{ gap: 12 }}>
          {[...(all && !scope.selected ? [{ slug: "alle", name: "Alle Häuser (Bremer Tor Tickets)" }] : []), ...drinkAreas.map((a) => ({ slug: a.slug, name: a.name }))].map((a) => (
            <div key={a.slug} className="stack" style={{ gap: 4 }}>
              <div className="row between"><b>{a.name}</b><a className="btn sm" href={`/newsletter/popup-test?haus=${a.slug}`} target="_blank" rel="noopener">Testen</a></div>
              <CopyField value={`<script src="${popupUrl(a.slug)}" async></script>`} />
            </div>
          ))}
        </div>
      </section>

      <section className="card pad stack" id="erinnerungen">
        <div className="row between"><h3>Erinnerungsmails vor dem Event</h3>
          <form action={runReminders}><input type="hidden" name="back" value={back} /><button className="btn sm" disabled={!dueN}>{dueN ? `${dueN} fällige jetzt senden` : "Nichts fällig"}</button></form></div>
        <p className="muted" style={{ fontSize: ".9rem" }}>Jeder Käufer bekommt vor der Veranstaltung automatisch eine Erinnerung mit Ticket-Link, Einlasszeit, Anfahrt und Kalender-Links. Standard: 24 Stunden vorher, einstellbar je Veranstaltung (0 = aus). Der Versand läuft täglich um 9 Uhr. Wer erst kurz vorher kauft, bekommt keine zusätzliche Erinnerung.</p>
      </section>

      {(camps ?? []).length > 0 && (
        <section className="card pad stack">
          <h3>Verschickte Newsletter</h3>
          <div className="tbl-wrap"><table><thead><tr><th>Betreff</th><th>Segment</th><th className="r">Empfänger</th><th>Gesendet</th><th>Von</th></tr></thead>
            <tbody>{(camps ?? []).map((c) => (
              <tr key={c.id}><td className="tt">{c.subject}</td><td>{an(c.area_id)}</td><td className="r num">{int(c.recipients)}</td><td>{c.sent_at ? dateTime(c.sent_at) : c.status === "sending" ? <span className="chip warn">läuft</span> : <span className="chip bad">angehalten</span>}</td><td>{c.created_by_name ?? "–"}</td></tr>
            ))}</tbody></table></div>
        </section>
      )}

      <details className="card pad stack nl-fold" id="empfaenger" open={!!sp.status}>
        <summary className="row between"><h3>Empfänger{sp.status && STATUS[sp.status] ? `: ${STATUS[sp.status][0]}` : ""}</h3><span className="btn sm">{sp.status ? "Filter" : "Anzeigen"}</span></summary>
        {sp.status && <Link href={back + "#empfaenger"} className="btn sm" style={{ alignSelf: "flex-start" }}>Alle zeigen</Link>}
        <div className="tbl-wrap"><table><thead><tr><th>E-Mail</th><th>Name</th><th>Häuser</th><th>Status</th><th>Quelle</th><th>Seit</th></tr></thead>
          <tbody>{((subs ?? []) as { id: string; email: string; first_name: string | null; area_ids: string[]; status: string; source: string | null; created_at: string; confirmed_at: string | null }[]).map((r) => (
            <tr key={r.id}><td className="tt">{r.email}</td><td>{r.first_name ?? "–"}</td><td>{areaList(r.area_ids)}</td>
              <td><span className={`chip ${STATUS[r.status]?.[1] ?? ""}`}>{STATUS[r.status]?.[0] ?? r.status}</span></td><td>{r.source ?? "–"}</td><td>{dateLong(r.confirmed_at ?? r.created_at)}</td></tr>
          ))}</tbody></table></div>
        <p className="dim" style={{ fontSize: ".8rem" }}>Die letzten 100. Anmeldung über den Shop (Seite „Newsletter“, Startseite, Hausseiten) und beim Kauf per Häkchen, jeweils mit Bestätigungsmail.</p>
      </details>

      <details className="card pad stack nl-fold" open={!!sp.ok}>
        <summary className="row between"><h3>Versandprotokoll</h3><span className="btn sm">Anzeigen</span></summary>
        <div className="tbl-wrap"><table><thead><tr><th>Zeit</th><th>Art</th><th>An</th><th>Betreff</th><th>Status</th></tr></thead>
          <tbody>{((log ?? []) as { id: string; kind: string; to_email: string; subject: string; ok: boolean; dry_run: boolean; created_at: string }[]).map((m) => (
            <tr key={m.id}><td>{dateTime(m.created_at)}</td><td>{KIND[m.kind] ?? m.kind}</td><td className="tt">{m.to_email}</td>
              <td>{m.dry_run ? <a href={`/admin/newsletter/mail/${m.id}`} target="_blank" rel="noopener">{m.subject}</a> : m.subject}</td>
              <td>{!m.ok ? <span className="chip bad">Fehler</span> : m.dry_run ? <span className="chip warn">nur Vorschau</span> : <span className="chip ok">verschickt</span>}</td></tr>
          ))}</tbody></table></div>
      </details>
    </>
  );
}
