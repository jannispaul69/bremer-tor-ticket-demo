import { requireStaff } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import type { Area } from "@/lib/types";
import { inviteStaff, removeStaff, saveArea } from "../actions";

const ROLE: Record<string, string> = { admin: "Admin (alles)", manager: "Bereichsleitung", scanner: "Nur Einlass" };

export default async function Team() {
  const me = await requireStaff(["admin"]);
  const db = adminDb();
  const [{ data: staff }, { data: areas }, { data: users }] = await Promise.all([
    db.from("staff").select("*").order("created_at"),
    db.from("areas").select("*").order("sort"),
    db.auth.admin.listUsers({ perPage: 1000 }),
  ]);
  const mail = (id: string) => users?.users.find((u) => u.id === id)?.email ?? id;
  const aName = (id: string) => (areas ?? []).find((a) => a.id === id)?.name ?? "?";
  return (
    <>
      <div><div className="label">Team & Bereiche</div><h1>Zugänge</h1></div>
      <section className="card pad stack">
        <h3>Mitarbeitende</h3>
        <div className="tbl-wrap"><table><thead><tr><th>Name</th><th>E-Mail</th><th>Rolle</th><th>Bereiche</th><th></th></tr></thead>
          <tbody>{(staff ?? []).map((s) => (
            <tr key={s.user_id}><td className="tt">{s.name}</td><td>{mail(s.user_id)}</td><td>{ROLE[s.role]}</td>
              <td>{s.role === "admin" || !s.area_ids.length ? "alle" : s.area_ids.map(aName).join(", ")}</td>
              <td>{s.user_id !== me.userId && <form action={removeStaff}><input type="hidden" name="user_id" value={s.user_id} /><button className="btn sm danger">Entfernen</button></form>}</td></tr>
          ))}</tbody></table></div>
        <form action={inviteStaff} className="stack">
          <div className="grid3">
            <label className="field"><span>Name</span><input name="name" /></label>
            <label className="field"><span>E-Mail *</span><input name="email" type="email" required /></label>
            <label className="field"><span>Rolle</span><select name="role" defaultValue="manager">{Object.entries(ROLE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          </div>
          <div className="row" style={{ gap: 14 }}><span className="label">Bereiche (keiner = alle)</span>{(areas ?? []).filter((a) => a.active).map((a) => <label key={a.id} className="check"><input type="checkbox" name="area_ids" value={a.id} /> {a.name}</label>)}</div>
          <button className="btn pri" style={{ alignSelf: "flex-start" }}>Zugang anlegen</button>
          <p className="dim" style={{ fontSize: ".8rem" }}>Die Person meldet sich unter /admin/login mit ihrer E-Mail an und bekommt einen Login-Link.</p>
        </form>
      </section>

      {((areas ?? []) as Area[]).map((a) => (
        <form action={saveArea} className="card pad stack" key={a.id}>
          <input type="hidden" name="id" value={a.id} />
          <div className="row between"><h3><i className="dot" style={{ background: a.accent, marginRight: 8 }} />{a.name}</h3><span className="dim mono">Ticket-Präfix {a.ticket_prefix}</span></div>
          <div className="grid3">
            <label className="field"><span>Name</span><input name="name" defaultValue={a.name} /></label>
            <label className="field"><span>Firma (Verkäufer)</span><input name="legal_entity" defaultValue={a.legal_entity ?? ""} /></label>
            <label className="field"><span>Kontakt-E-Mail (Anfragen)</span><input name="contact_email" type="email" defaultValue={a.contact_email ?? ""} /></label>
            <label className="field"><span>Kurzbeschreibung</span><input name="tagline" defaultValue={a.tagline ?? ""} /></label>
            <label className="field"><span>Stadt</span><input name="city" defaultValue={a.city ?? ""} /></label>
            <label className="field"><span>Akzentfarbe</span><input name="accent" defaultValue={a.accent} /></label>
          </div>
          <label className="field"><span>Logo-URL</span><input name="logo_url" defaultValue={a.logo_url ?? ""} /></label>
          <details className="stack">
            <summary className="label" style={{ cursor: "pointer" }}>Hausseite: Texte, Kontakt, Anfahrt</summary>
            <div className="grid3" style={{ marginTop: 10 }}>
              <label className="field"><span>Telefon</span><input name="phone" defaultValue={a.phone ?? ""} /></label>
              <label className="field"><span>Adresse (für Karte und Route)</span><input name="address" defaultValue={a.address ?? ""} /></label>
              <label className="field"><span>Website</span><input name="website_url" defaultValue={a.website_url ?? ""} /></label>
              <label className="field"><span>Instagram-Link</span><input name="instagram_url" defaultValue={a.instagram_url ?? ""} /></label>
              <label className="field"><span>Facebook-Link</span><input name="facebook_url" defaultValue={a.facebook_url ?? ""} /></label>
              <label className="field"><span>Titelbild-URL</span><input name="hero_image_url" defaultValue={a.hero_image_url ?? ""} /></label>
            </div>
            <label className="field"><span>Über das Haus</span><textarea name="about" rows={3} defaultValue={a.about ?? ""} /></label>
            <div className="grid2">
              <label className="field"><span>Highlights (eine je Zeile)</span><textarea name="highlights" rows={5} defaultValue={a.highlights ?? ""} /></label>
              <label className="field"><span>Räume (je Zeile „Name: Beschreibung“)</span><textarea name="spaces" rows={5} defaultValue={a.spaces ?? ""} /></label>
              <label className="field"><span>Öffnungszeiten (je Zeile „Tage: Zeiten“)</span><textarea name="opening_hours" rows={4} defaultValue={a.opening_hours ?? ""} /></label>
              <label className="field"><span>Anfahrt und Parken</span><textarea name="arrival" rows={4} defaultValue={a.arrival ?? ""} placeholder="z. B. Parkplätze direkt am Haus, Bus 201 bis Haltestelle …" /></label>
            </div>
          </details>
          <div className="row"><label className="check"><input type="checkbox" name="active" defaultChecked={a.active} /> im Shop sichtbar</label><button className="btn sm pri">Speichern</button></div>
        </form>
      ))}
    </>
  );
}
