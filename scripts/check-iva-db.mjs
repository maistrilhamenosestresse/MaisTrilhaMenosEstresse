import { readFile } from "node:fs/promises";
import pg from "pg";
import { createClient } from "@supabase/supabase-js";

for (const line of (await readFile(".env.local", "utf8")).split(/\r?\n/)) {
  const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
  if (!match || process.env[match[1]]) continue;
  process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, "");
}
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL ausente");
const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
try {
  await client.connect();
  const columns = await client.query("select column_name from information_schema.columns where table_schema='public' and table_name='iva_pending_questions' order by ordinal_position");
  const claim = await client.query("select count(*)::int as count from pg_proc where proname='claim_due_iva_questions'");
  const required = ["intent", "confidence", "context_json", "resolved_by", "resolution_message_id", "claimed_at"];
  const available = columns.rows.map((row) => row.column_name);
  const missing = required.filter((column) => !available.includes(column));
  const result = { ok: columns.rowCount > 0 && missing.length === 0 && claim.rows[0]?.count === 1, table: columns.rowCount > 0, missingColumns: missing, atomicClaimFunction: claim.rows[0]?.count === 1 };
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const restCheck = await supabase.from("iva_pending_questions").select("id", { head: true, count: "exact" }).limit(1);
  const adminCheck = await supabase.from("iva_admin_identities").select("id", { count: "exact", head: true }).eq("active", true);
  result.postgrestSchemaCache = !restCheck.error;
  result.activeAdminIdentities = adminCheck.count || 0;
  result.adminIdentityTable = !adminCheck.error;
  result.ok = result.ok && result.postgrestSchemaCache && result.adminIdentityTable && result.activeAdminIdentities > 0;
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  if (!result.ok) process.exitCode = 1;
} finally {
  await client.end().catch(() => undefined);
}
