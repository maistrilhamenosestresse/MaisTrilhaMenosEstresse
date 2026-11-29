import { describe, expect, it } from "vitest";
import { assessQuality, evaluate } from "./evaluator";
const catalog = { id: "agenda-1", title: "CACHOEIRA DO TOMBADOR", price: 145, date: "2026-10-18", available: 6 };

describe("avaliador de qualidade da IVa", () => {
  it("reprova fallback que ignora a pergunta mesmo contendo palavras esperadas", () => {
    const result = assessQuality("price", "Entendi. Vou te ajudar 😊 Escolha uma opção. Valor.");
    expect(result.direct).toBe(false);
    expect(result.issues).toContain("pergunta ignorada");
  });

  it("reprova resposta funcional quando ela é longa demais", () => {
    const response = `Para 2 pessoas em *CACHOEIRA DO TOMBADOR*, fica R$ 290,00. ${"Informação desnecessária. ".repeat(20)}`;
    const result = evaluate("price", response, { activeTrailId: "agenda-1" }, 2, catalog);
    expect(result.verdict).toBe("FAIL");
    expect(result.quality?.concise).toBe(false);
  });

  it("aprova resposta direta, precisa e curta", () => {
    const result = evaluate("price", "Para 2 pessoas em *CACHOEIRA DO TOMBADOR*, fica R$ 290,00. Quer o link?", { activeTrailId: "agenda-1" }, 2, catalog);
    expect(result.verdict).toBe("PASS");
    expect(result.quality?.score).toBe(100);
  });
});
