export function SetupNotice() {
  return (
    <div className="card pad stack" style={{ maxWidth: 640 }}>
      <h2>Datenbank noch nicht verbunden</h2>
      <p className="muted">
        Der Shop braucht ein Supabase-Projekt. Umgebungsvariablen aus <span className="mono">.env.example</span> setzen,
        Migrationen aus <span className="mono">supabase/migrations</span> einspielen und neu starten. Details im README.
      </p>
    </div>
  );
}
