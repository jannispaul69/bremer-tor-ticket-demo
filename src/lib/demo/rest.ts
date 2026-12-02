import "server-only";
import type { PGlite } from "@electric-sql/pglite";
import { demoDb } from "./db";

// Nachbau der Supabase-Schnittstellen (PostgREST + Auth) für den Testmodus, gerade so viel, wie der Shop nutzt.
// KEINE Sicherheitsprüfung: Nur mit Beispieldaten verwenden, nie mit echten Kundendaten.

type Row = Record<string, unknown>;
type Fk = { conname: string; tbl: string; col: string; ftbl: string; fcol: string };
type Item = { embed: false; col: string } | { embed: true; alias: string; table: string; inner: boolean; hint?: string; sel: Item[] };
type Filters = Record<string, { col: string; expr: string }[]>;

const lit = (v: unknown) => (v === null || v === undefined ? "null" : "'" + String(v).replace(/'/g, "''") + "'");
const ident = (s: string) => {
  if (!/^[a-z_][a-z0-9_]*$/i.test(s)) throw new Error("Ungültiger Name " + s);
  return '"' + s + '"';
};

async function q<T = Row>(sql: string, params?: unknown[]) {
  const db: PGlite = await demoDb();
  return (await db.query<T>(sql, params)).rows;
}

let FKS: Fk[] | null = null;
async function fks() {
  FKS ??= await q<Fk>(`
    select c.conname, cl.relname as tbl, a.attname as col, rf.relname as ftbl, af.attname as fcol
    from pg_constraint c join pg_class cl on cl.oid=c.conrelid join pg_class rf on rf.oid=c.confrelid
    join pg_attribute a on a.attrelid=c.conrelid and a.attnum=c.conkey[1]
    join pg_attribute af on af.attrelid=c.confrelid and af.attnum=c.confkey[1]
    join pg_namespace n on n.oid=cl.relnamespace where c.contype='f' and n.nspname='public'`);
  return FKS;
}

function splitTop(s: string) {
  const out: string[] = [];
  let d = 0, cur = "";
  for (const ch of s) {
    if (ch === "(") d++;
    if (ch === ")") d--;
    if (ch === "," && d === 0) { out.push(cur); cur = ""; } else cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out.map((x) => x.trim());
}

function parseSelect(s: string | null): Item[] {
  return splitTop((s || "*").replace(/\s+/g, "")).map((part) => {
    const m = part.match(/^(?:(\w+):)?(\w+)((?:!\w+)*)\((.*)\)$/s);
    if (!m) return { embed: false, col: part };
    const flags = m[3].split("!").filter(Boolean);
    return { embed: true, alias: m[1] || m[2], table: m[2], inner: flags.includes("inner"), hint: flags.find((f) => f !== "inner"), sel: parseSelect(m[4]) };
  });
}

function cond(alias: string, col: string, expr: string): string {
  const c = `${alias}.${ident(col)}`;
  let not = false;
  if (expr.startsWith("not.")) { not = true; expr = expr.slice(4); }
  const i = expr.indexOf(".");
  const op = expr.slice(0, i), val = expr.slice(i + 1);
  let sql: string;
  switch (op) {
    case "eq": sql = `${c} = ${lit(val)}`; break;
    case "neq": sql = `${c} <> ${lit(val)}`; break;
    case "gt": sql = `${c} > ${lit(val)}`; break;
    case "gte": sql = `${c} >= ${lit(val)}`; break;
    case "lt": sql = `${c} < ${lit(val)}`; break;
    case "lte": sql = `${c} <= ${lit(val)}`; break;
    case "like": sql = `${c}::text like ${lit(val.replace(/\*/g, "%"))}`; break;
    case "ilike": sql = `${c}::text ilike ${lit(val.replace(/\*/g, "%"))}`; break;
    case "is": sql = `${c} is ${val === "null" ? "null" : val === "true" ? "true" : "false"}`; break;
    case "cs": sql = `${c} @> ${lit(val)}`; break;
    case "in": {
      const vals = splitTop(val.replace(/^\(|\)$/g, "")).map((v) => v.replace(/^"|"$/g, ""));
      sql = vals.length ? `${c} in (${vals.map(lit).join(",")})` : "false";
      break;
    }
    default: throw new Error("Filter nicht unterstützt: " + op);
  }
  return not ? `not (${sql})` : sql;
}

function orCond(alias: string, s: string) {
  return "(" + splitTop(s.replace(/^\(|\)$/g, "")).map((p) => {
    const i = p.indexOf(".");
    return cond(alias, p.slice(0, i), p.slice(i + 1));
  }).join(" or ") + ")";
}

async function rel(parent: string, child: string, hint?: string) {
  const all = await fks();
  const r = all.filter((f) => f.tbl === parent && f.ftbl === child && (!hint || f.conname === hint));
  if (r.length === 1) return { kind: "one" as const, pcol: r[0].col, ccol: r[0].fcol };
  const o = all.filter((f) => f.tbl === child && f.ftbl === parent && (!hint || f.conname === hint));
  if (o.length === 1) return { kind: "many" as const, pcol: o[0].fcol, ccol: o[0].col };
  throw new Error(r.length + o.length > 1 ? `Beziehung ${parent}->${child} nicht eindeutig` : `Keine Beziehung ${parent}->${child}`);
}

const filterSql = (alias: string, list: { col: string; expr: string }[]) =>
  list.map((f) => (f.col === "or" ? orCond(alias, f.expr) : cond(alias, f.col, f.expr)));

async function buildObj(table: string, alias: string, sel: Item[], filters: Filters, path: string, n: { i: number }): Promise<{ sql: string; innerWhere: string }> {
  const parts: string[] = [];
  const inners: string[] = [];
  let star = false;
  for (const it of sel) {
    if (!it.embed) {
      if (it.col === "*") star = true;
      else {
        const [a, b] = it.col.split(":");
        parts.push(`${lit(b ? a : it.col)}, ${alias}.${ident(b || it.col)}`);
      }
      continue;
    }
    const r = await rel(table, it.table, it.hint);
    const ca = "t" + ++n.i;
    const p = path ? path + "." + it.alias : it.alias;
    const where = [`${ca}.${ident(r.ccol)} = ${alias}.${ident(r.pcol)}`, ...filterSql(ca, filters[p] || [])];
    const obj = await buildObj(it.table, ca, it.sel, filters, p, n);
    const sub = r.kind === "one"
      ? `(select ${obj.sql} from public.${ident(it.table)} ${ca} where ${where.join(" and ")} ${obj.innerWhere} limit 1)`
      : `(select coalesce(jsonb_agg(${obj.sql}), '[]'::jsonb) from public.${ident(it.table)} ${ca} where ${where.join(" and ")} ${obj.innerWhere})`;
    parts.push(`${lit(it.alias)}, ${sub}`);
    if (it.inner) inners.push(`exists (select 1 from public.${ident(it.table)} ${ca} where ${where.join(" and ")} ${obj.innerWhere})`);
  }
  let sql = parts.length ? `jsonb_build_object(${parts.join(", ")})` : `'{}'::jsonb`;
  if (star) sql = `(to_jsonb(${alias}) || ${sql})`;
  return { sql, innerWhere: inners.length ? " and " + inners.join(" and ") : "" };
}

const RESERVED = new Set(["select", "order", "limit", "offset", "on_conflict", "columns"]);
function collectFilters(params: URLSearchParams) {
  const filters: Filters = {};
  for (const [k, v] of params) {
    if (RESERVED.has(k)) continue;
    const i = k.lastIndexOf(".");
    const path = i > 0 ? k.slice(0, i) : "";
    (filters[path] ||= []).push({ col: i > 0 ? k.slice(i + 1) : k, expr: v });
  }
  return filters;
}

async function handleSelect(table: string, params: URLSearchParams, wantCount: boolean) {
  const sel = parseSelect(params.get("select"));
  const filters = collectFilters(params);
  const obj = await buildObj(table, "t0", sel, filters, "", { i: 0 });
  const where = ["true", ...filterSql("t0", filters[""] || [])].join(" and ") + obj.innerWhere;
  let order = "";
  if (params.get("order")) {
    order = " order by " + params.get("order")!.split(",").map((o) => {
      const [c, dir, nulls] = o.split(".");
      return `t0.${ident(c)} ${dir === "desc" ? "desc" : "asc"}${nulls === "nullslast" ? " nulls last" : nulls === "nullsfirst" ? " nulls first" : ""}`;
    }).join(", ");
  }
  const limit = params.get("limit") ? ` limit ${Number(params.get("limit"))}` : "";
  const offset = params.get("offset") ? ` offset ${Number(params.get("offset"))}` : "";
  const rows = await q<{ r: Row }>(`select ${obj.sql} as r from public.${ident(table)} t0 where ${where}${order}${limit}${offset}`);
  const total = wantCount ? (await q<{ n: number }>(`select count(*)::int n from public.${ident(table)} t0 where ${where}`))[0].n : undefined;
  return { data: rows.map((r) => r.r), total };
}

async function handleRpc(fn: string, args: Row | null) {
  const rows = await q<{ proretset: boolean; a: string }>(
    `select p.proretset, pg_get_function_identity_arguments(p.oid) a from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname=$1`, [fn]);
  if (!rows.length) throw new Error("Funktion fehlt: " + fn);
  const argTypes: Record<string, string> = {};
  for (const a of rows[0].a.split(", ").filter(Boolean)) {
    const [n, ...t] = a.split(" ");
    argTypes[n] = t.join(" ");
  }
  const parts = Object.entries(args || {}).map(([k, v]) => {
    const t = argTypes[k] || "text";
    let val: string;
    if (v === null || v === undefined) val = "null";
    else if (t === "jsonb") val = lit(JSON.stringify(v));
    else if (t.endsWith("[]")) val = lit("{" + (v as unknown[]).map((x) => '"' + String(x) + '"').join(",") + "}");
    else val = lit(v);
    return `${ident(k)} => ${val}::${t}`;
  });
  const call = `public.${ident(fn)}(${parts.join(", ")})`;
  if (rows[0].proretset) return (await q<{ r: unknown }>(`select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) r from ${call} x`))[0].r;
  return (await q<{ r: unknown }>(`select to_jsonb(${call}) r`))[0].r;
}

async function primaryKey(table: string) {
  return (await q<{ attname: string }>(
    `select a.attname from pg_index i join pg_attribute a on a.attrelid=i.indrelid and a.attnum=any(i.indkey) where i.indrelid=$1::regclass and i.indisprimary`, ["public." + table]))
    .map((r) => r.attname);
}

async function handleWrite(method: string, table: string, params: URLSearchParams, body: Row | Row[], prefer: string) {
  const filters = collectFilters(params);
  const where = ["true", ...filterSql("t0", filters[""] || [])].join(" and ");
  let rows: Row[] = [];
  if (method === "POST") {
    const arr = Array.isArray(body) ? body : [body];
    const cols = [...new Set(arr.flatMap((o) => Object.keys(o)))];
    const conflict = params.get("on_conflict") || (prefer.includes("merge-duplicates") ? (await primaryKey(table)).join(",") : null);
    const up = conflict ? ` on conflict (${conflict.split(",").map(ident).join(",")}) do update set ${cols.map((c) => `${ident(c)} = excluded.${ident(c)}`).join(", ")}` : "";
    rows = await q(`insert into public.${ident(table)} (${cols.map(ident).join(",")}) select ${cols.map(ident).join(",")} from jsonb_populate_recordset(null::public.${ident(table)}, $1::jsonb)${up} returning *`, [JSON.stringify(arr)]);
  } else if (method === "PATCH") {
    const cols = Object.keys(body as Row);
    rows = await q(`update public.${ident(table)} t0 set (${cols.map(ident).join(",")}) = (select ${cols.map(ident).join(",")} from jsonb_populate_record(null::public.${ident(table)}, $1::jsonb)) where ${where} returning *`, [JSON.stringify(body)]);
  } else if (method === "DELETE") {
    rows = await q(`delete from public.${ident(table)} t0 where ${where} returning *`);
  }
  if (!prefer.includes("return=representation")) return null;
  const pk = (await primaryKey(table))[0];
  const p2 = new URLSearchParams({ select: params.get("select") || "*" });
  if (rows.length) p2.set(pk, `in.(${rows.map((r) => r[pk]).join(",")})`);
  else return [];
  return (await handleSelect(table, p2, false)).data;
}

// ---- Auth (Login ohne E-Mail im Testmodus) ----
const b64 = (s: string) => Buffer.from(s).toString("base64url");
export function demoToken(user: { id: string; email: string }) {
  return `${b64(JSON.stringify({ alg: "none", typ: "JWT" }))}.${b64(JSON.stringify({ sub: user.id, email: user.email, exp: Math.floor(Date.now() / 1000) + 86400 * 7 }))}.demo`;
}
function userFromToken(tok: string) {
  try {
    const p = JSON.parse(Buffer.from(tok.split(".")[1], "base64url").toString());
    if (!p.sub) return null;
    return { id: p.sub as string, email: p.email as string, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
  } catch { return null; }
}
export async function demoUserByEmail(email: string, create: boolean) {
  const found = await q<{ id: string; email: string }>("select id, email from auth.users where email = $1", [email]);
  if (found.length) return found[0];
  if (!create) return null;
  return (await q<{ id: string; email: string }>("insert into auth.users (email) values ($1) returning id, email", [email]))[0];
}

const json = (status: number, data: unknown, headers: Record<string, string> = {}) =>
  new Response(data === undefined ? null : JSON.stringify(data), { status, headers: { "Content-Type": "application/json", ...headers } });

export async function handleDemoRequest(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/demo-db/, "");
  const raw = req.method === "GET" || req.method === "HEAD" ? "" : await req.text();
  const body = raw ? JSON.parse(raw) : null;
  const prefer = req.headers.get("prefer") || "";
  const accept = req.headers.get("accept") || "";
  try {
    if (path === "/auth/v1/user") {
      const u = userFromToken((req.headers.get("authorization") || "").replace(/^Bearer /, ""));
      return u ? json(200, u) : json(401, { code: 401, msg: "Nicht angemeldet" });
    }
    if (path.startsWith("/auth/v1/admin/users")) {
      if (req.method === "POST") {
        const exists = await demoUserByEmail(String(body?.email ?? "").toLowerCase(), false);
        if (exists) return json(422, { code: 422, error_code: "email_exists", msg: "Benutzer existiert bereits" });
        const u = await demoUserByEmail(String(body?.email ?? "").toLowerCase(), true);
        return json(200, { ...u, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {} });
      }
      const users = await q("select id, email from auth.users order by email");
      return json(200, { users, aud: "authenticated" });
    }
    if (path === "/auth/v1/logout") return new Response(null, { status: 204 });
    if (path.startsWith("/auth/v1/")) return json(200, {});
    const m = path.match(/^\/rest\/v1\/(rpc\/)?(\w+)$/);
    if (!m) return json(404, { message: "Nicht gefunden" });
    if (m[1]) return json(200, await handleRpc(m[2], body));
    if (req.method === "GET" || req.method === "HEAD") {
      const { data, total } = await handleSelect(m[2], url.searchParams, prefer.includes("count=exact"));
      const extra = { "Content-Range": `0-${Math.max(0, data.length - 1)}/${total ?? "*"}` };
      if (accept.includes("vnd.pgrst.object")) {
        if (data.length !== 1) return json(406, { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned", details: `${data.length} rows`, hint: null });
        return json(200, data[0], extra);
      }
      if (req.method === "HEAD") return new Response(null, { status: 200, headers: extra });
      return json(200, data, extra);
    }
    const out = await handleWrite(req.method, m[2], url.searchParams, body, prefer);
    if (out === null) return new Response(null, { status: 201 });
    if (accept.includes("vnd.pgrst.object")) return json(201, out[0]);
    return json(201, out);
  } catch (e) {
    const msg = (e as Error).message;
    console.error("[demo]", req.method, url.pathname, msg);
    return json(400, { code: "P0001", message: msg, details: null, hint: null });
  }
}

/** fetch-Ersatz für die Supabase-Clients im Testmodus: Anfragen an die eingebaute Datenbank bleiben im Prozess. */
export const demoFetch: typeof fetch = async (input, init) => {
  const req = new Request(input instanceof Request ? input : String(input), init);
  return handleDemoRequest(req);
};
