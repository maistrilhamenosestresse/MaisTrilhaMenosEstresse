import { beforeEach, describe, expect, it, vi } from "vitest";
const { from, resolveMemoryIdentity } = vi.hoisted(() => ({
  from: vi.fn(), resolveMemoryIdentity: vi.fn(async (jid: string) => jid === "alice" ? { clientId: "alice-id" } : null),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/supabase-admin", () => ({ createSupabaseAdmin: () => ({ from }) }));
vi.mock("./memory", () => ({ resolveMemoryIdentity }));
import { ownLoyaltySnapshot, ownPostSaleReservations } from "./commercial-agent-data";

beforeEach(() => from.mockReset());
describe("dados privados dos agentes comerciais", () => {
  it("nega cliente sem identidade vinculada", async () => {
    await expect(ownPostSaleReservations("bob")).rejects.toThrow("não verificada");
    expect(from).not.toHaveBeenCalled();
  });
  it("filtra reservas pagas pelo próprio client_id", async () => {
    const query = { select: () => query, eq: vi.fn(() => query), order: () => query, limit: async () => ({ data: [{ id: "reserva-1" }], error: null }) };
    from.mockReturnValue(query);
    expect(await ownPostSaleReservations("alice")).toEqual([{ id: "reserva-1" }]);
    expect(query.eq).toHaveBeenCalledWith("client_id", "alice-id");
    expect(query.eq).toHaveBeenCalledWith("status_pagamento", "pago");
  });
  it("consulta pontos sem permitir ID do cliente nos argumentos", async () => {
    const query = { select: () => query, eq: vi.fn(() => query), maybeSingle: async () => ({ data: { pontos: 10, experiencia: 25 }, error: null }) };
    from.mockReturnValue(query);
    expect(await ownLoyaltySnapshot("alice")).toMatchObject({ points: 10, xp: 25 });
    expect(query.eq).toHaveBeenCalledWith("id", "alice-id");
  });
});
