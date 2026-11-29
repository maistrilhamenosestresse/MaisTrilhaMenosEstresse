import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

const script = path.resolve("scripts/verify-homologation-env.mjs");
const valid = `APP_ENV=homologation
NEXT_PUBLIC_SUPABASE_URL=https://homolog-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=test-only-service-role
DATABASE_URL=postgresql://test:test@127.0.0.1:5434/test
WA_AKG_API_URL=http://127.0.0.1:3001
WA_AKG_SESSION_ID=test-session
WA_AKG_WEBHOOK_SECRET=test-webhook-secret
WHATSAPP_HOMOLOGATION_GROUP_JID=120363000000000000@g.us
CRON_SECRET=test-cron-secret
IVA_MCP_AUTH_SECRET=test-mcp-secret
WHATSAPP_ALLOW_REAL_DELIVERY=false
IVA_MEMORY_ENABLED=false
PAYMENT_HOMOLOGATION_MODE=disabled`;

function verify(contents: string) {
  const directory = mkdtempSync(path.join(tmpdir(), "iva-homolog-"));
  const file = path.join(directory, ".env"); writeFileSync(file, contents, "utf8");
  return execFileSync(process.execPath, [script, file], { encoding: "utf8" });
}
describe("configuração segura de homologação", () => {
  it("aceita arquivo isolado sem fazer conexões externas", () => expect(verify(valid)).toContain("Nenhuma conexão externa"));
  it("rejeita produção, entrega real e feature experimental ligada", () => {
    const directory = mkdtempSync(path.join(tmpdir(), "iva-homolog-invalid-"));
    const file = path.join(directory, ".env");
    writeFileSync(file, valid.replace("homolog-project.supabase.co", "maistrilhasmenosestresse.com")
      .replace("WHATSAPP_ALLOW_REAL_DELIVERY=false", "WHATSAPP_ALLOW_REAL_DELIVERY=true") + "\nIVA_COMMERCIAL_AGENTS_ENABLED=true", "utf8");
    const result = spawnSync(process.execPath, [script, file], { encoding: "utf8" });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Endpoint de produção detectado");
  });
});
