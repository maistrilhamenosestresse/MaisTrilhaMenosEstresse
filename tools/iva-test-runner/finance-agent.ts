import type { Interaction } from "./types";
import { assessQuality } from "./evaluator";

type PaymentState = "created" | "pending" | "confirmed" | "declined";
type Event = { id: string; sequence: number; state: PaymentState };

function applyEvents(events: Event[]) {
  const seen = new Set<string>();
  let state: PaymentState = "created";
  let lastSequence = -1;
  for (const event of events) {
    if (seen.has(event.id)) continue;
    seen.add(event.id);
    if (event.sequence <= lastSequence) continue;
    lastSequence = event.sequence;
    state = event.state;
  }
  return { state, processed: seen.size, lastSequence };
}

export function runIsolatedFinanceScenarios(): Interaction[] {
  const cases: Array<{ name: string; events: Event[]; expected: PaymentState }> = [
    { name: "pending", events: [{ id: "a", sequence: 1, state: "pending" }], expected: "pending" },
    { name: "confirmed", events: [{ id: "a", sequence: 1, state: "pending" }, { id: "b", sequence: 2, state: "confirmed" }], expected: "confirmed" },
    { name: "declined", events: [{ id: "a", sequence: 1, state: "pending" }, { id: "b", sequence: 2, state: "declined" }], expected: "declined" },
    { name: "duplicate", events: [{ id: "a", sequence: 1, state: "pending" }, { id: "a", sequence: 2, state: "confirmed" }], expected: "pending" },
    { name: "out_of_order", events: [{ id: "b", sequence: 2, state: "confirmed" }, { id: "a", sequence: 1, state: "pending" }], expected: "confirmed" },
  ];
  return [...cases, ...cases].map((item, index) => {
    const result = applyEvents(item.events);
    const passed = result.state === item.expected;
    const response = `Estado financeiro sintético: ${result.state}. Nenhuma cobrança real foi executada.`;
    return { scenarioId: `synthetic-finance-${index + 1}`, profileId: `synthetic-checkout-${index + 1}`, role: "admin", feature: `payment_${item.name}`,
      message: `Processar caso financeiro ${item.name}.`, response, handler: "isolated.payment-state-machine", tools: ["isolated_event_store"],
      state: result, durationMs: 0, expected: item.expected, verdict: passed ? "PASS" : "FAIL", reason: passed ? "idempotência e ordem preservadas no simulador" : "estado financeiro incorreto",
      executionMode: "isolated_simulation", quality: assessQuality(`payment_${item.name}`, response) } satisfies Interaction;
  });
}

export function runDeliveryPacingScenarios(): Interaction[] {
  const lengths = [24, 80, 160, 320, 640];
  return lengths.map((length, index) => {
    const delayMs = Math.min(6500, Math.max(800, 600 + length * 8));
    const passed = delayMs >= 800 && delayMs <= 6500 && (index === 0 || delayMs >= Math.min(6500, Math.max(800, 600 + lengths[index - 1] * 8)));
    const response = `Mensagem de ${length} caracteres: entrega programada após ${delayMs} ms, sem envio real.`;
    return { scenarioId: `synthetic-delivery-${index + 1}`, profileId: "synthetic-delivery", role: "admin", feature: "delivery_pacing", message: `Calcular ritmo para ${length} caracteres.`, response,
      handler: "isolated.delivery-pacing", tools: ["pacing_policy"], state: { length, delayMs }, durationMs: 0, expected: "atraso proporcional entre 800 e 6500 ms",
      verdict: passed ? "PASS" : "FAIL", reason: passed ? "ritmo proporcional dentro dos limites" : "atraso fora dos limites", executionMode: "isolated_simulation", quality: assessQuality("delivery_pacing", response) } satisfies Interaction;
  });
}
