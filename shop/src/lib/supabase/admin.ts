import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Server-Client mit service_role: umgeht RLS. Nur in Server-Code verwenden,
 * und nur nachdem die Berechtigung (Kunde/Mitarbeiter) in der App geprüft wurde.
 */
export function adminDb() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase ist nicht konfiguriert (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY fehlen).");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
