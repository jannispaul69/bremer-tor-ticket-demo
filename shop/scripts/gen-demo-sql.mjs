// Packt Migrationen, Beispieldaten und Testdaten in ein TS-Modul für den Testmodus ohne Supabase.
import fs from "node:fs";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const mig = fs.readdirSync(path.join(root, "supabase/migrations")).filter((f) => f.endsWith(".sql")).sort();
const parts = [
  ["supabase/demo/00_auth_stub.sql"],
  ...mig.map((f) => ["supabase/migrations/" + f]),
  ["supabase/seed.sql"],
  ["supabase/demo/90_sample.sql"],
].map(([p]) => ({ name: p, sql: read(p) }));
fs.writeFileSync(path.join(root, "src/lib/demo/sql.generated.ts"),
  "// Automatisch erzeugt von scripts/gen-demo-sql.mjs. Nicht von Hand ändern.\nexport const DEMO_SQL: { name: string; sql: string }[] = " + JSON.stringify(parts) + ";\n");
console.log("demo sql:", parts.map((p) => p.name).join(", "));
