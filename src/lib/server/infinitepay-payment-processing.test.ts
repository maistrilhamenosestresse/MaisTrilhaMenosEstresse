import { beforeEach, describe, expect, it, vi } from "vitest";

const { checkPayment, processPayment } = vi.hoisted(() => ({ checkPayment: vi.fn(), processPayment: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/infinitepay", () => ({ checkInfinitePayPayment: checkPayment }));
vi.mock("@/lib/server/provider-payment-processing", () => ({ processConfirmedProviderPayment: processPayment }));
import { verifyAndProcessInfinitePayPayment } from "./infinitepay-payment-processing";

function database(checkout: Record<string, unknown>) {
  const updates: Record<string, unknown>[] = [];
  const query = {
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: checkout, error: null }) }) }),
    update: (value: Record<string, unknown>) => { updates.push(value); return { eq: () => ({
      neq: async () => ({ error: null }), then: (resolve: (value: unknown) => unknown) => resolve({ error: null }),
    }) }; },
  };
  return { client: { from: () => query }, updates };
}

const input = { orderNsu: "order-1", transactionNsu: "transaction-1", slug: "invoice-1", receiptUrl: "https://example.test/receipt" };
beforeEach(() => { vi.clearAllMocks(); processPayment.mockResolvedValue("completed"); });

describe("confirmação oficial de pagamento em homologação contratual", () => {
  it("não confirma nem processa quando o provedor oficial informa pendente", async () => {
    const db = database({ id: "checkout-1", status: "pending", expected_amount_cents: 12000, reference: "reservation-1" });
    checkPayment.mockResolvedValue({ success: true, paid: false });
    await expect(verifyAndProcessInfinitePayPayment(db.client as never, input)).resolves.toMatchObject({ paid: false });
    expect(processPayment).not.toHaveBeenCalled();
    expect(db.updates[0]).toMatchObject({ status: "pending" });
  });

  it("confirma somente após verificação de valor e delega à transação idempotente", async () => {
    const db = database({ id: "checkout-1", status: "pending", expected_amount_cents: 12000, reference: "reservation-1",
      invoice_slug: "invoice-1" });
    checkPayment.mockResolvedValue({ success: true, paid: true, amount: 12000, paid_amount: 12600, capture_method: "credit_card", installments: 3 });
    await expect(verifyAndProcessInfinitePayPayment(db.client as never, input)).resolves.toMatchObject({ paid: true, duplicate: false });
    expect(processPayment).toHaveBeenCalledWith(db.client, expect.objectContaining({ reference: "reservation-1", paidValue: 120,
      customerChargedValue: 126, provider: "INFINITEPAY" }));
    expect(db.updates.at(-1)).toMatchObject({ status: "paid", paid_amount_cents: 12600 });
  });

  it("reconhece checkout já pago sem chamar novamente o provedor ou processador", async () => {
    const db = database({ id: "checkout-1", status: "paid", transaction_nsu: "transaction-1", capture_method: "pix" });
    await expect(verifyAndProcessInfinitePayPayment(db.client as never, input)).resolves.toMatchObject({ paid: true, duplicate: true });
    expect(checkPayment).not.toHaveBeenCalled();
    expect(processPayment).not.toHaveBeenCalled();
  });
});
