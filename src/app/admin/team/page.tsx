import { requirePerm } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { legalEntities } from "@/lib/invoices";
import type { Area } from "@/lib/types";
import { PERMS, ROLES, roleLabel, type Perm } from "@/lib/roles";
import { inviteStaff, removeStaff, saveArea, setStaffPassword, updateStaff } from "../actions";

type StaffRow = { user_id: string; name: string | null; role: string | null; roles: string[] | null; area_ids: string[] };

function RolePicker({ selected }: { selected: string[] }) {
  return (
    <div className="role-pick">
      {Object.entries(ROLES).map(([k, r]) => (
        <label key={k} className="role-opt">
          <input type="checkbox" name="roles" value={k} defaultChecked={selected.includes(k)} />
          <span><b>{r.label}</b><small>{r.desc}</small></span>
        </label>
      ))}
    </div>
  );
}

function AreaPicker({ areas, selected }: { areas: Area[]; selected: string[] }) {
  return (
    <div className="row" style={{ gap: 14 }}>
      <span className="label">Bereiche (keiner = alle)</span>
      {areas.filter((a) => a.active).map((a) => (
        <label key={a.id} className="check"><input type="checkbox" name="area_ids" value={a.id} defaultChecked={selected.includes(a.id)} /> {a.name}</label>
      ))}
    </div>
  );
}

export default async function Team() {
  const me = await requirePerm("team");
  const db = adminDb();
  const [{ data: staff }, { data: areas }, { data: users }] = await Promise.all([
    db.from("staff").select("*").order("created_at"),
    db.from("areas").select("*").order("sort"),
    db.auth.admin.listUsers({ perPage: 1000 }),
  ]);
  const allAreas = (areas ?? []) as Area[];
  const firms = (await legalEntities()).map((e) => e.name);
  const mail = (id: string) => users?.users.find((u) => u.id === id)?.email ?? id;
  const aName = (id: string) => allAreas.find((a) => a.id === id)?.name ?? "?";
  const rolesOf = (s: StaffRow) => (s.roles?.length ? s.roles : s.role ? [s.role] : []);
  return (
    <>
      <div><h1>Team & Häuser</h1><div className="ad-scope">Zugänge, Rollen und Angaben der Häuser</div></div>
      <section className="card pad stack">
        <h3>Mitarbeitende</h3>
        <p className="dim" style={{ fontSize: ".85rem" }}>Eine Person kann mehrere Rollen haben (z. B. Abendkasse und Einlass). Bereiche begrenzen, für welche Häuser die Rollen gelten.</p>
        <div className="stack" style={{ gap: 8 }}>
          {((staff ?? []) as StaffRow[]).map((s) => {
            const roles = rolesOf(s);
            return (
              <details key={s.user_id} className="staff-row">
                <summary>
                  <span className="grow"><b>{s.name ?? mail(s.user_id)}</b><span className="dim"> · {mail(s.user_id)}</span></span>
                  <span className="row" style={{ gap: 6 }}>
                    {roles.map((r) => <span key={r} className="chip">{roleLabel(r)}</span>)}
                    <span className="dim" style={{ fontSize: ".8rem" }}>{roles.includes("admin") || !s.area_ids.length ? "alle Bereiche" : s.area_ids.map(aName).join(", ")}</span>
                  </span>
                </summary>
                <form action={updateStaff} className="stack" style={{ paddingTop: 12 }}>
                  <input type="hidden" name="user_id" value={s.user_id} />
                  <label className="field"><span>Name</span><input name="name" defaultValue={s.name ?? ""} /></label>
                  <RolePicker selected={roles} />
                  <AreaPicker areas={allAreas} selected={s.area_ids} />
                  <div className="row"><button className="btn sm pri">Speichern</button></div>
                </form>
                <form action={setStaffPassword} className="row" style={{ gap: 8, marginTop: 8, alignItems: "flex-end" }}>
                  <input type="hidden" name="user_id" value={s.user_id} />
                  <label className="field grow"><span>Passwort setzen (mind. 8 Zeichen)</span><input type="password" name="password" minLength={8} required autoComplete="new-password" /></label>
                  <button className="btn sm">Passwort setzen</button>
                </form>
                {s.user_id !== me.userId && <form action={removeStaff} style={{ marginTop: 8 }}><input type="hidden" name="user_id" value={s.user_id} /><button className="btn sm danger">Zugang entfernen</button></form>}
              </details>
            );
          })}
        </div>
        <form action={inviteStaff} className="stack" style={{ borderTop: "1px solid var(--line)", paddingTop: 14 }}>
          <h3>Neuer Zugang</h3>
          <div className="grid2">
            <label className="field"><span>Name</span><input name="name" /></label>
            <label className="field"><span>E-Mail *</span><input name="email" type="email" required /></label>
          </div>
          <RolePicker selected={["box_office"]} />
          <AreaPicker areas={allAreas} selected={[]} />
          <button className="btn pri" style={{ alignSelf: "flex-start" }}>Zugang anlegen</button>
          <p className="dim" style={{ fontSize: ".8rem" }}>Die Person meldet sich unter /admin/login mit E-Mail und Passwort an (Passwort setzt ein Admin, ändern unter „Passwort ändern“) oder fordert einen Login-Link an. Danach landet sie direkt auf ihrer Startseite (z. B. Abendkasse oder Scanner).</p>
        </form>
      </section>

      <details className="card pad stack ad-fold">
        <summary><h3>Was darf welche Rolle?</h3><span className="dim">Übersicht aufklappen</span></summary>
        <div className="role-cards">
          {Object.entries(ROLES).map(([k, r]) => (
            <div key={k} className="role-card">
              <b>{r.label}</b><div className="dim" style={{ fontSize: ".8rem" }}>{r.desc} · startet auf {r.home}</div>
              <ul>{(Object.keys(PERMS) as Perm[]).filter((p) => r.perms.includes(p)).map((p) => <li key={p}>{PERMS[p]}</li>)}</ul>
            </div>
          ))}
        </div>
      </details>

      {((areas ?? []) as Area[]).map((a) => (
        <form action={saveArea} className="card pad stack" key={a.id}>
          <input type="hidden" name="id" value={a.id} />
          <div className="row between"><h3><i className="dot" style={{ background: a.accent, marginRight: 8 }} />{a.name}</h3><span className="dim mono">Ticket-Präfix {a.ticket_prefix}</span></div>
          <div className="grid3">
            <label className="field"><span>Name</span><input name="name" defaultValue={a.name} /></label>
            <label className="field"><span>Firma (Verkäufer)</span><select name="legal_entity" defaultValue={a.legal_entity ?? ""}><option value="">noch offen</option>{firms.map((n) => <option key={n}>{n}</option>)}</select></label>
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
