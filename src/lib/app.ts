// Mitarbeiter-App (Android/iOS, Ordner mobile/): Die App hängt "BremerTorApp" an den User-Agent.
// In der App gibt es nur die Verwaltung und die Arbeitsseiten fürs Personal, keinen Kunden-Shop.
export const APP_UA = "BremerTorApp";
export const isAppUa = (ua: string | null | undefined) => !!ua && ua.includes(APP_UA);

/** Pfade, die in der App erlaubt sind. Alles andere leitet auf den Login bzw. die Startseite der Rolle. */
const APP_PATHS = ["/admin", "/einlass", "/kasse", "/vip", "/auth", "/api", "/freigetraenk", "/tisch", "/bestellung", "/wallet", "/_next"];
export const appAllows = (path: string) => APP_PATHS.some((p) => path === p || path.startsWith(p + "/")) || /\.[a-z0-9]+$/i.test(path);
