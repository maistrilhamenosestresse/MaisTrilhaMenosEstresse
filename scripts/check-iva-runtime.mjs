import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

for (const line of (await readFile(".env.local", "utf8")).split(/\r?\n/)) {
  const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
  if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, "");
}
const result = { services: {}, schema: {} };
try {
  const base = process.env.WA_AKG_API_URL?.replace(/\/$/, "");
  const session = process.env.WA_AKG_SESSION_ID;
  if (!base || !session || !process.env.WA_AKG_API_KEY) throw new Error("WA-AKG incompleto");
  const response = await fetch(`${base}/api/sessions/${encodeURIComponent(session)}`, {
    headers: { "X-API-Key": process.env.WA_AKG_API_KEY }, signal: AbortSignal.timeout(5_000),
  });
  const body = await response.json().catch(() => ({}));
  result.services.waAkg = { http: response.status, status: body?.data?.status || null, hasInstance: Boolean(body?.data?.hasInstance) };
  const webhookResponse = await fetch(`${base}/api/webhooks/${encodeURIComponent(session)}`, {
    headers: { "X-API-Key": process.env.WA_AKG_API_KEY }, signal: AbortSignal.timeout(5_000),
  });
  const webhookBody = await webhookResponse.json().catch(() => ({}));
  result.services.webhooks = Array.isArray(webhookBody?.data) ? webhookBody.data.map((item) => ({
    active: item.isActive === true, events: Array.isArray(item.events) ? item.events : [],
    target: (() => { try { const url = new URL(item.url); return `${url.origin}${url.pathname}`; } catch { return "invalid"; } })(),
  })) : [];
} catch (error) { result.services.waAkg = { error: error instanceof Error ? error.message : "indisponível" }; }

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (url && key) {
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  for (const table of ["iva_jobs", "iva_outbox", "iva_memories", "iva_memory_consents", "iva_commercial_leads", "iva_group_policies",
    "iva_outbox_reviews", "iva_editorial_drafts", "iva_media_jobs", "iva_admin_identities", "iva_commercial_consents",
    "iva_sales_campaigns", "iva_sales_campaign_audience", "iva_whatsapp_admin_grants", "iva_whatsapp_admin_sessions",
    "iva_commercial_group_selection", "whatsapp_conversations", "client_contracts", "infinitepay_checkouts", "agendas", "reservas", "clients"]) {
    const query = await db.from(table).select("*", { head: true, count: "exact" }).limit(1);
    result.schema[table] = query.error ? { ready: false, code: query.error.code } : { ready: true, count: query.count };
  }
} else result.services.supabase = { error: "configuração incompleta" };
process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
if (result.services.waAkg?.status !== "CONNECTED" || Object.values(result.schema).some((entry) => !entry.ready)) process.exitCode = 1;
