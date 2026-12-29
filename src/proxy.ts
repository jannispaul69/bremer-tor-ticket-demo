import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { appAllows, isAppUa } from "@/lib/app";

const OLD_HOST = "bremer-tor-ticket-demo.vercel.app";

// Hält die Supabase-Session frisch und merkt sich UTM-Parameter für die Auswertung (Herkunft der Bestellung).
export async function proxy(request: NextRequest) {
  // Mitarbeiter-App: nur Verwaltung und Arbeitsseiten, Kunden-Shop leitet zum Login (der leitet Angemeldete zur Startseite ihrer Rolle)
  if (isAppUa(request.headers.get("user-agent")) && !appAllows(request.nextUrl.pathname)) {
    return NextResponse.redirect(new URL("/admin/login", request.url));
  }

  // Alte Vercel-Adresse auf die eigene Domain leiten. Die Mitarbeiter-App (bis zur neuen Version) und Schnittstellen bleiben dort erreichbar.
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  if (site && request.headers.get("host") === OLD_HOST && new URL(site).hostname !== OLD_HOST && ["GET", "HEAD"].includes(request.method)
    && !isAppUa(request.headers.get("user-agent")) && !request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.redirect(new URL(request.nextUrl.pathname + request.nextUrl.search, site), 308);
  }

  let response = NextResponse.next({ request });

  // Im Testmodus (ohne Supabase) gibt es nichts aufzufrischen.
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    });
    await supabase.auth.getUser();
  }

  const p = request.nextUrl.searchParams;
  if (p.get("utm_source")) {
    const utm = {
      source: p.get("utm_source"),
      medium: p.get("utm_medium"),
      campaign: p.get("utm_campaign"),
      content: p.get("utm_content"),
    };
    // Letzter Klick zählt, 30 Tage gültig
    response.cookies.set("btt_utm", JSON.stringify(utm), { maxAge: 60 * 60 * 24 * 30, sameSite: "lax", path: "/" });
  }
  if (!request.cookies.get("btt_ref") && request.headers.get("referer")) {
    const ref = request.headers.get("referer")!;
    try {
      if (new URL(ref).host !== request.nextUrl.host) response.cookies.set("btt_ref", ref.slice(0, 300), { maxAge: 60 * 60 * 24 * 30, sameSite: "lax", path: "/" });
    } catch {}
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/payment/webhook|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
