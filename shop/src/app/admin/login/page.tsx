import { redirect } from "next/navigation";
import { sendLoginLink } from "@/lib/login";
import { getStaff } from "@/lib/staff";
import { currentUser } from "@/lib/supabase/server";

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
          <label className="field"><span>Dienstliche E-Mail</span><input type="email" name="email" required autoComplete="email" /></label>
          {sp.fehler && <div className="notice bad">Bitte eine gültige E-Mail-Adresse eingeben.</div>}
          <button className="btn pri">Login-Link senden</button>
        </form>
      )}
    </div>
  );
}
