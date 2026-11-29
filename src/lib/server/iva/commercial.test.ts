import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("./memory", () => ({ resolveMemoryIdentity: vi.fn(async (jid: string) => jid === "alice" ? { clientId: "alice-id" } : null) }));
vi.mock("@/lib/server/iva/tools/agendas", () => ({ findAgendaCandidates: vi.fn(async () => [{ id: "trail", title: "Serra", date: "2026-11-01", price: 120, max_capacity: 20, meeting_point: "Praça" }]), agendaAvailability: vi.fn(async () => ({ available: 3 })) }));
const from = vi.fn();
const rpc = vi.fn();
vi.mock("@/lib/server/supabase-admin", () => ({ createSupabaseAdmin: () => ({ from, rpc }) }));
import { findSellableTrail, recordInboundInterest } from "./commercial";

describe("IVa comercial", () => {
  it("lê preço e vagas existentes sem criar pagamento", async () => {
    expect(await findSellableTrail("Serra")).toMatchObject({ price: 120, available: 3 });
    expect(from).not.toHaveBeenCalled();
  });
  it("recusa interesse sem identidade verificada", async () => {
    await expect(recordInboundInterest("bob", "00000000-0000-0000-0000-000000000001")).rejects.toThrow("não verificada");
    expect(from).not.toHaveBeenCalled();
  });
  it("registra apenas lead inbound e sem follow-up por padrão", async () => {
    const agenda = { select: () => agenda, eq: () => agenda, maybeSingle: async () => ({ data: { id: "trail" }, error: null }) };
    from.mockImplementation(() => agenda);
    rpc.mockResolvedValue({ data: "lead", error: null });
    expect(await recordInboundInterest("alice", "00000000-0000-0000-0000-000000000001")).toBe("lead");
    expect(rpc).toHaveBeenCalledWith("iva_record_inbound_interest", expect.objectContaining({ p_client_id: "alice-id", p_followup: false }));
  });
});
