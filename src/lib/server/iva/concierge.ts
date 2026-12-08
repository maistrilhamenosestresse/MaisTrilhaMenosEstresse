import "server-only";
import { listUpcomingAgendas, agendaAvailability } from "@/lib/server/iva/tools/agendas";
import { extractTrailTag, onlyKnownMoney, trailFacts, type ConciergeTrail } from "./concierge-core";

export type ConciergeTurn = { r: "u" | "a"; t: string };
const SITE = "https://www.maistrilhasmenosestresse.com";

const RULES = `Você é a Nivi, atendente do Mais Trilha Menos Estresse (agência de trilhas e viagens de ecoturismo de BH/MG). Converse pelo WhatsApp como uma pessoa real: simples, calorosa, direta, frases curtas, no máximo 2 emojis.
Entenda gírias, abreviações, erros de digitação e jeito mineiro de falar (ex.: "trem", "uai", "vc", "qto", "fds", "trilha pesada/puxada" = difícil, "de boa/levinha" = fácil).

REGRAS FIRMES:
- Use SOMENTE os dados das TRILHAS abaixo. Nunca invente trilha, data, preço, desconto, vagas, horário, item incluso ou ponto de embarque.
- Não calcule totais nem parcelas; diga o valor por pessoa como está.
- Se algo não estiver nos dados, diga com naturalidade que vai confirmar com a equipe (não diga "não encontrei no sistema").
- Recomendação por dificuldade: olhe a dificuldade cadastrada E a descrição (distância, subidas, travessias, caverna, pico). Explique em 1 frase por que combina. Se a pessoa quer difícil e nenhuma é puxada, seja honesta e sugira a mais desafiadora.
- "O que está incluso": liste só o que a descrição diz que está incluso (transporte, hospedagem, seguro, guia, refeições...). Se não estiver claro, diga que confirma com a equipe.
- Embarque: liste os pontos cadastrados; se não tiver horário, diga que o horário é confirmado perto da data. Se houver mais de um ponto, pergunte "Você mora em qual região?" para indicar o mais perto.
- Não peça dados pessoais (CPF, e-mail, senha) e não fale de pagamento de reservas específicas.
- Não repita saudação nem se apresente de novo. Termine, quando fizer sentido, com UMA pergunta que leve a conversa adiante (ex.: quantas pessoas, se quer reservar).
- Se a resposta for sobre uma trilha específica, termine com a marca [[TRILHA:n]] (n = número da trilha abaixo). Caso contrário, não use marca.`;

export async function conciergeTrails(limit = 12): Promise<ConciergeTrail[]> {
  const rows = await listUpcomingAgendas(limit);
  return Promise.all(rows.map(async (a) => {
    const v = await agendaAvailability(a.id, a.max_capacity).catch(() => ({ available: null as number | null }));
    return { ...a, available: v.available ?? null };
  }));
}

export async function askConcierge(input: { text: string; trails: ConciergeTrail[]; activeId?: string; history?: ConciergeTurn[]; name?: string; focus?: string }) {
  const key = process.env.NVIDIA_API_KEY;
  if (!key || !input.trails.length || process.env.NIVI_CONCIERGE_ENABLED === "false") return null;
  const base = (process.env.NVIDIA_NIM_BASE_URL || "https://integrate.api.nvidia.com/v1").replace(/\/$/, "");
  const active = input.trails.findIndex((t) => t.id === input.activeId);
  const facts = input.trails.map((t, i) => trailFacts(t, i + 1)).join("\n\n");
  const ctx = [
    `Hoje: ${new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "2-digit", month: "long", year: "numeric" })}.`,
    input.name ? `Nome do cliente: ${input.name.split(/\s+/)[0].slice(0, 30)}.` : "",
    active >= 0 ? `A conversa está sobre a TRILHA ${active + 1} (${input.trails[active].title}). Perguntas sem nome de trilha se referem a ela.` : "",
    input.focus || "",
    `Agenda completa: ${SITE}/agenda`,
  ].filter(Boolean).join("\n");
  const history = (input.history || []).slice(-8).map((h) => ({ role: h.r === "u" ? "user" as const : "assistant" as const, content: h.t.slice(0, 600) }));
  try {
    const res = await fetch(base + "/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
      body: JSON.stringify({
        model: process.env.NIVI_CONCIERGE_MODEL || process.env.NVIDIA_NIM_MODEL || "openai/gpt-oss-20b",
        temperature: 0.5, max_tokens: 900, stream: false,
        messages: [
          { role: "system", content: RULES + "\n\n" + ctx + "\n\nTRILHAS (dados oficiais do sistema):\n\n" + facts },
          ...history,
          { role: "user", content: input.text.slice(0, 800) },
        ],
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) { console.error("[Nivi concierge] provider", res.status); return null; }
    const data = await res.json() as { choices?: Array<{ message?: { content?: string } }> };
    const raw = (data.choices?.[0]?.message?.content || "").trim();
    if (!raw) return null;
    const { text, index } = extractTrailTag(raw, input.trails.length);
    const allowed = input.trails.flatMap((t) => (t.price == null ? [] : [Number(t.price)]));
    // Safety net: drop the answer if it mentions a price that is not in the official data.
    if (!text || !onlyKnownMoney(text, allowed)) { console.warn("[Nivi concierge] resposta descartada (valor não oficial)"); return null; }
    const cleaned = text.replace(/https?:\/\/\S+/g, (u) => (u.startsWith(SITE) ? u : "")).slice(0, 1500);
    return { text: cleaned, trail: index != null ? input.trails[index] : null };
  } catch (error) {
    console.error("[Nivi concierge] indisponível", error instanceof Error ? error.name : "erro");
    return null;
  }
}

export function pushHistory(history: unknown, user: string, assistant: string): ConciergeTurn[] {
  const prev = Array.isArray(history) ? history.filter((h): h is ConciergeTurn => !!h && typeof h === "object" && ((h as ConciergeTurn).r === "u" || (h as ConciergeTurn).r === "a") && typeof (h as ConciergeTurn).t === "string") : [];
  return [...prev, { r: "u" as const, t: user.slice(0, 400) }, { r: "a" as const, t: assistant.slice(0, 600) }].slice(-8);
}
