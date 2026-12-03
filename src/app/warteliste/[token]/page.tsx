import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { adminDb } from "@/lib/supabase/admin";
import { dateTime } from "@/lib/format";
import { WAIT_STATUS, type WaitlistEntry } from "@/lib/waitlist";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Warteliste", robots: { index: false } };

async function leave(f: FormData) {
  "use server";
  const token = String(f.get("token") ?? "");
  if (!/^[0-9a-f]{32}$/.test(token)) return;
  await adminDb().from("waitlist").update({ status: "cancelled" }).eq("token", token).in("status", ["waiting", "notified"]);
  redirect(`/warteliste/${token}?abgemeldet=1`);
}

export default async function WaitlistPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ abgemeldet?: string }> }) {
  const { token } = await params; const sp = await searchParams;
  if (!/^[0-9a-f]{32}$/.test(token)) notFound();
  const db = adminDb();
  const { data } = await db.from("waitlist").select("*, events(title, slug, starts_at)").eq("token", token).maybeSingle();
  if (!data) notFound();
  const w = data as WaitlistEntry & { events: { title: string; slug: string; starts_at: string } };
  const { count } = w.status === "waiting"
    ? await db.from("waitlist").select("id", { count: "exact", head: true }).eq("event_id", w.event_id).eq("status", "waiting").lte("created_at", w.created_at)
    : { count: null };
  return (
    <div className="card pad stack" style={{ maxWidth: 560 }}>
      <span className="label">Warteliste</span>
      <h1 style={{ fontSize: "1.6rem" }}>{w.events.title}</h1>
      <p className="muted">{dateTime(w.events.starts_at)} · {w.quantity} Ticket{w.quantity === 1 ? "" : "s"} · Status: <b>{WAIT_STATUS[w.status]}</b>{count ? ` (Platz ${count})` : ""}</p>
      {sp.abgemeldet && <div className="notice ok">Du bist abgemeldet und bekommst keine E-Mails mehr zu dieser Warteliste.</div>}
      {w.status === "notified" && <div className="notice ok">Es sind Tickets für dich frei. <Link href={`/veranstaltung/${w.events.slug}?warteliste=${w.token}`}>Jetzt kaufen</Link></div>}
      {(w.status === "waiting" || w.status === "notified") && (
        <form action={leave}><input type="hidden" name="token" value={w.token} /><button className="btn">Von der Warteliste abmelden</button></form>
      )}
      <Link href={`/veranstaltung/${w.events.slug}`} className="btn pri" style={{ alignSelf: "flex-start" }}>Zur Veranstaltung</Link>
    </div>
  );
}
