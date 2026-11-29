import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const { findSellableTrail, listOwnInterests, recordInboundInterest } = vi.hoisted(() => ({
  findSellableTrail: vi.fn(async () => ({ id: "agenda-1", price: 100, available: 2 })), listOwnInterests: vi.fn(async () => []), recordInboundInterest: vi.fn(async () => "lead-1") }));
vi.mock("./commercial", () => ({ findSellableTrail, listOwnInterests, recordInboundInterest }));
vi.mock("./commercial-agent-data", () => ({ ownPostSaleReservations: vi.fn(async () => []), ownLoyaltySnapshot: vi.fn(async () => ({ points: 2 })), ownReferralCode: vi.fn(async () => "ABC") }));
import { callIvaCommercialTool } from "./commercial-mcp";
describe("núcleo MCP comercial", () => {
  it("usa a identidade do transporte e não aceita operações pessoais em grupo", async () => {
    await callIvaCommercialTool({ verifiedActorJid: "alice@s.whatsapp.net", privateChannel: true },
      { name: "commercial.record_interest", arguments: { agendaId: "11111111-1111-1111-1111-111111111111", actorJid: "bob@s.whatsapp.net", followupConsent: true } });
    expect(recordInboundInterest).toHaveBeenCalledWith("alice@s.whatsapp.net", "11111111-1111-1111-1111-111111111111", true);
    await expect(callIvaCommercialTool({ verifiedActorJid: "alice@s.whatsapp.net", privateChannel: false },
      { name: "commercial.my_loyalty", arguments: {} })).rejects.toThrow("privado");
  });
  it("consulta preço e vaga somente pela ferramenta real", async () => {
    const result = await callIvaCommercialTool({ verifiedActorJid: "alice@s.whatsapp.net", privateChannel: true },
      { name: "commercial.find_trail", arguments: { query: "Serra" } });
    expect(result).toMatchObject({ price: 100, available: 2 });
    expect(findSellableTrail).toHaveBeenCalledWith("Serra");
  });
});
