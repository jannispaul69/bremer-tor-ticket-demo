import "server-only";
import { createClient } from "@supabase/supabase-js";
import { isDemo, serviceKey, supabaseUrl } from "../mode";
import { demoFetch } from "../demo/rest";

/**
 * Server-Client mit service_role: umgeht RLS. Nur in Server-Code verwenden,
 * und nur nachdem die Berechtigung (Kunde/Mitarbeiter) in der App geprüft wurde.
 * Ohne Supabase-Zugangsdaten: eingebaute Testdatenbank (siehe lib/mode.ts).
 */
export function adminDb() {
  return createClient(supabaseUrl(), serviceKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
    ...(isDemo() ? { global: { fetch: demoFetch } } : {}),
  });
}
