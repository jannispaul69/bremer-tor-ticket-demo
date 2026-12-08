import type { Metadata } from "next";
import Link from "next/link";
import { requirePerm } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { Scanner } from "@/components/Scanner";
import { dateLong, time } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Einlass", robots: { index: false, follow: false } };

export default async function EntryPage({ searchParams }: { searchParams: Promise<{ event?: string }> }) {
  const staff = await requirePerm("scan");
  const sp = await searchParams;
  const { data } = await adminDb().from("events").select("id, title, starts_at, area_id")
    .in("area_id", staff.areas.map((a) => a.id)).eq("status", "published")
    .gte("starts_at", new Date(Date.now() - 24 * 3600e3).toISOString()).lte("starts_at", new Date(Date.now() + 14 * 864e5).toISOString())
    .order("starts_at");
  const events = data ?? [];
  const ev = events.find((e) => e.id === sp.event) ?? (events.length === 1 ? events[0] : null);

  if (!ev) {
    return (
      <div className="scan-wrap stack">
        <h1>Welche Veranstaltung?</h1>
        <p className="muted">Tippe auf die Veranstaltung, für die du gerade Einlass machst.</p>
        {events.length === 0 && <p className="muted">Keine Veranstaltungen in den nächsten 14 Tagen.</p>}
        {events.map((e) => (
          <Link key={e.id} href={`/einlass?event=${e.id}`} className="card pad" style={{ textDecoration: "none" }}>
            <b>{e.title}</b><div className="muted">{dateLong(e.starts_at)}, {time(e.starts_at)} Uhr · {staff.areas.find((a) => a.id === e.area_id)?.name}</div>
          </Link>
        ))}
      </div>
    );
  }
  return <Scanner eventId={ev.id} title={ev.title} when={`${dateLong(ev.starts_at)}, ${time(ev.starts_at)} Uhr`} />;
}
