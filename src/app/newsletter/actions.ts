"use server";
import { redirect } from "next/navigation";
import { subscribe, unsubscribe } from "@/lib/newsletter";
import { adminDb } from "@/lib/supabase/admin";

const s = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);

export async function subscribeAction(f: FormData) {
  const back = s(f, "back") || "/newsletter";
  if (s(f, "website")) redirect(`/newsletter?ok=sent`); // Spam-Falle (verstecktes Feld)
  const email = s(f, "email").toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) redirect(`${back}${back.includes("?") ? "&" : "?"}nl=fehler#newsletter`);
  const { data: areas } = await adminDb().from("areas").select("id").eq("active", true);
  const valid = new Set((areas ?? []).map((a) => a.id));
  const picked = f.getAll("area").map(String).filter((id) => valid.has(id));
  // Alle Häuser angehakt = „alle“ (auch künftige Häuser)
  const ids = picked.length === valid.size ? [] : picked;
  const r = await subscribe({ email, first_name: s(f, "first_name", 80) || null, area_ids: ids, source: s(f, "source", 40) || "formular" });
  redirect(`/newsletter?ok=${r.status}`);
}

export async function unsubscribeAction(f: FormData) {
  const t = s(f, "t", 64);
  const r = await unsubscribe(t);
  redirect(r ? `/newsletter/abmelden?fertig=1` : `/newsletter/abmelden?t=${t}&fehler=1`);
}
