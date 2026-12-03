import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { adminDb } from "@/lib/supabase/admin";
import { can } from "@/lib/staff";
import { requireVipServe, vipOpenNow, MODE_LABEL, type VipMode, type VipTable, type VipZone } from "@/lib/vip";
import { dateLong, time } from "@/lib/format";
import { VipBoard } from "@/components/vip/VipBoard";
import { PushSetup } from "@/components/vip/PushSetup";
import { vapidKeys } from "@/lib/push";
import "@/app/vip.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "VIP-App", robots: { index: false, follow: false },
  manifest: "/vip.webmanifest",
  appleWebApp: { capable: true, title: "VIP-App", statusBarStyle: "black-translucent" },
  icons: { apple: "/vip-apple-touch.png" },
};
export const viewport: Viewport = { themeColor: "#0e0f11" };

type Ev = { id: string; title: string; starts_at: string; doors_at: string | null; ends_at: string | null; status: "published"; area_id: string; vip_mode: VipMode };

// VIP-App für Betreuung und Tresen: Aufträge von den Tischen live, annehmen, erledigen.
export default async function VipApp({ searchParams }: { searchParams: Promise<{ event?: string; wahl?: string }> }) {
  const staff = await requireVipServe();
  const sp = await searchParams;
  const db = adminDb();
  const { data } = await db.from("events").select("id, title, starts_at, doors_at, ends_at, status, area_id, vip_mode")
    .in("area_id", staff.areas.map((a) => a.id)).eq("status", "published").neq("vip_mode", "off")
    .gte("starts_at", new Date(Date.now() - 36 * 3600e3).toISOString()).lte("starts_at", new Date(Date.now() + 30 * 864e5).toISOString())
    .order("starts_at");
  const events = (data ?? []) as Ev[];
  const live = events.filter((e) => vipOpenNow(e));
  const ev = events.find((e) => e.id === sp.event) ?? (live.length === 1 && !sp.wahl ? live[0] : null);
  const area = (id: string) => staff.areas.find((a) => a.id === id);

  if (!ev) {
    return (
      <div className="vb-pick stack">
        <div><div className="label">VIP-App</div><h1>Veranstaltung wählen</h1></div>
        <PushSetup vapidKey={vapidKeys()?.publicKey ?? null} kinds={staff.roles.includes("bar") && !staff.roles.some((r) => r !== "bar") ? ["order"] : ["order", "call", "bill"]} />
        {events.length === 0 && (
          <div className="card pad stack">
            <p className="muted">Bei keiner Veranstaltung in deinen Bereichen ist der VIP-Service eingeschaltet.</p>
            {can(staff, "vip.manage") && <Link className="btn" href="/admin/vip" style={{ alignSelf: "flex-start" }}>VIP-Service einrichten</Link>}
          </div>
        )}
        {events.map((e) => {
          const on = vipOpenNow(e);
          return (
            <Link key={e.id} href={`/vip?event=${e.id}`} className="card pad vb-evlink" style={{ ["--accent" as string]: area(e.area_id)?.accent }}>
              <div className="row between" style={{ gap: 8 }}>
                <b>{e.title}</b>
                {on ? <span className="chip ok">läuft</span> : <span className="chip">{MODE_LABEL[e.vip_mode]}</span>}
              </div>
              <div className="muted" style={{ fontSize: ".88rem" }}><i className="dot" style={{ background: area(e.area_id)?.accent, marginRight: 6 }} />{area(e.area_id)?.name} · {dateLong(e.starts_at)}, {time(e.starts_at)} Uhr</div>
            </Link>
          );
        })}
      </div>
    );
  }

  const [{ data: zones }, { data: tables }] = await Promise.all([
    db.from("vip_zones").select("*").eq("area_id", ev.area_id).order("sort").order("name"),
    db.from("vip_tables").select("id, zone_id, label, sort").eq("area_id", ev.area_id).order("sort"),
  ]);
  return (
    <VipBoard
      event={{ id: ev.id, title: ev.title, when: `${dateLong(ev.starts_at)}, ${time(ev.starts_at)} Uhr`, live: vipOpenNow(ev), area: area(ev.area_id)?.name ?? "", accent: area(ev.area_id)?.accent ?? "#e8e4dc" }}
      zones={((zones ?? []) as VipZone[]).map((z) => ({ id: z.id, name: z.name, note: z.note }))}
      tables={((tables ?? []) as Pick<VipTable, "id" | "zone_id" | "label">[]).map((t) => ({ id: t.id, zone_id: t.zone_id, label: t.label }))}
      me={staff.name || staff.email}
      barOnly={staff.roles.includes("bar") && !staff.roles.some((r) => r !== "bar")}
      canSwitch={events.length > 1}
      vapidKey={vapidKeys()?.publicKey ?? null}
    />
  );
}
