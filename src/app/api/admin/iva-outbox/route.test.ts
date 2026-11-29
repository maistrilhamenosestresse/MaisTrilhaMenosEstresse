import { afterEach, describe, expect, it, vi } from "vitest";
const { requireAdminRequest, listUncertainOutbox, reviewUncertainOutbox } = vi.hoisted(() => ({
  requireAdminRequest: vi.fn(), listUncertainOutbox: vi.fn(), reviewUncertainOutbox: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/auth", () => ({ requireAdminRequest }));
vi.mock("@/lib/server/iva/outbox-review", () => ({ listUncertainOutbox, reviewUncertainOutbox }));
vi.mock("@/lib/server/request", () => ({ assertSameOrigin: () => null, readJsonBody: async (request: Request) => ({ data: await request.json() }) }));
import { GET, POST } from "./route";
const prior = process.env.IVA_OUTBOX_REVIEW_ENABLED;
afterEach(() => { if (prior === undefined) delete process.env.IVA_OUTBOX_REVIEW_ENABLED; else process.env.IVA_OUTBOX_REVIEW_ENABLED = prior;
  requireAdminRequest.mockReset(); listUncertainOutbox.mockReset(); reviewUncertainOutbox.mockReset(); });
describe("outbox administrativa", () => {
  it("nega acesso não autenticado antes de consultar", async () => {
    requireAdminRequest.mockResolvedValue({ response: new Response("unauthorized", { status: 401 }) });
    expect((await GET(new Request("http://localhost/api/admin/iva-outbox"))).status).toBe(401);
    expect(listUncertainOutbox).not.toHaveBeenCalled();
  });
  it("não toca a tabela com a flag desligada", async () => {
    requireAdminRequest.mockResolvedValue({ user: { id: "00000000-0000-0000-0000-000000000001" } });
    expect(await (await GET(new Request("http://localhost/api/admin/iva-outbox"))).json()).toMatchObject({ disabled: true });
    expect(listUncertainOutbox).not.toHaveBeenCalled();
  });
  it("registra revisão por admin sem função de reenvio", async () => {
    process.env.IVA_OUTBOX_REVIEW_ENABLED = "true";
    requireAdminRequest.mockResolvedValue({ user: { id: "00000000-0000-0000-0000-000000000001" } });
    reviewUncertainOutbox.mockResolvedValue(true);
    const response = await POST(new Request("http://localhost/api/admin/iva-outbox", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: "11111111-1111-1111-1111-111111111111", decision: "not_found", note: "Verificado no histórico" }) }));
    expect(response.status).toBe(200);
    expect(reviewUncertainOutbox).toHaveBeenCalledWith(expect.objectContaining({ decision: "not_found", reviewerId: "00000000-0000-0000-0000-000000000001" }));
  });
});
