"use server";
import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { DEMO_COOKIE, isDemo, siteUrl } from "./mode";
import { demoToken, demoUserByEmail } from "./demo/rest";
import { userDb } from "./supabase/server";

/** Login per E-Mail-Link (kein Passwort). next = Zielseite nach dem Klick. */
export async function sendLoginLink(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const next = String(formData.get("next") ?? "/konto");
  const back = next.startsWith("/admin") || next.startsWith("/einlass") ? "/admin/login" : "/konto";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) redirect(`${back}?fehler=email`);
  if (isDemo()) {
    // Testmodus: sofort angemeldet, ohne E-Mail. Mitarbeitende nur, wenn sie in der Verwaltung angelegt sind.
    const user = await demoUserByEmail(email, back === "/konto");
    if (!user) redirect(`${back}?fehler=unbekannt`);
    const token = demoToken(user);
    const session = { access_token: token, refresh_token: "demo", token_type: "bearer", expires_in: 604800, expires_at: Math.floor(Date.now() / 1000) + 604800, user: { id: user.id, email: user.email, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {} } };
    (await cookies()).set(DEMO_COOKIE, "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"), { path: "/", sameSite: "lax", httpOnly: false, maxAge: 604800 });
    redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/konto");
  }
  const h = await headers();
  const origin = process.env.NEXT_PUBLIC_SITE_URL || (h.get("host") ? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}` : siteUrl());
  const db = await userDb();
  const { error } = await db.auth.signInWithOtp({
    email,
    // Mitarbeitende werden nur von Admins angelegt, Kundschaft darf sich selbst registrieren
    options: { emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`, shouldCreateUser: back === "/konto" },
  });
  if (error) console.error("[login]", error.message);
  // Immer gleiche Antwort, damit niemand testen kann, welche Adressen existieren
  redirect(`${back}?gesendet=1&email=${encodeURIComponent(email)}`);
}

/** Anmeldung mit dem Code aus der Login-Mail (nötig in der Mitarbeiter-App: der Link öffnet sich sonst im Browser). */
export async function verifyLoginCode(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  const back = String(formData.get("back") ?? "/admin/login") === "/konto" ? "/konto" : "/admin/login";
  if (!email || !/^[0-9]{6,10}$/.test(code)) redirect(`${back}?gesendet=1&email=${encodeURIComponent(email)}&fehler=code`);
  const db = await userDb();
  const { error } = await db.auth.verifyOtp({ email, token: code, type: "email" });
  if (error) redirect(`${back}?gesendet=1&email=${encodeURIComponent(email)}&fehler=code`);
  redirect(back);
}

/** Anmeldung der Mitarbeitenden mit E-Mail und Passwort (Übergang, solange die Login-Mails nicht zuverlässig ankommen). */
export async function loginWithPassword(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) redirect(`/admin/login?fehler=passwort&email=${encodeURIComponent(email)}`);
  const db = await userDb();
  const { error } = await db.auth.signInWithPassword({ email, password });
  if (error) redirect(`/admin/login?fehler=passwort&email=${encodeURIComponent(email)}`);
  redirect("/admin/login");
}

/** Eigenes Passwort ändern (eingeloggt). */
export async function changeOwnPassword(formData: FormData) {
  const pw = String(formData.get("password") ?? "");
  const pw2 = String(formData.get("password2") ?? "");
  if (pw.length < 8) redirect("/admin/passwort?fehler=kurz");
  if (pw !== pw2) redirect("/admin/passwort?fehler=gleich");
  const db = await userDb();
  const { data } = await db.auth.getUser();
  if (!data.user) redirect("/admin/login");
  const { error } = await db.auth.updateUser({ password: pw });
  if (error) { console.error("[passwort]", error.message); redirect("/admin/passwort?fehler=server"); }
  redirect("/admin/passwort?ok=1");
}
