import { readFile } from "node:fs/promises";
import path from "node:path";

const file = path.resolve(process.argv[2] || ".env.homolog.local");
let text;
try { text = await readFile(file, "utf8"); } catch { fail(`Arquivo ausente: ${file}`); }
const env = Object.fromEntries(text.split(/\r?\n/).map((line) => line.trim()).filter((line) => line && !line.startsWith("#") && line.includes("="))
  .map((line) => { const at = line.indexOf("="); return [line.slice(0, at).trim(), line.slice(at + 1).trim()]; }));
const errors = [];
const warnings = [];
if (env.APP_ENV !== "homologation") errors.push("APP_ENV deve ser homologation");
for (const key of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "DATABASE_URL", "WA_AKG_API_URL", "WA_AKG_SESSION_ID",
  "WA_AKG_WEBHOOK_SECRET", "WHATSAPP_HOMOLOGATION_GROUP_JID", "CRON_SECRET", "IVA_MCP_AUTH_SECRET"]) {
  if (!env[key] || /REPLACE|SEU-PROJETO|^000000/.test(env[key])) errors.push(`${key} não configurada para homologação`);
}
if (/maistrilhasmenosestresse\.com/i.test(`${env.NEXT_PUBLIC_SUPABASE_URL || ""} ${env.WA_AKG_API_URL || ""}`))
  errors.push("Endpoint de produção detectado");
if (env.WHATSAPP_ALLOW_REAL_DELIVERY !== "false") errors.push("WHATSAPP_ALLOW_REAL_DELIVERY deve permanecer false na preparação");
for (const [key, value] of Object.entries(env)) if (/^IVA_.*_ENABLED$/.test(key) && value !== "false") errors.push(`${key} deve começar false`);
if (env.PAYMENT_HOMOLOGATION_MODE !== "disabled") warnings.push("Pagamento sandbox solicitado; exige autorização separada e credenciais próprias");
if (errors.length) fail(errors.join("\n- "));
process.stdout.write(`Ambiente de homologação estruturalmente separado. Nenhuma conexão externa foi executada.${warnings.length ? `\nAvisos:\n- ${warnings.join("\n- ")}` : ""}\n`);

function fail(message) { process.stderr.write(`Homologação não pronta:\n- ${message}\n`); process.exit(1); }

