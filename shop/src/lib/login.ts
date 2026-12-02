"use server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { userDb } from "./supabase/server";

/** Login per E-Mail-Link (kein Passwort). next = Zielseite nach dem Klick. */
export async function sendLoginLink(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const next = String(formData.get("next") ?? "/konto");
  const back = next.startsWith("/admin") || next.startsWith("/einlass") ? "/admin/login" : "/konto";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) redirect(`${back}?fehler=email`);
  const h = await headers();
  const origin = process.env.NEXT_PUBLIC_SITE_URL || `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const db = await userDb();
  const { error } = await db.auth.signInWithOtp({
    email,
    // Mitarbeitende werden nur von Admins angelegt, Kundschaft darf sich selbst registrieren
    options: { emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`, shouldCreateUser: back === "/konto" },
  });
  if (error) console.error("[login]", error.message);
  // Immer gleiche Antwort, damit niemand testen kann, welche Adressen existieren
  redirect(`${back}?gesendet=1`);
}
