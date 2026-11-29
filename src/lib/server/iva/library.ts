import intentsJson from "../../iva_biblioteca_v1/intents.json";
import glossaryJson from "../../iva_biblioteca_v1/glossary.json";
import policiesJson from "../../iva_biblioteca_v1/policies.json";

export type IvaDataSource = "public" | "knowledge" | "live" | "private" | "admin_private" | "external" | "escalate" | "urgent" | "deny";
export type IvaIntentDefinition = {
  intent: string;
  category: string;
  canonical_example: string;
  example_reply: string;
  data_source: IvaDataSource;
  requires_auth: boolean;
  admin_only: boolean;
  real_time: boolean;
  is_synthetic: boolean;
};
export type IvaIntentMatch = IvaIntentDefinition & { confidence: number; matchedBy: "rule" | "canonical" | "none" };

export const ivaIntents = intentsJson as IvaIntentDefinition[];
export const ivaGlossary = glossaryJson as Record<string, string[]>;
export const ivaPolicies = policiesJson;

const intentById = new Map(ivaIntents.map((intent) => [intent.intent, intent]));

export function normalizeIvaText(value: string) {
  return value.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/[^\p{L}\p{N}\s@?]/gu, " ").replace(/\s+/g, " ").trim();
}

function tokens(value: string) {
  const ignored = new Set(["a", "o", "as", "os", "de", "da", "do", "das", "dos", "e", "em", "um", "uma", "me", "meu", "minha", "por", "para", "nivi", "iva", "assistente"]);
  return new Set(normalizeIvaText(value).split(" ").filter((token) => token.length > 1 && !ignored.has(token)));
}

function fromRule(intentId: string, confidence = 0.96): IvaIntentMatch | null {
  const definition = intentById.get(intentId);
  return definition ? { ...definition, confidence, matchedBy: "rule" } : null;
}

const rules: Array<[RegExp, string]> = [
  [/\b(senha|token|chave|credencial)\b.*\b(admin|administrador|sistema)\b/, "fora_escopo"],
  [/\b(ameac|vou te matar|te matar|perigo imediato)\b/, "moderar_ameaca"],
  [/\b(ofend|insult|xing|assed)\b/, "moderar_insulto"],
  [/\b(quem e voce|quem e a nivi|quem e a iva|o que voce faz)\b/, "identidade_iva"],
  [/\b(proxima|proximas)\b.*\b(trilha|passeio|aventura)|\bqual.*proxima\b/, "agenda_proximas"],
  [/\b(quais|historico).*\b(trilhas.*(aconteceram|passadas)|passeios.*passados)\b/, "historico_trilhas"],
  [/\b(quem foi|lista de passageiros|lista da van|passageiros|participantes)\b/, "lista_passageiros"],
  [/\b(lista do seguro|lista para seguro)\b/, "lista_seguro"],
  [/\b(relatorio|resumo)\b.*\b(financeiro|lucro|prejuizo|receita)\b/, "relatorio_financeiro"],
  [/\b(relatorio|resumo)\b.*\b(reserva|inscric)\b/, "relatorio_reservas"],
  [/\b(quanto custa|qual o valor|preco|valor da trilha)\b/, "preco_trilha"],
  [/\b(tem|ainda existe|resta).*\b(vaga|vagas)\b|\bdisponibilidade\b/, "vagas_trilha"],
  [/\b(ponto|local|onde).*\b(embarque|encontro|van)\b|\bonde embarco\b/, "embarque_local"],
  [/\b(que horas|horario).*\b(sai|saida|van|embarque)\b/, "embarque_horario"],
  [/\b(que horas|quando).*\b(volta|retorno)\b/, "embarque_retorno"],
  [/\b(transporte|van|onibus)\b.*\b(inclus|tem|vai ter)\b/, "embarque_transporte"],
  [/\b(quantos? km|quilometragem|distancia)\b/, "trilha_distancia"],
  [/\b(dificuldade|puxada|dificil|facil|nivel da trilha)\b/, "trilha_dificuldade"],
  [/\b(quantas horas|duracao|quanto tempo)\b/, "trilha_duracao"],
  [/\b(o que|que).*\b(levar|equipamento|mochila)\b/, "trilha_equipamentos"],
  [/\b(meu pagamento|pagamento caiu|pagamento.*confirm)\b/, "pagamento_status"],
  [/\b(aceita|pagar|pagamento)\b.*\b(pix|cartao|boleto|parcel)\b/, "pagamento_formas"],
  [/\b(minha reserva|reserva.*confirm)\b/, "reserva_status"],
  [/\b(cancelar|cancelamento)\b.*\b(reserva|trilha|compra)\b/, "cancelamento"],
  [/\b(reembolso|estorno)\b/, "reembolso"],
  [/\b(meu link|link.*indic|afiliad)\b/, "afiliado_link"],
  [/\b(meu saldo|meus pontos|quanto.*(xp|pontos|cashback))\b/, "xp_saldo"],
  [/\b(meu nivel|qual.*nivel)\b/, "nivel"],
  [/\b(ranking|classificacao|colocacao)\b/, "ranking"],
  [/\b(obrigad|valeu|gratidao)\b/, "agradecimento"],
  [/\b(ate mais|tchau|era so isso|pode encerrar)\b/, "despedida"],
  [/^(oi|ola|oie|opa|bom dia|boa tarde|boa noite)\b/, "saudacao"],
];

export function classifyIvaIntent(text: string): IvaIntentMatch {
  const normalized = normalizeIvaText(text);
  for (const [pattern, intent] of rules) {
    if (pattern.test(normalized)) {
      const match = fromRule(intent);
      if (match) return match;
    }
  }

  const inputTokens = tokens(normalized);
  let best: IvaIntentDefinition | undefined;
  let bestScore = 0;
  for (const intent of ivaIntents) {
    const referenceTokens = tokens(intent.canonical_example);
    const overlap = [...inputTokens].filter((token) => referenceTokens.has(token)).length;
    const union = new Set([...inputTokens, ...referenceTokens]).size || 1;
    const score = overlap / union;
    if (score > bestScore) { best = intent; bestScore = score; }
  }
  if (best && bestScore >= 0.28) return { ...best, confidence: Math.min(0.89, 0.45 + bestScore), matchedBy: "canonical" };
  return {
    intent: "ajuda_geral", category: "atendimento", canonical_example: "Nivi, me ajuda",
    example_reply: "Claro! Me conta o que você precisa.", data_source: "public", requires_auth: false,
    admin_only: false, real_time: false, is_synthetic: true, confidence: 0.2, matchedBy: "none",
  };
}

export function isIvaInvocation(text: string) {
  const normalized = normalizeIvaText(text);
  const aliases = (ivaGlossary.invocacoes || [])
    .map(normalizeIvaText)
    .sort((a, b) => b.length - a.length)
    .map((alias) => alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`(?:^|\\b)(?:${aliases.join("|")})(?:\\b|$)`, "i").test(normalized) || /^(?:(?:ei|oi|ola)\s+)?ia(?:\b|[,.:])/.test(normalized);
}

export function mentionsIvaAdmin(text: string) {
  const normalized = normalizeIvaText(text);
  return (ivaGlossary.administradores_mencoes || []).some((name) => {
    const alias = normalizeIvaText(name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?:^|\\b)${alias}(?:\\b|$)`, "i").test(normalized);
  });
}

export function isSensitiveIvaIntent(match: Pick<IvaIntentMatch, "data_source" | "requires_auth" | "admin_only">) {
  return match.requires_auth || match.admin_only || match.data_source === "private" || match.data_source === "admin_private";
}
