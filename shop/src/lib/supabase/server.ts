import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { anonKey, isDemo, supabaseUrl } from "../mode";
import { demoFetch } from "../demo/rest";

/** Server-Client im Namen der eingeloggten Person (RLS greift). */
export async function userDb() {
  const store = await cookies();
  return createServerClient(supabaseUrl(), anonKey(), {
    ...(isDemo() ? { global: { fetch: demoFetch } } : {}),
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // In Server Components nicht setzbar; die Session wird im Proxy aktualisiert.
        }
      },
    },
  });
}

export async function currentUser() {
  const db = await userDb();
  const { data } = await db.auth.getUser();
  return data.user ?? null;
}
