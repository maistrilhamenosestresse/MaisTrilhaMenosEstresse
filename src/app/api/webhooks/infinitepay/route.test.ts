import { beforeEach, describe, expect, it, vi } from "vitest";

const { verifyPayment } = vi.hoisted(() => ({ verifyPayment: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/supabase-admin", () => ({ createSupabaseAdmin: () => ({ kind: "test-db" }) }));
vi.mock("@/lib/server/infinitepay-payment-processing", () => ({ verifyAndProcessInfinitePayPayment: verifyPayment }));
import { POST } from "./route";

function webhook(body: Record<string, unknown>) {
  return new Request("https://homolog.example.invalid/api/webhooks/infinitepay", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => vi.clearAllMocks());

describe("contrato do webhook financeiro oficial", () => {
  it("recusa identificadores ausentes sem consultar ou confirmar pagamento", async () => {
    const response = await POST(webhook({ amount: 14500 }));
    expect(response.status).toBe(400);
    expect(verifyPayment).not.toHaveBeenCalled();
  });

  it("encaminha identificadores válidos para verificação direta no provedor", async () => {
    verifyPayment.mockResolvedValue({ paid: false, duplicate: false });
    const response = await POST(webhook({ order_nsu: "order-1", transaction_nsu: "tx-1", invoice_slug: "invoice-1" }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ success: true, message: "Pagamento ainda não confirmado" });
    expect(verifyPayment).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ orderNsu: "order-1", transactionNsu: "tx-1", slug: "invoice-1" }));
  });

  it("não apresenta falha de verificação como pagamento concluído", async () => {
    verifyPayment.mockRejectedValue(new Error("provider unavailable"));
    const response = await POST(webhook({ order_nsu: "order-1", transaction_nsu: "tx-1", invoice_slug: "invoice-1" }));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ success: false });
  });
});
