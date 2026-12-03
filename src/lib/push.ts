import "server-only";
import * as webpush from "web-push";
import { adminDb } from "./supabase/admin";
import { isDemo } from "./mode";
import { permsOf } from "./roles";
import type { VipKind, VipLine } from "./vip";

// Web Push für die VIP-App (Betreuung, Tresen). Schlüssel: VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY (erzeugen mit `npx web-push generate-vapid-keys`).
// Testmodus ohne Schlüssel: fester Beispiel-Schlüssel, nur für die Testversion.
const DEMO = {
  publicKey: "BHjYpzUCkLAqR-YYmPuJzXKIUWBAcWJG6p4a59_MrCeAWHUUwu_qpChCAHdYIs3DeEwsH18OA4BNKw67vZ8vBng",
  privateKey: "w45zLrm8oQpQKZbfZTxt0A6oL2vyy7H8yD3PLWUDAUw",
};

export function vapidKeys() {
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) return { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
  return isDemo() ? DEMO : null;
}

let ready = false;
function setup() {
  const k = vapidKeys();
  if (!k) return false;
  if (!ready) {
    webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:tickets@bremer-tor.de", k.publicKey, k.privateKey);
    ready = true;
  }
  return true;
}

type Sub = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string; zone_ids: string[]; kinds: string[] };
type Staff = { user_id: string; roles: string[] | null; role?: string | null; area_ids: string[] | null };

/** Neuer Auftrag vom Tisch: alle Geräte von Personal mit VIP-Recht in diesem Haus benachrichtigen (nach Ecke und Art gefiltert). */
export async function pushVipRequest(r: { id: string; event_id: string; area_id: string; zone_id: string; kind: VipKind; items: VipLine[]; note: string | null },
  where: { table: string; zone: string }) {
  if (!setup()) return;
  const db = adminDb();
  const { data: staff } = await db.from("staff").select("*");
  const users = ((staff ?? []) as Staff[]).filter((s) => {
    const roles = s.roles?.length ? s.roles : s.role ? [s.role] : [];
    if (!permsOf(roles).includes("vip.serve")) return false;
    return roles.includes("admin") || !(s.area_ids ?? []).length || (s.area_ids ?? []).includes(r.area_id);
  }).map((s) => s.user_id);
  if (!users.length) return;
  const { data } = await db.from("push_subscriptions").select("*").in("user_id", users);
  const subs = ((data ?? []) as Sub[]).filter((s) => (!s.zone_ids?.length || s.zone_ids.includes(r.zone_id)) && (!s.kinds?.length || s.kinds.includes(r.kind)));
  if (!subs.length) return;

  const what = r.kind === "order" ? r.items.map((i) => `${i.qty}× ${i.name}`).join(", ") : r.kind === "call" ? "Ruft den Betreuer" : "Möchte die Rechnung";
  const payload = JSON.stringify({
    title: `${r.kind === "order" ? "🍾" : r.kind === "call" ? "🔔" : "🧾"} ${where.table} · ${where.zone}`,
    body: what + (r.note ? `\n„${r.note}“` : ""),
    tag: r.id,
    url: `/vip?event=${r.event_id}`,
  });
  const dead: string[] = [];
  const ok: string[] = [];
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 600, urgency: "high" });
      ok.push(s.id);
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) dead.push(s.id);
      else console.error("[push] fehlgeschlagen", code, (e as Error).message);
    }
  }));
  if (dead.length) await db.from("push_subscriptions").delete().in("id", dead);
  if (ok.length) await db.from("push_subscriptions").update({ last_used_at: new Date().toISOString() }).in("id", ok);
}

/** Testnachricht an die Geräte einer Person */
export async function pushTest(userId: string) {
  if (!setup()) return { sent: 0, error: "Push ist nicht eingerichtet (VAPID-Schlüssel fehlen)." };
  const { data } = await adminDb().from("push_subscriptions").select("*").eq("user_id", userId);
  let sent = 0;
  for (const s of (data ?? []) as Sub[]) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ title: "🔔 Test: Push funktioniert", body: "So sehen neue VIP-Aufträge aus, auch bei gesperrtem Handy.", tag: "test", url: "/vip" }), { TTL: 120, urgency: "high" });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await adminDb().from("push_subscriptions").delete().eq("id", s.id);
    }
  }
  return { sent };
}
