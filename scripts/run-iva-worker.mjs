import { readFile } from "node:fs/promises";

for (const line of (await readFile(".env.local", "utf8")).split(/\r?\n/)) {
  const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
  if (!match || process.env[match[1]]) continue;
  process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, "");
}
if (!process.env.CRON_SECRET) throw new Error("CRON_SECRET ausente");
const baseUrl = (process.env.IVA_WORKER_BASE_URL || "http://127.0.0.1:3100").replace(/\/$/, "");
const headers = { Authorization: `Bearer ${process.env.CRON_SECRET}` };
let queueRunning = false, maintenanceRunning = false;
async function queueTick() {
  if (queueRunning || process.env.IVA_PERSISTENT_QUEUE_ENABLED !== "true") return;
  queueRunning = true;
  try {
    for (let i = 0; i < 4; i++) {
      const response = await fetch(`${baseUrl}/api/cron/iva-queue`, {headers, signal: AbortSignal.timeout(85_000)});
      if (!response.ok) throw new Error(`Fila HTTP ${response.status}`);
      const result = await response.json();
      if (result.disabled || (result.job === "idle" && result.outbox === "idle")) break;
      console.log("[Nivi worker]", result.job, result.outbox);
    }
  } catch (error) { console.error("[Nivi queue]", error instanceof Error ? error.message : "falha"); }
  finally { queueRunning = false; }
}
async function maintenanceTick() {
  if (maintenanceRunning) return;
  maintenanceRunning = true;
  try {
    const r = await fetch(`${baseUrl}/api/cron/whatsapp-conversations`, {headers, signal: AbortSignal.timeout(25_000)});
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
  } catch (error) { console.error("[Nivi maintenance]", error instanceof Error ? error.message : "falha"); }
  finally { maintenanceRunning = false; }
}
console.log("[Nivi worker] Fila: 2 segundos; manutencao: 30 segundos.");
void queueTick(); void maintenanceTick();
const q = setInterval(queueTick, 2000), m = setInterval(maintenanceTick, 30000);
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => { clearInterval(q); clearInterval(m); process.exit(0); });
