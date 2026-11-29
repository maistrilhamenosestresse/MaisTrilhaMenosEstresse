import { runIvaAgent, type IvaConversationContext } from "../../src/lib/server/iva/supervisor";
import { listUpcomingAgendas, agendaAvailability } from "../../src/lib/server/iva/tools/agendas";
import { evaluate, type CatalogExpectation } from "./evaluator";
import { clientConversation } from "./scenarios";
import type { Interaction, SyntheticProfile } from "./types";

export async function runSyntheticClient(profile: SyntheticProfile): Promise<Interaction[]> {
  let context: IvaConversationContext = {};
  const transcript: Interaction[] = [];
  // Independent real read: select a currently sellable adventure, not a historic hard-coded fixture.
  const upcoming = await listUpcomingAgendas(20);
  const candidate = upcoming.find(a => /cachoeira/i.test(a.title) && a.price != null && a.price > 0);
  const availability = candidate ? await agendaAvailability(candidate.id, candidate.max_capacity) : null;
  const expectedCatalog: CatalogExpectation | undefined = candidate && availability?.available != null && availability.available >= profile.participants
    ? { id: candidate.id, title: candidate.title, price: Number(candidate.price), date: candidate.date, available: availability.available } : undefined;
  for (const [index, step] of clientConversation(profile, expectedCatalog?.title).entries()) {
    if (step.blocked || !expectedCatalog) {
      transcript.push({ scenarioId: `${profile.id}-${index + 1}`, profileId: profile.id, role: "client", feature: step.feature, message: step.message,
        response: step.blocked ? "Não executado: identidade sintética não existe no banco e nenhum pagamento pode ser consultado/criado." : "Não há aventura de cachoeira com preço e vagas suficientes na agenda atual.", handler: "safety_gate",
        tools: [], state: { ...context }, durationMs: 0, expected: step.expected, verdict: "BLOCKED", reason: step.blocked ? "exige identidade e checkout de homologação persistidos" : "pré-condição do catálogo real não atendida", executionMode: "safety_block" });
      continue;
    }
    const started = performance.now();
    try {
      // Visitors are NOT marked verified; no CRM writes or personal queries are allowed.
      const result = await runIvaAgent({ agent: "vendas", actorJid: profile.jid, text: step.message, verified: false,
        siteUrl: "https://www.maistrilhasmenosestresse.com", ...context });
      context = { ...context, ...(result.context || {}) };
      const evaluation = evaluate(step.feature, result.text, context as Record<string, unknown>, profile.participants, expectedCatalog);
      transcript.push({ scenarioId: `${profile.id}-${index + 1}`, profileId: profile.id, role: "client", feature: step.feature, message: step.message,
        response: result.text, handler: "iva.supervisor:vendas", tools: result.source?.split("+") || [], state: { ...context },
        durationMs: Math.round(performance.now() - started), expected: step.expected, executionMode: "real_read_only", ...evaluation });
    } catch (error) {
      transcript.push({ scenarioId: `${profile.id}-${index + 1}`, profileId: profile.id, role: "client", feature: step.feature, message: step.message,
        response: "", handler: "iva.supervisor:vendas", tools: [], state: { ...context }, durationMs: Math.round(performance.now() - started),
        expected: step.expected, verdict: "FAIL", reason: error instanceof Error ? error.message : "erro desconhecido", executionMode: "real_read_only" });
    }
  }
  return transcript;
}
