import "server-only";
import { adminDb } from "./supabase/admin";
import { fromLocalInput, slugify, toLocalInput } from "./format";
import { seriesDates, type SeriesMode } from "./series";

/** Reihen ohne Enddatum: so viele kommende Termine werden immer vorgehalten (Rest legt der tägliche Cron nach). */
export const OPEN_AHEAD = 4;

type Db = ReturnType<typeof adminDb>;
type Ev = Record<string, unknown> & { id: string; title: string; starts_at: string; doors_at: string | null; ends_at: string | null; sales_end_at: string | null; area_id: string };

/**
 * Legt eine Kopie von `e` am Datum `d` (yyyy-mm-dd, gleiche Ortszeit) an: mit Ticketkategorien, Early Bird (Datum verschoben)
 * und Lounge-Zuordnung. Gibt die neue Event-ID zurück (oder null, wenn das Anlegen scheitert).
 */
export async function copyEventTo(db: Db, e: Ev, d: string, seriesId: string, status: string): Promise<string | null> {
  const [{ data: cats }, { data: offers }] = await Promise.all([
    db.from("ticket_categories").select("*").eq("event_id", e.id),
    db.from("event_table_offers").select("*").eq("event_id", e.id),
  ]);
  const localTime = toLocalInput(e.starts_at).slice(11, 16);
  const baseMs = new Date(e.starts_at).getTime();
  const start = fromLocalInput(`${d}T${localTime}`)!;
  const startMs = new Date(start).getTime();
  const shift = startMs - baseMs;
  const at = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() + shift).toISOString() : null);
  /* eslint-disable @typescript-eslint/no-unused-vars */
  const {
    id: _i, created_at: _c, updated_at: _u, ticket_seq: _s, gallery_published: _g, gallery_published_at: _ga, gallery_cover_id: _gc, slug: _sl,
    mevnt_event_id: _m1, mevnt_synced_at: _m2, mevnt_error: _m3, ...rest
  } = e;
  /* eslint-enable @typescript-eslint/no-unused-vars */
  let slug = `${slugify(e.title)}-${d}`;
  const { data: clash } = await db.from("events").select("id").eq("slug", slug).maybeSingle();
  if (clash) slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
  const { data: n, error } = await db.from("events").insert({
    ...rest, slug, series_id: seriesId, status, starts_at: start,
    doors_at: at(e.doors_at), ends_at: at(e.ends_at), sales_end_at: at(e.sales_end_at),
  }).select("id").single();
  if (error || !n) { if (error) console.error("[serie]", error.message); return null; }
  const map = new Map<string, string>();
  for (const c of ((cats ?? []) as { id: string; early_bird_for: string | null }[]).filter((x) => !x.early_bird_for)) {
    const { id: oldId, ...cr } = c;
    const { data: nc } = await db.from("ticket_categories").insert({ ...cr, event_id: n.id }).select("id").single();
    if (nc) map.set(oldId, nc.id);
  }
  for (const c of ((cats ?? []) as { id: string; early_bird_for: string | null; sale_ends_at?: string | null; sale_starts_at?: string | null }[]).filter((x) => x.early_bird_for && map.has(x.early_bird_for))) {
    const { id: _x, ...cr } = c; // eslint-disable-line @typescript-eslint/no-unused-vars
    await db.from("ticket_categories").insert({ ...cr, event_id: n.id, early_bird_for: map.get(c.early_bird_for!)!, sale_ends_at: at(c.sale_ends_at ?? null), sale_starts_at: at(c.sale_starts_at ?? null) });
  }
  if (offers?.length) await db.from("event_table_offers").insert((offers as Record<string, unknown>[]).map((o) => ({ ...o, event_id: n.id })));
  return n.id;
}

/**
 * Reihen ohne Enddatum fortführen: Hat eine Reihe weniger als OPEN_AHEAD kommende Termine, wird der jeweils letzte Termin
 * (mit allen Änderungen, z. B. neuem Künstler-Text) im Rhythmus der Reihe weiter kopiert. Gibt die neuen Event-IDs zurück.
 */
export async function extendOpenSeries(onlySeriesId?: string, status?: string): Promise<string[]> {
  const db = adminDb();
  // Wenige Reihen: alle laden und im Code filtern (läuft so auch mit der Testdatenbank)
  let q = db.from("event_series").select("id, rule");
  if (onlySeriesId) q = q.eq("id", onlySeriesId);
  const { data: rows } = await q;
  const list = ((rows ?? []) as { id: string; rule: { open?: boolean } | null }[]).filter((r) => r.rule?.open === true);
  const created: string[] = [];
  const now = new Date().toISOString();
  for (const s of list as { id: string; rule: { mode?: SeriesMode; ahead?: number } }[]) {
    const mode = s.rule.mode;
    if (!mode || mode === "dates") continue;
    const ahead = Math.min(Math.max(Number(s.rule.ahead) || OPEN_AHEAD, 1), 12);
    const { data: evs } = await db.from("events").select("*").eq("series_id", s.id).neq("status", "cancelled").order("starts_at");
    const all = (evs ?? []) as Ev[];
    if (!all.length) continue;
    const upcoming = all.filter((x) => x.starts_at > now).length;
    if (upcoming >= ahead) continue;
    const last = all[all.length - 1];
    const taken = new Set(all.map((x) => toLocalInput(x.starts_at).slice(0, 10)));
    const until = new Date(Date.now() + 800 * 864e5).toISOString().slice(0, 10);
    // Ab dem letzten Termin weiterrechnen; liegt der in der Vergangenheit, Termine vor heute überspringen
    const today = toLocalInput(now).slice(0, 10);
    const dates = seriesDates(last.starts_at, mode, until).filter((d) => d >= today && !taken.has(d)).slice(0, ahead - upcoming);
    for (const d of dates) {
      const id = await copyEventTo(db, last, d, s.id, status ?? String(last.status ?? "draft"));
      if (id) created.push(id);
    }
  }
  return created;
}
