import "server-only";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { DEMO_SQL } from "./sql.generated";

// Eingebaute Postgres-Datenbank (WebAssembly) für den Testmodus. Lebt im Arbeitsspeicher des Servers:
// Nach einem Neustart sind alle Testbestellungen weg und die Beispieldaten frisch.
const g = globalThis as unknown as { __bttDemoDb?: Promise<PGlite> };

export function demoDb(): Promise<PGlite> {
  g.__bttDemoDb ??= (async () => {
    const db = await PGlite.create({ extensions: { pgcrypto } });
    for (const part of DEMO_SQL) {
      try {
        await db.exec(part.sql);
      } catch (e) {
        console.error("[demo] SQL-Fehler in", part.name, (e as Error).message);
        g.__bttDemoDb = undefined; // beim nächsten Aufruf neu versuchen
        throw e;
      }
    }
    // Feste IDs für die Beispielfotos: Auf Vercel laufen mehrere Server-Instanzen mit je eigener Testdatenbank.
    // Mit zufälligen IDs findet die Instanz, die ein Bild ausliefert, die ID aus der Seite der anderen Instanz nicht.
    await db.exec("update public.photos set id = md5(event_id::text || path)::uuid");
    console.log("[demo] Datenbank mit Beispieldaten bereit");
    return db;
  })();
  return g.__bttDemoDb;
}
