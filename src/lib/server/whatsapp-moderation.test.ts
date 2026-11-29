import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { moderateVisionResult, moderateWhatsAppText } from "./whatsapp-moderation";

describe("WhatsApp moderation output", () => {
  it("returns readable phrases instead of internal lexicon IDs", () => {
    const result = moderateWhatsAppText("vou te matar");

    expect(result.severity).toBe(3);
    expect(result.matched).toContain("vou te matar");
    expect(result.matched.some((match) => /^L\d{6}$/i.test(match))).toBe(false);
    expect(result.needsHumanReview).toBe(true);
    expect(result.autoRestrictRecommended).toBe(false);
  });

  it("does not treat a quoted or figurative phrase as a direct threat", () => {
    const result = moderateWhatsAppText("Nivea queria me matar kkkkk");

    expect(result.severity).toBe(0);
    expect(result.autoRestrictRecommended).toBe(false);
  });

  it("escalates an immediate direct threat without locking from a keyword alone", () => {
    const result = moderateWhatsAppText("vou te matar hoje com uma arma");

    expect(result.severity).toBe(4);
    expect(result.imminentRisk).toBe(true);
    expect(result.autoRestrictRecommended).toBe(true);
  });

  it("only recommends a media restriction with explicit policy and high confidence", () => {
    process.env.WHATSAPP_AUTO_LOCK_ON_MEDIA = "true";
    const result = moderateVisionResult({ description: "Mídia sinalizada", paymentConfirmed: false, safety: { status: "high_risk", categories: ["sexual_content"], confidence: 0.92, requiresHumanReview: true, urgentEscalation: false } });

    expect(result.autoRestrictRecommended).toBe(true);
  });

  it("does not accuse a participant when visual analysis was unavailable", () => {
    const result = moderateVisionResult({ description: "Mídia não analisada", paymentConfirmed: false, safety: { status: "unavailable", categories: [], confidence: 0, requiresHumanReview: true, urgentEscalation: false } });
    expect(result.flagged).toBe(false);
    expect(result.autoRestrictRecommended).toBe(false);
    expect(result.needsHumanReview).toBe(true);
  });

  it("keeps an alleged hate symbol for human review without automatic punishment", () => {
    process.env.WHATSAPP_AUTO_LOCK_ON_MEDIA = "true";
    const result = moderateVisionResult({ description: "Símbolo visual ambíguo", paymentConfirmed: false, safety: { status: "critical", categories: ["hate_symbols"], confidence: 0.99, requiresHumanReview: true, urgentEscalation: false } });
    expect(result.flagged).toBe(true);
    expect(result.needsHumanReview).toBe(true);
    expect(result.autoRestrictRecommended).toBe(false);
  });
});
