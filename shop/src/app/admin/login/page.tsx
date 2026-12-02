import { redirect } from "next/navigation";
import { sendLoginLink } from "@/lib/login";
import { getStaff } from "@/lib/staff";
import { currentUser } from "@/lib/supabase/server";
import { isDemo } from "@/lib/mode";

export const dynamic = "force-dynamic";

export default async function StaffLogin({ searchParams }: { searchParams: Promise<{ gesendet?: string; fehler?: string; fehlt?: string }> }) {
  const sp = await searchParams;
  const staff = await getStaff();
  if (staff) redirect(staff.role === "scanner" ? "/einlass" : "/admin");
  const user = await currentUser();
  return (
    <div className="card pad stack" style={{ maxWidth: 440, margin: "0 auto" }}>
      <h1>Verwaltung</h1>
      {user && <div className="notice bad">{user.email} ist nicht als Mitarbeiter:in freigeschaltet. Bitte an einen Admin wenden.</div>}
      {sp.gesendet ? <div className="notice ok">Wenn die Adresse freigeschaltet ist, kommt gleich ein Login-Link.</div> : (
        <form action={sendLoginLink} className="stack">
          <input type="hidden" name="next" value="/admin" />
          {isDemo() && <div className="notice">Testversion: Anmeldung sofort ohne E-Mail. Admin-Zugang: <b>jannis@bremer-tor.de</b></div>}
          <label className="field"><span>Dienstliche E-Mail</span><input type="email" name="email" required autoComplete="email" defaultValue={isDemo() ? "jannis@bremer-tor.de" : undefined} /></label>
          {sp.fehler === "unbekannt" ? <div className="notice bad">Diese Adresse ist nicht als Mitarbeiter:in angelegt.</div> : sp.fehler && <div className="notice bad">Bitte eine gültige E-Mail-Adresse eingeben.</div>}
          <button className="btn pri">{isDemo() ? "Anmelden" : "Login-Link senden"}</button>
        </form>
      )}
    </div>
  );
}
