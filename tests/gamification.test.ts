/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

import { describe, expect, it } from "vitest";
import { discountToPoints, getAdventureProgress, pointsToDiscount } from "../src/lib/gamification";

describe("gamificação", () => {
  it("converte pontos somente em desconto, sem criar saldo", () => {
    expect(pointsToDiscount(200)).toBe(1);
    expect(pointsToDiscount(399)).toBe(1.99);
    expect(discountToPoints(1.99)).toBe(398);
  });

  it("não permite valores negativos", () => {
    expect(pointsToDiscount(-100)).toBe(0);
    expect(discountToPoints(-20)).toBe(0);
  });

  it("calcula nível e progresso da experiência", () => {
    const progress = getAdventureProgress(750);
    expect(progress.current.name).toBe("Caminhante");
    expect(progress.next?.name).toBe("Explorador");
    expect(progress.remaining).toBe(750);
    expect(progress.progress).toBe(25);
  });
});
