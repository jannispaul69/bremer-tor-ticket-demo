import { requirePerm, scopeFor } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { AreaFilter } from "@/components/admin/AreaFilter";
import { dateLong } from "@/lib/format";
import { updateLead } from "../actions";

const ST: Record<string, string> = { new: "neu", in_progress: "in Bearbeitung", offer_sent: "Angebot verschickt", won: "gebucht", lost: "abgesagt" };

export default async function Leads({ searchParams }: { searchParams: Promise<{ bereich?: string; status?: string }> }) {
  const staff = await requirePerm("leads");
  const sp = await searchParams;
  const scope = scopeFor(staff, sp.bereich);
  let q = adminDb().from("leads").select("*").order("created_at", { ascending: false }).limit(200);
  // Ohne Bereichsauswahl auch noch nicht zugeordnete Anfragen zeigen
  q = scope.selected ? q.eq("area_id", scope.selected.id) : q.or(`area_id.is.null,area_id.in.(${scope.ids.join(",")})`);
  if (sp.status) q = q.eq("status", sp.status);
  const { data } = await q;
  const leads = data ?? [];
  return (
    <>
      <div><h1>Anfragen Feiern & Gruppen</h1><div className="ad-scope">{scope.label}</div></div>
      <AreaFilter staff={staff} path="/admin/anfragen" current={sp.bereich} extra={{ status: sp.status }} />
      <div className="filters">
        <a href={`/admin/anfragen${sp.bereich ? `?bereich=${sp.bereich}` : ""}`} className={!sp.status ? "on" : ""}>Alle</a>
        {Object.entries(ST).map(([k, v]) => <a key={k} href={`/admin/anfragen?status=${k}${sp.bereich ? `&bereich=${sp.bereich}` : ""}`} className={sp.status === k ? "on" : ""}>{v}</a>)}
      </div>
      {leads.length === 0 && <p className="muted">Keine Anfragen.</p>}
      <div className="stack">
        {leads.map((l) => (
          <div className="card pad stack" key={l.id}>
            <div className="row between">
              <div><b>{l.occasion} · {l.guests ?? "?"} Personen</b> <span className="muted">· Wunschtermin {l.preferred_date ? dateLong(l.preferred_date) : "offen"}</span></div>
              <span className="dim" style={{ fontSize: ".8rem" }}>eingegangen {dateLong(l.created_at)}{l.utm_source ? ` · über ${l.utm_source}` : ""}</span>
            </div>
            <div className="muted">{l.name}{l.company ? `, ${l.company}` : ""} · <a href={`mailto:${l.email}`}>{l.email}</a>{l.phone ? ` · ${l.phone}` : ""}</div>
            {l.extras?.length > 0 && <div className="row" style={{ gap: 6 }}>{l.extras.map((x: string) => <span className="chip" key={x}>{x}</span>)}</div>}
            {l.message && <p style={{ whiteSpace: "pre-wrap" }}>{l.message}</p>}
            <form action={updateLead} className="row" style={{ alignItems: "flex-end" }}>
              <input type="hidden" name="id" value={l.id} />
              <label className="field"><span>Bereich</span><select name="area_id" defaultValue={l.area_id ?? ""}><option value="">nicht zugeordnet</option>{staff.areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
              <label className="field"><span>Status</span><select name="status" defaultValue={l.status}>{Object.entries(ST).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
              <label className="field" style={{ flex: 1, minWidth: 220 }}><span>Notiz</span><input name="note" defaultValue={l.note ?? ""} /></label>
              <button className="btn sm">Speichern</button>
            </form>
          </div>
        ))}
      </div>
    </>
  );
}
