import "server-only";
import { moderationLexicon as moderationPhrases, protectedContexts } from "./moderation-lexicon";
import { assessModeration, moderationLexicon as contextualLexicon } from "../teste/moderation";
import type { MediaSafety, VisionResult } from "./whatsapp-vision";

const contextualPhraseById = new Map(contextualLexicon.map((entry) => [entry.id, entry.phrase]));
const defaultTerms = ["pornografia", "porn", "nudez", "nude", "nudes", "sexo", "sexual", "assedio", "estupro", "violencia", "briga", "ameaca", "vou te matar", "te matar", "vou bater", "vou te agredir", "racista", "nazista", "merda", "porra", "caralho", "vai tomar no cu", "filho da puta", "idiota", "imbecil", "burro", "otario", "vtnc", "vsf", "pqp", "fdp", ...moderationPhrases];
const criticalThreats = ["vou te matar", "vou te dar um tiro", "vou te esfaquear", "voce vai morrer", "i ll kill you", "ill kill you", "i ll shoot you", "ill shoot you"];
const physicalThreats = ["vou te bater", "vou te pegar", "vou te quebrar", "vou te arrebentar", "sei onde voce mora", "vou atras de voce", "i m going to hurt you", "im going to hurt you", "you re dead", "youre dead"];
const normalize = (value: string) => value.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/[013457]/g, (char) => ({ "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t" }[char] || char)).replace(/(.)\1{2,}/g, "$1$1").replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\s+/g, " ").trim();
function containsTerm(text: string, term: string) { const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+"); return new RegExp(`(?:^|\\s)${escaped}(?=$|\\s)`, "i").test(text); }
function threatHasImmediacy(text: string) { return /\b(agora|hoje|ja|já|essa noite|aqui|ai|aí|endereco|endereço|arma|tiro|faca|faca|fuzil)\b/i.test(text); }
function isReportedOrFigurative(text: string) { return /\b(queria me matar|quase me matou|me matou de rir|morrer de rir|relatou|disse que|falou que|citou|denunciou|nao vou matar|não vou matar)\b/i.test(text); }

export type WhatsAppModeration = { flagged: boolean; severity: number; matched: string[]; confidence: number; needsHumanReview: boolean; rationale: string; quotedOrReported: boolean; imminentRisk: boolean; autoRestrictRecommended: boolean; media?: MediaSafety };

/**
 * Nivi 2 policy: a phrase alone is never enough to close a group. Direct threats
 * are escalated for human review; immediacy and corroboration are required for
 * a reversible automatic restriction.
 */
export function moderateWhatsAppText(text: string, configuredWords?: string | null): WhatsAppModeration {
  const words = [...defaultTerms, ...(configuredWords || "").split(/[,;\n]+/)].map((word) => normalize(word.trim())).filter((word) => word.length >= 3).filter((word, index, list) => list.indexOf(word) === index);
  const normalized = normalize(text); const contextual = assessModeration(text);
  const matched = [...new Set(words.filter((word) => containsTerm(normalized, word)))];
  const protectedPhrase = protectedContexts.some((term) => containsTerm(normalized, normalize(term))) || isReportedOrFigurative(normalized);
  const quotedOrReported = contextual.isQuoted || contextual.isReported || contextual.isNegated || protectedPhrase;
  const critical = criticalThreats.filter((term) => containsTerm(normalized, normalize(term)));
  const physical = physicalThreats.filter((term) => containsTerm(normalized, normalize(term)));
  const sexualOrViolent = matched.some((term) => /porn|nude|sexo|sexual|estupro|violencia/.test(term));
  const imminentRisk = !quotedOrReported && (contextual.imminentRisk || (critical.length > 0 && threatHasImmediacy(normalized)));
  let severity = 0;
  if (!quotedOrReported && critical.length) severity = imminentRisk ? 4 : 3;
  else if (!quotedOrReported && physical.length) severity = imminentRisk ? 3 : 2;
  else if (!quotedOrReported) severity = Math.max(contextual.severity, sexualOrViolent ? 2 : 0);
  const contextualMatches = contextual.matchedIds.map((id) => contextualPhraseById.get(id)).filter((phrase): phrase is string => Boolean(phrase));
  const needsHumanReview = severity >= 2 || contextual.needsHumanReview || (critical.length > 0 && !quotedOrReported);
  return {
    flagged: severity > 0 || needsHumanReview,
    severity,
    matched: [...new Set([...matched, ...critical.map(normalize), ...physical.map(normalize), ...contextualMatches])],
    confidence: severity >= 4 ? 0.88 : severity === 3 ? 0.82 : severity === 2 ? 0.75 : needsHumanReview ? 0.6 : 0.15,
    needsHumanReview,
    rationale: quotedOrReported ? "contexto citado, relatado, figurado ou negado" : contextual.rationale,
    quotedOrReported,
    imminentRisk,
    // An explicit policy setting may still be required by the webhook.
    autoRestrictRecommended: imminentRisk && severity >= 4 && !quotedOrReported,
  };
}

export function moderateVisionResult(vision: VisionResult | null): WhatsAppModeration {
  const safety = vision?.safety;
  if (!safety || safety.status === "safe" || safety.status === "unavailable") return { flagged: false, severity: 0, matched: [], confidence: safety?.confidence || 0, needsHumanReview: safety?.status === "unavailable", rationale: safety?.status === "unavailable" ? "analise de midia indisponivel" : "midia sem sinalizacao", quotedOrReported: false, imminentRisk: false, autoRestrictRecommended: false, media: safety };
  const severity = safety.status === "critical" ? 4 : safety.status === "high_risk" ? 3 : 2;
  const severeVisualCategory = safety.categories.some((category) => category === "adult_nudity" || category === "sexual_content" || category === "graphic_violence" || category === "weapons" || category === "self_harm");
  // Locking media is opt-in and needs a high-confidence visual signal.
  const autoRestrictRecommended = process.env.WHATSAPP_AUTO_LOCK_ON_MEDIA === "true" && severeVisualCategory && safety.confidence >= 0.9 && severity >= 3;
  return { flagged: true, severity, matched: safety.categories, confidence: safety.confidence, needsHumanReview: true, rationale: "midia sinalizada para revisao humana", quotedOrReported: false, imminentRisk: safety.urgentEscalation, autoRestrictRecommended, media: safety };
}

/** Kept as a compatibility wrapper for callers still passing a URL. */
export async function moderateWhatsAppImage(fileUrl: string) { void fileUrl; return { flagged: false, matched: [] as string[] }; }
