import type { Interaction, Verdict } from "./types";

function sentences(value: string) { return value.split(/(?<=[.!?])\s+|\n+/).map((item) => item.trim()).filter(Boolean); }

export function assessQuality(feature: string, response: string) {
  const normalized = response.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{Diacritic}/gu, "");
  const rows = sentences(response);
  const duplicates = rows.filter((item, index) => rows.findIndex((other) => other.toLocaleLowerCase("pt-BR") === item.toLocaleLowerCase("pt-BR")) !== index);
  const limits: Record<string, number> = { price: 260, selection: 420, official_details: 900, purchase: 520, agenda: 950 };
  const ignored = /entendi\. vou te ajudar|escolha uma opcao|consulte o menu|nao entendi bem/.test(normalized);
  const robotic = /posso te ajudar com isso.*oi! eu sou|qualquer duvida, estou (?:aqui|a disposicao)|use os comandos do bot/.test(normalized);
  const issues = [ignored && "pergunta ignorada", robotic && "frase robótica", duplicates.length > 0 && "frases repetidas", response.length > (limits[feature] || 700) && "resposta longa demais"].filter(Boolean) as string[];
  return { score: Math.max(0, 100 - issues.length * 25), direct: !ignored, concise: response.length <= (limits[feature] || 700), nonRepetitive: duplicates.length === 0, natural: !robotic, issues };
}

export type CatalogExpectation = { id: string; title: string; price: number; date: string; available: number };
export function evaluate(feature: string, response: string, state: Record<string, unknown>, participants: number, catalog?: CatalogExpectation): Pick<Interaction, "verdict" | "reason" | "quality"> {
  const money = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const checks: Record<string, () => [Verdict, string]> = {
    agenda: () => [catalog && response.includes(catalog.title) && response.includes(money(catalog.price)) && response.includes(new Date(catalog.date+"T12:00:00").toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"})) && response.includes(String(catalog.available)+" vaga") ? "PASS" : "FAIL", "deve listar aventura, preço, data e vagas conferidos independentemente na agenda real"],
    selection: () => [catalog && state.activeTrailId === catalog.id && response.toLocaleLowerCase("pt-BR").includes(catalog.title.toLocaleLowerCase("pt-BR")) ? "PASS" : "FAIL", "deve persistir agenda_id da aventura escolhida"],
    price: () => {
      if (!catalog) return ["FAIL", "preço de referência não disponível"];
      const total = catalog.price * participants;
      const formatted = money(total);
      return [response.includes(formatted) && !response.includes("Vagas disponíveis") && !response.includes("Descrição oficial") ? "PASS" : "FAIL", `esperado ${formatted} sem repetir ficha`];
    },
    official_details: () => [/(?:cadastro|descri[cç][aã]o oficial|registrado|conferi a agenda)/i.test(response) && !/valor por pessoa|vagas dispon[ií]veis|quer reservar|pr[oó]xima aventura/i.test(response) ? "PASS" : "FAIL", "detalhe deve vir do cadastro, responder diretamente e não incluir promoção"],
    purchase: () => [catalog && response.includes("/agenda/"+catalog.id) && /(?:reserva|pagamento).*s[oó].*confirmad/i.test(response) ? "PASS" : "FAIL", "deve fornecer link e ressalva financeira"],
  };
  const quality = assessQuality(feature, response);
  const [functionalVerdict, reason] = checks[feature]?.() || ["BLOCKED", "recurso externo ou identidade persistida não disponível no modo sintético"];
  const verdict = functionalVerdict === "PASS" && quality.issues.length ? "FAIL" : functionalVerdict;
  return { verdict, reason: verdict === "FAIL" && quality.issues.length ? `${reason}; ${quality.issues.join(", ")}` : reason, quality };
}
