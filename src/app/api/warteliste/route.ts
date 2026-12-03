import { NextResponse } from "next/server";
import { z } from "zod";
import { adminDb } from "@/lib/supabase/admin";
import { friendlyError } from "@/lib/errors";
import { sendMail } from "@/lib/email";
import { siteUrl } from "@/lib/mode";

const Body = z.object({
  event_id: z.string().uuid(),
  email: z.string().trim().email().max(200),
  name: z.string().trim().max(80).optional(),
  quantity: z.number().int().min(1).max(10),
  category_id: z.string().uuid().optional(),
  accept_privacy: z.literal(true),
});

export async function POST(req: Request) {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Bitte E-Mail angeben und der Benachrichtigung zustimmen." }, { status: 400 });
  const db = adminDb();
  const { data, error } = await db.rpc("waitlist_join", { p: p.data });
  if (error) return NextResponse.json({ error: friendlyError(error.message) }, { status: 409 });
  const r = data as { token: string; position: number };
  const { data: ev } = await db.from("events").select("title").eq("id", p.data.event_id).single();
  await sendMail(p.data.email, `Warteliste: ${ev?.title ?? "Veranstaltung"}`,
    `<div style="font-family:system-ui,sans-serif;max-width:560px;margin:auto;color:#141518">
      <h2>Du stehst auf der Warteliste</h2>
      <p>für <b>${(ev?.title ?? "").replace(/[<>&]/g, "")}</b> mit ${p.data.quantity} Ticket${p.data.quantity === 1 ? "" : "s"} (Platz ${r.position}).</p>
      <p>Sobald Tickets frei werden, schreiben wir dir. Du hast dann 12 Stunden Vorrang.</p>
      <p style="color:#666;font-size:13px"><a href="${siteUrl()}/warteliste/${r.token}" style="color:#666">Status ansehen oder abmelden</a> · Bremer Tor Tickets</p></div>`).catch(() => null);
  return NextResponse.json({ position: r.position });
}
