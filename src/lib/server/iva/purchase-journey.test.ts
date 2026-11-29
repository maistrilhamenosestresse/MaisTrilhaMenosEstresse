import { describe, expect, it } from "vitest";
import { describePurchaseJourney } from "./purchase-journey";

const complete = { registered: true, profileComplete: true, responsibilitySigned: true, insuranceSigned: true, reservationStatus: "pendente", paymentStatus: "pending" };

describe("acompanhamento oficial da jornada de compra", () => {
  it("orienta cadastro, perfil, contratos e carrinho em sequência", () => {
    expect(describePurchaseJourney({ ...complete, registered: false }).stage).toBe("registration");
    expect(describePurchaseJourney({ ...complete, profileComplete: false }).stage).toBe("profile");
    expect(describePurchaseJourney({ ...complete, insuranceSigned: false }).text).toContain("autorização do seguro");
    expect(describePurchaseJourney({ ...complete, reservationStatus: null, paymentStatus: null }).stage).toBe("cart");
  });

  it("não transforma alegação do cliente em pagamento confirmado", () => {
    expect(describePurchaseJourney(complete)).toMatchObject({ stage: "checkout_pending" });
    expect(describePurchaseJourney(complete).text).toContain("validação oficial do provedor");
  });

  it("distingue erro, cancelamento e confirmação financeira", () => {
    expect(describePurchaseJourney({ ...complete, paymentStatus: "failed" }).stage).toBe("checkout_error");
    expect(describePurchaseJourney({ ...complete, reservationStatus: "cancelado" }).stage).toBe("cancelled");
    expect(describePurchaseJourney({ ...complete, reservationStatus: "pago", paymentStatus: "paid" }).stage).toBe("paid");
  });
});
