import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));

function loadReadOnlyEnv() {
  const values = new Map(readFileSync(".env.local", "utf8").split(/\r?\n/).flatMap((line) => {
    const match = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line.trim());
    return match ? [[match[1], match[2].replace(/^['\"]|['\"]$/g, "")]] : [];
  }));
  for (const key of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]) if (!process.env[key] && values.get(key)) process.env[key] = values.get(key);
  process.env.IVA_COMMERCIAL_AGENTS_ENABLED = "false";
}

describe.skipIf(process.env.npm_lifecycle_event !== "iva:test-runner")("IVa Test Runner", () => {
  it("simula 50 clientes e gera relatórios sem efeitos externos", async () => {
    loadReadOnlyEnv();
    const { IVA_OWNER_JID, resolveIvaAdminIdentity, canIvaAdmin } = await import("../../src/lib/server/iva/admin-identity");
    const { hasPersistentWhatsAppAdminSession } = await import("../../src/lib/server/iva/whatsapp-admin-session");
    // Check the actual registered owner without creating grants or accessing customer data.
    expect(canIvaAdmin(await resolveIvaAdminIdentity(IVA_OWNER_JID), "finance")).toBe(true);
    expect(await resolveIvaAdminIdentity("559900000001@s.whatsapp.net", ["559900000001"])).toBeNull();
    expect(await resolveIvaAdminIdentity(IVA_OWNER_JID.replace("@s.whatsapp.net","@lid"))).toBeNull();
    expect(await hasPersistentWhatsAppAdminSession("559900000001@s.whatsapp.net","finance")).toBe(false);
    const { runIvaTestRunner } = await import("./orchestrator");
    const report = await runIvaTestRunner(50);
    expect(report.clients).toBe(50);
    expect(report.interactions).toBe(385);
    expect(report.totals.FAIL).toBe(0);
    expect(report.totals.PASS).toBe(335);
    expect(report.totals.BLOCKED).toBe(50);
  }, 300_000);
});
