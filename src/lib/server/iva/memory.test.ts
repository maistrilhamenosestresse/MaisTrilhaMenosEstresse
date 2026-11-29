import { beforeEach, describe, expect, it, vi } from "vitest";
const rows = new Map<string, { client_id: string; whatsapp_jid: string; verified_at: string | null }>();
const consents = new Map<string, Record<string, boolean>>();
const memories: Array<Record<string, string>> = [];
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/assistant-crypto", () => ({ encryptAssistantContent: (s: string) => `encrypted:${s}`, decryptAssistantContent: (s: string) => s.replace(/^encrypted:/, "") }));
vi.mock("@/lib/server/supabase-admin", () => ({ createSupabaseAdmin: () => ({ from: (table: string) => {
  const filters: Record<string, unknown> = {};
  const query = {
    select: () => query, eq: (key: string, value: unknown) => { filters[key] = value; return query; },
    not: () => query, is: (key: string) => { filters[key] = null; return query; },
    order: () => query, limit: async () => ({ data: memories.filter((m) => Object.entries(filters).every(([k,v]) => (m[k] ?? null) === v)), error: null }),
    maybeSingle: async () => ({ data: table === "whatsapp_client_identities" ? rows.get(String(filters.whatsapp_jid)) || null : consents.get(String(filters.client_id)) || null, error: null }),
    upsert: async (value: Record<string, string>) => { if (table === "iva_memories") memories.push(value); else consents.set(value.client_id, value as unknown as Record<string, boolean>); return { error: null }; },
    delete: () => ({ eq: (key: string, value: string) => { filters[key] = value; return { eq: async (k: string, v: string) => { filters[k] = v; return { error: null }; }, then: (resolve: (x: unknown) => void) => resolve({ error: null }) }; } }),
  };
  return query;
} }) }));
import { listIvaMemories, putIvaMemory, resolveMemoryIdentity, setMemoryConsent } from "./memory";

const alice = "5531991112222@s.whatsapp.net";
const bob = "5531991112223@s.whatsapp.net";
beforeEach(() => {
  rows.clear(); consents.clear(); memories.length = 0;
  rows.set(alice, { client_id: "alice-id", whatsapp_jid: alice, verified_at: "2026-10-14" });
  rows.set(bob, { client_id: "bob-id", whatsapp_jid: bob, verified_at: "2026-10-14" });
});
describe("IVa Memory MCP", () => {
  it("recusa identidade não verificada e exige consentimento", async () => {
    expect(await resolveMemoryIdentity("nome-exibido")).toBeNull();
    await expect(putIvaMemory(alice, "preference", "ritmo", "leve")).rejects.toThrow("Consentimento");
    rows.get(alice)!.verified_at = null;
    await expect(putIvaMemory(alice, "preference", "ritmo", "leve")).rejects.toThrow("não verificada");
  });
  it("recupera apenas dados do próprio cliente e escopo", async () => {
    consents.set("alice-id", { preferences: true, service_history: false, commercial: false });
    consents.set("bob-id", { preferences: true, service_history: false, commercial: false });
    await putIvaMemory(alice, "preference", "ritmo", "leve");
    await putIvaMemory(bob, "preference", "ritmo", "forte");
    expect(await listIvaMemories(alice, "preference")).toMatchObject([{ key: "ritmo", value: "leve" }]);
    expect(await listIvaMemories(bob, "preference")).toMatchObject([{ key: "ritmo", value: "forte" }]);
    expect(memories[0].value_encrypted).not.toBe("leve");
  });
  it("consentimento de uma categoria não libera memória comercial", async () => {
    await setMemoryConsent(alice, "preference", true);
    await expect(putIvaMemory(alice, "commercial", "interesse", "destino")).rejects.toThrow("Consentimento");
  });
});
