import nextEnv from "@next/env";
import { createHmac } from "node:crypto";
nextEnv.loadEnvConfig(process.cwd(), true);
const e = process.env;
const base = e.WA_AKG_API_URL?.replace(/\/$/, "");
const session = e.WA_AKG_SESSION_ID;
const url = new URL(base);
console.log(JSON.stringify({ gatewayOrigin: url.origin, pathIsRoot: url.pathname === "/", sessionMatches: session === "MaisTrilhas2023" }));
const body = JSON.stringify({ event: "test", sessionId: session, data: {} });
const r = await fetch(base + "/api/sessions/" + encodeURIComponent(session), {
  headers: { "X-API-Key": e.WA_AKG_API_KEY || "" }, signal: AbortSignal.timeout(10000),
});
const j = await r.json().catch(() => ({}));
console.log(JSON.stringify({ apiStatus: r.status, invalidKey: j.error === "Invalid API key",
  sessionStatus: j.data?.status || null, keyConfigured: !!e.WA_AKG_API_KEY,
  hmacStrong: (e.WA_AKG_WEBHOOK_SECRET || "").trim().length >= 32 }));
for (const valid of [false, true]) {
  if (valid && !e.WA_AKG_WEBHOOK_SECRET) continue;
  const signature = valid ? createHmac("sha256", e.WA_AKG_WEBHOOK_SECRET).update(body).digest("hex") : "0".repeat(64);
  const q = await fetch("http://127.0.0.1:3100/api/webhooks/wa-akg", {
    method: "POST", headers: { "Content-Type": "application/json", "X-Webhook-Signature": "sha256=" + signature },
    body, redirect: "manual", signal: AbortSignal.timeout(15000),
  });
  console.log(JSON.stringify({ signature: valid ? "valid" : "invalid", http: q.status }));
}
