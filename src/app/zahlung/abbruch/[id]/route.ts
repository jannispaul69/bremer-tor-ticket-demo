import { NextResponse } from "next/server";
import { adminDb } from "@/lib/supabase/admin";
import { abortPayment } from "@/lib/orders";

export const dynamic = "force-dynamic";

// "Zurück" auf der Stripe-Seite: Plätze sofort freigeben und zurück zum Warenkorb. Nur mit dem geheimen Token der Bestellung.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = new URL(req.url).searchParams.get("t");
  const go = (path: string) => NextResponse.redirect(new URL(path, req.url), 303);
  if (!t || !/^[0-9a-f-]{36}$/.test(id)) return go("/");
  const { data: o } = await adminDb().from("orders").select("id, access_token, shift_id, order_items(kind)").eq("id", id).maybeSingle();
  if (!o || o.access_token !== t) return go("/");
  const orderPage = `/bestellung/${id}?t=${t}`;
  const released = await abortPayment(id).catch((e) => { console.error("[stripe] Abbruch", (e as Error).message); return null; });
  if (released === false) return go(`${orderPage}&bezahlt=1`); // war doch schon bezahlt
  // Abendkasse und Tischreservierung haben keinen Warenkorb
  const noCart = !!o.shift_id || (o.order_items as { kind: string }[]).some((i) => i.kind === "table");
  return go(noCart ? orderPage : "/warenkorb?abgebrochen=1");
}
