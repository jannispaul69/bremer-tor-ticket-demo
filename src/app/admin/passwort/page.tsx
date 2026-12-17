import { redirect } from "next/navigation";
import { changeOwnPassword } from "@/lib/login";
import { getStaff } from "@/lib/staff";

export const dynamic = "force-dynamic";

export default async function Passwort({ searchParams }: { searchParams: Promise<{ ok?: string; fehler?: string }> }) {
  const sp = await searchParams;
  const me = await getStaff();
  if (!me) redirect("/admin/login");
  const msg: Record<string, string> = { kurz: "Bitte mindestens 8 Zeichen.", gleich: "Die beiden Eingaben sind nicht gleich.", server: "Das hat nicht geklappt. Bitte noch einmal versuchen." };
  return (
    <>
      <div><h1>Passwort ändern</h1><div className="ad-scope">{me.email}</div></div>
      <form action={changeOwnPassword} className="card pad stack" style={{ maxWidth: 440 }}>
        <p className="dim" style={{ fontSize: ".85rem" }}>Mit E-Mail und Passwort meldest du dich unter /admin/login an. Bitte ein eigenes Passwort wählen, wenn du ein Übergangspasswort bekommen hast.</p>
        <label className="field"><span>Neues Passwort</span><input type="password" name="password" minLength={8} required autoComplete="new-password" /></label>
        <label className="field"><span>Neues Passwort wiederholen</span><input type="password" name="password2" minLength={8} required autoComplete="new-password" /></label>
        {sp.fehler && <div className="notice bad">{msg[sp.fehler] ?? msg.server}</div>}
        {sp.ok && <div className="notice ok">Passwort gespeichert.</div>}
        <button className="btn pri" style={{ alignSelf: "flex-start" }}>Speichern</button>
      </form>
    </>
  );
}
