import { readFile } from "node:fs/promises";
for (const line of (await readFile(".env.local", "utf8")).split(/\r?\n/)) {
  const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
  if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, "");
}
const base = "http://127.0.0.1:3100";
for (const path of ["/api/cron/whatsapp-conversations", "/api/cron/iva-queue"]) {
  try {
    const response = await fetch(`${base}${path}`, { headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` }, signal: AbortSignal.timeout(60_000) });
    const raw = await response.text();
    const body = (() => { try { return JSON.parse(raw); } catch { return {}; } })();
    const safe = body?.error ? { error: String(body.error).slice(0, 200) } : Object.keys(body).length ? body : { nonJson: raw.slice(0, 500) };
    process.stdout.write(`${path} HTTP ${response.status} ${JSON.stringify(safe)}\n`);
    if (!response.ok) process.exitCode = 1;
  } catch (error) { process.stderr.write(`${path} ${error instanceof Error ? error.message : "falha"}\n`); process.exitCode = 1; }
}
