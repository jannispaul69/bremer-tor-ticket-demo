// Betriebsart: Ohne Supabase-Zugangsdaten läuft der Shop im Testmodus mit eingebauter Datenbank und Beispieldaten.
export const isDemo = () => !(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);

export const DEMO_URL = "http://demo.local";
export const DEMO_COOKIE = "sb-demo-auth-token";

export const supabaseUrl = () => (isDemo() ? DEMO_URL : process.env.NEXT_PUBLIC_SUPABASE_URL!);
export const anonKey = () => (isDemo() ? "demo-anon" : process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
export const serviceKey = () => (isDemo() ? "demo-service" : process.env.SUPABASE_SERVICE_ROLE_KEY!);

/** Öffentliche Adresse: gesetzt, sonst die Vercel-Adresse dieses Deployments, sonst lokal. */
export const siteUrl = () => {
  const u = process.env.NEXT_PUBLIC_SITE_URL
    || (process.env.VERCEL_ENV === "production" && process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "")
    || (process.env.VERCEL_BRANCH_URL ? `https://${process.env.VERCEL_BRANCH_URL}` : "")
    || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "")
    || "http://localhost:3000";
  return u.replace(/\/$/, "");
};
