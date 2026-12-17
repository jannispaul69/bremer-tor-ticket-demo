import { redirect } from "next/navigation";
import { loginWithPassword, sendLoginLink, verifyLoginCode } from "@/lib/login";
import { getStaff } from "@/lib/staff";
import { currentUser } from "@/lib/supabase/server";
import { isDemo } from "@/lib/mode";

export const dynamic = "force-dynamic";

export default async function StaffLogin({ searchParams }: { searchParams: Promise<{ gesendet?: string; fehler?: string; fehlt?: string; email?: string }> }) {
  const sp = await searchParams;
  const staff = await getStaff();
  if (staff) redirect(staff.home);
  const user = await currentUser();
  return (
    <div className="card stack" style={{ gap: 16 }}>
      <div className="row" style={{ gap: 12, flexWrap: "nowrap" }}>
        <span style={{ width: 42, height: 42, borderRadius: 11, background: "#18181b", color: "#fff", display: "grid", placeItems: "center", fontWeight: 700, fontSize: ".78rem", letterSpacing: ".03em" }}>BTT</span>
        <div><h1 style={{ fontSize: "1.3rem" }}>Anmelden</h1><div className="dim" style={{ fontSize: ".88rem" }}>Bremer Tor Tickets · Mitarbeiter</div></div>
      </div>
      {user && <div className="notice bad">{user.email} ist nicht als Mitarbeiter:in freigeschaltet. Bitte an einen Admin wenden.</div>}
      {sp.gesendet ? (
        <div className="stack">
          <div className="notice ok">Wenn die Adresse freigeschaltet ist, kommt gleich eine Mail mit Login-Link und Code.</div>
          {sp.email && (
            <form action={verifyLoginCode} className="stack">
              <input type="hidden" name="email" value={sp.email} />
              <label className="field"><span>Code aus der Mail (in der App immer den Code nutzen)</span>
                <input name="code" inputMode="numeric" pattern="[0-9 ]*" autoComplete="one-time-code" maxLength={12} required placeholder="123456" /></label>
              {sp.fehler === "code" && <div className="notice bad">Der Code passt nicht oder ist abgelaufen. Bitte neu anfordern.</div>}
              <button className="btn pri">Anmelden</button>
              <a href="/admin/login" className="dim" style={{ fontSize: ".85rem" }}>Andere Adresse oder neuen Code anfordern</a>
            </form>
          )}
        </div>
      ) : (
        <>
        {!isDemo() && (
          <form action={loginWithPassword} className="stack">
            <label className="field"><span>Dienstliche E-Mail</span><input type="email" name="email" required autoComplete="username" defaultValue={sp.email} /></label>
            <label className="field"><span>Passwort</span><input type="password" name="password" required autoComplete="current-password" /></label>
            {sp.fehler === "passwort" && <div className="notice bad">E-Mail oder Passwort stimmt nicht.</div>}
            <button className="btn pri">Anmelden</button>
          </form>
        )}
        {!isDemo() && <div className="dim" style={{ fontSize: ".85rem", borderTop: "1px solid var(--line, #e4e4e7)", paddingTop: 12 }}>Oder ohne Passwort: Login-Link per Mail anfordern</div>}
        <form action={sendLoginLink} className="stack">
          <input type="hidden" name="next" value="/admin/login" />
          {isDemo() && <div className="notice">Testversion: Anmeldung sofort ohne E-Mail. Admin-Zugang: <b>jannis@bremer-tor.de</b></div>}
          <label className="field"><span>Dienstliche E-Mail</span><input type="email" name="email" required autoComplete="email" defaultValue={isDemo() ? "jannis@bremer-tor.de" : undefined} /></label>
          {sp.fehler === "unbekannt" ? <div className="notice bad">Diese Adresse ist nicht als Mitarbeiter:in angelegt.</div> : sp.fehler && sp.fehler !== "passwort" && <div className="notice bad">Bitte eine gültige E-Mail-Adresse eingeben.</div>}
          <button className={isDemo() ? "btn pri" : "btn"}>{isDemo() ? "Anmelden" : "Login-Link senden"}</button>
        </form>
        </>
      )}
    </div>
  );
}
