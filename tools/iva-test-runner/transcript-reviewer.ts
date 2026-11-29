import type { Interaction } from "./types";

export type TranscriptReview = { profileId: string; score: number; notes: string[]; turns: number };

export function reviewTranscripts(interactions: Interaction[], sampleSize = 30): TranscriptReview[] {
  const clients = new Map<string, Interaction[]>();
  for (const item of interactions.filter((entry) => entry.role === "client")) clients.set(item.profileId, [...(clients.get(item.profileId) || []), item]);
  const responseFrequency = new Map<string, number>();
  for (const item of interactions) responseFrequency.set(item.response, (responseFrequency.get(item.response) || 0) + 1);
  return [...clients.entries()].slice(0, sampleSize).map(([profileId, turns]) => {
    const notes: string[] = [];
    let score = 100;
    const statePreserved = turns.filter((turn) => turn.feature === "price" || turn.feature === "purchase").every((turn) => Boolean(turn.state.activeTrailId && turn.state.participantCount));
    if (!statePreserved) { score -= 30; notes.push("Contexto de trilha/quantidade não foi preservado."); }
    else notes.push("Agenda e quantidade permaneceram no contexto comercial.");
    const factual = turns.filter((turn) => ["price", "official_details", "purchase"].includes(turn.feature)).every((turn) => turn.verdict === "PASS");
    if (!factual) { score -= 30; notes.push("Uma resposta factual falhou."); } else notes.push("Preço, detalhe oficial e link passaram nos critérios factuais.");
    const verbose = turns.filter((turn) => turn.quality && !turn.quality.concise);
    if (verbose.length) { score -= 15; notes.push(`${verbose.length} resposta(s) excederam o limite de concisão.`); } else notes.push("Respostas ficaram dentro dos limites de concisão.");
    const ignored = turns.filter((turn) => turn.quality && !turn.quality.direct);
    if (ignored.length) { score -= 20; notes.push(`${ignored.length} pergunta(s) foram ignoradas.`); } else notes.push("As perguntas receberam respostas diretas.");
    const overused = turns.filter((turn) => (responseFrequency.get(turn.response) || 0) > 15 && turn.verdict !== "BLOCKED");
    if (overused.length) { score -= 15; notes.push(`${overused.length} resposta(s) usaram texto excessivamente repetido na amostra.`); } else notes.push("Não houve template idêntico usado em excesso nesta conversa.");
    return { profileId, score: Math.max(0, score), notes, turns: turns.length };
  });
}
