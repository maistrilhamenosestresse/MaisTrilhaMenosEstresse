import { describe, expect, it } from "vitest";
import { shouldUsePrivateTrailSupervisor } from "./private-supervisor";
describe("roteamento privado de recomendação", () => {
  it("aceita variações privadas e rejeita grupo/comando administrativo", () => {
    expect(shouldUsePrivateTrailSupervisor("IVA, me recomenda uma trilha?", false)).toBe(true);
    expect(shouldUsePrivateTrailSupervisor("Quero uma trilha", false)).toBe(true);
    expect(shouldUsePrivateTrailSupervisor("Quero uma trilha", true)).toBe(false);
    expect(shouldUsePrivateTrailSupervisor("relatorio financeiro da trilha", false)).toBe(false);
    expect(shouldUsePrivateTrailSupervisor("Quais trilhas estão disponíveis na agenda? Me mostre as datas, valores e vagas.", false)).toBe(true);
    expect(shouldUsePrivateTrailSupervisor("Quero fazer uma trilha com cachoeira para duas pessoas. Me ajuda a escolher e comprar?", false)).toBe(true);
    expect(shouldUsePrivateTrailSupervisor("Como posso consultar minhas reservas e compras anteriores?", false)).toBe(true);
    expect(shouldUsePrivateTrailSupervisor("Como funciona meu XP, meu nível e meu link de indicação?", false)).toBe(true);
    expect(shouldUsePrivateTrailSupervisor("Gostei da Cachoeira do Tombador.", false)).toBe(true);
    expect(shouldUsePrivateTrailSupervisor("Essa primeira", false)).toBe(true);
    expect(shouldUsePrivateTrailSupervisor("Quanto fica para duas pessoas?", false)).toBe(true);
    expect(shouldUsePrivateTrailSupervisor("Como faço para comprar?", false)).toBe(true);
    expect(shouldUsePrivateTrailSupervisor("Qual a distância e onde fica?", false)).toBe(true);
    expect(shouldUsePrivateTrailSupervisor("E para três pessoas?", false)).toBe(true);
    expect(shouldUsePrivateTrailSupervisor("Minha esposa também", false)).toBe(true);
    expect(shouldUsePrivateTrailSupervisor("Me manda o link", false)).toBe(true);
  });
});
