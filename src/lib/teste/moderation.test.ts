import { describe, expect, it } from "vitest";
import { assessModeration, findCandidates, moderationLexicon } from "./moderation";

describe("moderação contextual do WhatsApp", () => {
  it("gera um léxico grande e encontra candidatos", () => {
    expect(moderationLexicon.length).toBeGreaterThan(1000);
    expect(findCandidates("seu idiota").length).toBeGreaterThan(0);
  });

  it("não pune uso figurado", () => {
    const result = assessModeration("essa trilha foi boa pra caralho");
    expect(result.severity).toBe(0);
  });

  it("identifica ameaça direta como risco alto", () => {
    const result = assessModeration("vou te matar amanhã na trilha");
    expect(result.severity).toBe(4);
    expect(result.imminentRisk).toBe(true);
  });

  it("trata citação de ameaça como revisão, não punição do denunciante", () => {
    const result = assessModeration("ele disse que ia me matar");
    expect(result.isQuoted).toBe(true);
    expect(result.needsHumanReview).toBe(true);
    expect(result.severity).toBe(0);
  });

  it("não classifica gíria regional sozinha como agressão", () => {
    const result = assessModeration("uai, cê tá doido kkk");
    expect(result.severity).toBe(0);
  });
});
