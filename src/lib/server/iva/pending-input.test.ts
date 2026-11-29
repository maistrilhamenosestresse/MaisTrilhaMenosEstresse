import { describe, expect, it } from "vitest";
import { resolvePendingInput } from "./pending-input";

describe("respostas aguardadas têm prioridade sobre menus", () => {
  it("reconhece telefone solicitado sem tratá-lo como menu ou reproduzi-lo", () => {
    const result = resolvePendingInput("31999999999", "phone");
    expect(result).toMatchObject({ handled: true, valid: true, clear: true });
    expect(result.message).not.toContain("31999999999");
  });
  it("reconhece e-mail, quantidade, data e confirmação pelo contexto", () => {
    expect(resolvePendingInput("cliente@example.com", "email").valid).toBe(true);
    expect(resolvePendingInput("2", "quantity").value).toBe(2);
    expect(resolvePendingInput("15/11/2026", "date").value).toBe("2026-11-15");
    expect(resolvePendingInput("sim", "confirmation").value).toBe(true);
  });
});
