import { beforeEach, describe, expect, it, vi } from "vitest";
const upsert = vi.fn();
const rpc = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/assistant-crypto", () => ({ encryptAssistantContent: (s: string) => `encrypted:${s}`, decryptAssistantContent: (s: string) => s.replace(/^encrypted:/, "") }));
vi.mock("@/lib/server/supabase-admin", () => ({ createSupabaseAdmin: () => ({
  from: () => ({ upsert: (...args: unknown[]) => { upsert(...args); return { select: () => ({ maybeSingle: async () => upsert.mock.results.at(-1)?.value }) }; } }), rpc,
}) }));
import { claimIvaTask, enqueueIvaJob, enqueueIvaOutbox, finishIvaTask, processOneIvaJob, processOneIvaOutbox } from "./queue";

beforeEach(() => { upsert.mockReset(); rpc.mockReset(); });
describe("IVa fila e outbox", () => {
  it("deduplica job e outbox pela chave e não sobrescreve o existente", async () => {
    upsert.mockReturnValueOnce({ data: { id: "1" }, error: null }).mockReturnValueOnce({ data: null, error: null });
    expect(await enqueueIvaJob({ key: "wa:chat:message1", kind: "inbound_message", payload: {} })).toEqual({ inserted: true, id: "1" });
    expect(await enqueueIvaOutbox({ key: "wa:chat:message1:reply", channel: "whatsapp", target: "chat", payload: {} })).toEqual({ inserted: false, id: null });
    expect(upsert.mock.calls[0][1]).toMatchObject({ ignoreDuplicates: true });
    expect(upsert.mock.calls[1][1]).toMatchObject({ ignoreDuplicates: true });
  });
  it("não aceita chave efêmera ou destino vazio", async () => {
    await expect(enqueueIvaJob({ key: "abc", kind: "inbound_message", payload: {} })).rejects.toThrow();
    await expect(enqueueIvaOutbox({ key: "valid:key:123", channel: "whatsapp", target: "", payload: {} })).rejects.toThrow();
  });
  it("registra aceitação e rejeição sem confundir falha posterior ao envio", async () => {
    const task = { id: "1", idempotency_key: "valid:key:123", payload: { ciphertext: "encrypted:{}" }, leased_until: "2030-01-01T00:00:00Z", attempts: 1 };
    rpc.mockResolvedValueOnce({ data: task, error: null }).mockResolvedValueOnce({ data: true, error: null })
      .mockResolvedValueOnce({ data: task, error: null }).mockResolvedValueOnce({ data: true, error: null });
    expect(await processOneIvaOutbox(async () => ({ state: "accepted", providerMessageId: "wa-id-1" }))).toBe("accepted");
    expect(await processOneIvaOutbox(async () => ({ state: "rejected", reason: "HTTP 400" }))).toBe("rejected");
    expect(rpc.mock.calls[1][0]).toBe("iva_resolve_outbox");
    expect(rpc.mock.calls[1][1].p_provider_message_id).toBe("wa-id-1");
    expect(rpc.mock.calls[3][1].p_outcome).toBe("rejected");
  });
  it("trata timeout e falha no ack como entrega incerta, sem segundo envio", async () => {
    const task = { id: "1", idempotency_key: "valid:key:123", payload: { ciphertext: "encrypted:{}" }, leased_until: "2030-01-01T00:00:00Z", attempts: 1 };
    rpc.mockResolvedValueOnce({ data: task, error: null }).mockResolvedValueOnce({ data: true, error: null });
    const deliver = vi.fn(async () => { throw new Error("timeout"); });
    expect(await processOneIvaOutbox(deliver)).toBe("uncertain");
    expect(deliver).toHaveBeenCalledOnce();
    expect(rpc.mock.calls[1][1].p_outcome).toBe("uncertain");
    rpc.mockReset().mockResolvedValueOnce({ data: task, error: null }).mockResolvedValueOnce({ data: null, error: { message: "db down" } });
    await expect(processOneIvaOutbox(async () => ({ state: "accepted" }))).rejects.toThrow();
    expect(rpc).toHaveBeenCalledTimes(2); // Never re-classify an accepted send as retry.
  });
  it("rejeita finalização com lease antigo", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    await expect(finishIvaTask("job", { id: "1", idempotency_key: "valid:key:123", payload: {}, leased_until: "old", attempts: 1 })).rejects.toThrow("Lease expirado");
    expect(await claimIvaTask("job")).toBeNull();
  });
  it("simula mensagem de grupo na fila sem enviar nada externamente", async () => {
    const task = { id: "grupo-1", idempotency_key: "wa:grupo:msg1", kind: "inbound_message",
      payload: { ciphertext: 'encrypted:{"groupJid":"123@g.us","text":"Pergunta sobre trilha"}' },
      leased_until: "2030-01-01T00:00:00Z", attempts: 1 };
    rpc.mockResolvedValueOnce({ data: task, error: null }).mockResolvedValueOnce({ data: true, error: null });
    const handled = vi.fn(async () => {});
    expect(await processOneIvaJob(handled)).toBe("completed");
    expect(handled).toHaveBeenCalledWith(expect.objectContaining({ payload: { groupJid: "123@g.us", text: "Pergunta sobre trilha" } }));
  });
});
