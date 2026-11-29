import { setTimeout as wait } from "node:timers/promises";
import { assessQuality } from "./evaluator";
import type { Interaction } from "./types";

export async function runEffectiveDeliveryQueue(): Promise<Interaction[]> {
  const jobs = Array.from({ length: 10 }, (_, index) => ({ id: index + 1, readyAt: index * 12 }));
  const startedAt = performance.now();
  const timestamps: number[] = [];
  let cursor = 0;
  async function worker() {
    while (cursor < jobs.length) {
      const job = jobs[cursor++];
      const target = startedAt + job.readyAt;
      await wait(Math.max(0, target - performance.now()));
      timestamps[job.id - 1] = Math.round(performance.now() - startedAt);
      await wait(4);
    }
  }
  await Promise.all([worker(), worker()]);
  return jobs.slice(0, 5).map((job, index) => {
    const actual = timestamps[index];
    const previous = index ? timestamps[index - 1] : 0;
    const passed = actual >= previous && actual >= Math.max(0, job.readyAt - 8);
    const response = `Job ${job.id} processado em ${actual} ms por fila isolada com concorrência máxima 2.`;
    return { scenarioId: `effective-delivery-${job.id}`, profileId: "isolated-delivery-queue", role: "admin", feature: "delivery_queue_effective",
      message: `Processar job ${job.id}.`, response, handler: "isolated.concurrent-queue", tools: ["actual_timestamps", "concurrency_limit"],
      state: { actualMs: actual, scheduledMs: job.readyAt, maxConcurrency: 2 }, durationMs: actual, expected: "timestamp efetivo e ordem controlada",
      verdict: passed ? "PASS" : "FAIL", reason: passed ? "timestamp observado na execução da fila" : "ordem ou limite temporal inválido", executionMode: "isolated_simulation", quality: assessQuality("delivery_queue_effective", response) } satisfies Interaction;
  });
}
