import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const insert = vi.fn();
vi.mock("@/lib/server/supabase-admin", () => ({ createSupabaseAdmin: () => ({ from: () => ({ insert }) }) }));
import { claimWaDelivery, verifyWaWebhookSignature, waDeliveryKey } from "./webhook-guard";

beforeEach(() => insert.mockReset());

describe("gate G0: webhook WA-AKG", () => {
  it("aceita somente HMAC do corpo exato e rejeita assinatura ausente ou alterada", () => {
    const raw = '{"event":"message.received"}';
    const signature = createHmac("sha256", "segredo-de-teste").update(raw).digest("hex");
    expect(verifyWaWebhookSignature(raw, `sha256=${signature}`, "segredo-de-teste")).toBe(true);
    expect(verifyWaWebhookSignature(`${raw} `, signature, "segredo-de-teste")).toBe(false);
    expect(verifyWaWebhookSignature(raw, null, "segredo-de-teste")).toBe(false);
    expect(verifyWaWebhookSignature(raw, signature, undefined)).toBe(false);
    expect(verifyWaWebhookSignature(raw, "sha256=inválida", "segredo-de-teste")).toBe(false);
  });
  it("usa o ID de mensagem e conversa, nunca um timestamp variável", () => {
    const a = waDeliveryKey("message.received", { from: "grupo@g.us", key: { id: "abc" } });
    expect(a).toMatch(/^[a-f0-9]{64}$/);
    expect(a).toBe(waDeliveryKey("message.received", { from: "grupo@g.us", key: { id: "abc" }, timestamp: Date.now() }));
    expect(a).not.toBe(waDeliveryKey("message.received", { from: "outro@g.us", key: { id: "abc" } }));
    expect(waDeliveryKey("message.received", { from: "grupo@g.us" })).toBeNull();
  });
  it("interrompe replay antes dos efeitos e falha fechado quando o banco cai", async () => {
    insert.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: { code: "23505" } }).mockResolvedValueOnce({ error: { code: "08006" } });
    expect(await claimWaDelivery("id-estável")).toBe("claimed");
    expect(await claimWaDelivery("id-estável")).toBe("replay");
    await expect(claimWaDelivery("novo-id")).rejects.toMatchObject({ code: "08006" });
  });
});
