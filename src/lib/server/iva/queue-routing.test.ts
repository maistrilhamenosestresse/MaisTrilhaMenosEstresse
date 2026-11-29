import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { isTrustedQueueWorker, signQueuedPayload } from "./queue-routing";

const oldQueue = process.env.IVA_PERSISTENT_QUEUE_ENABLED;
const oldCron = process.env.CRON_SECRET;
const oldWebhook = process.env.WA_AKG_WEBHOOK_SECRET;
afterEach(() => {
  if (oldQueue === undefined) delete process.env.IVA_PERSISTENT_QUEUE_ENABLED; else process.env.IVA_PERSISTENT_QUEUE_ENABLED = oldQueue;
  if (oldCron === undefined) delete process.env.CRON_SECRET; else process.env.CRON_SECRET = oldCron;
  if (oldWebhook === undefined) delete process.env.WA_AKG_WEBHOOK_SECRET; else process.env.WA_AKG_WEBHOOK_SECRET = oldWebhook;
});
describe("worker da fila", () => {
  it("não aceita cabeçalho de worker quando desativado ou com segredo diferente", () => {
    process.env.IVA_PERSISTENT_QUEUE_ENABLED = "false"; process.env.CRON_SECRET = "cron-test-secret";
    expect(isTrustedQueueWorker("cron-test-secret")).toBe(false);
    process.env.IVA_PERSISTENT_QUEUE_ENABLED = "true";
    expect(isTrustedQueueWorker("outro-segredo")).toBe(false);
    expect(isTrustedQueueWorker("cron-test-secret")).toBe(true);
  });
  it("reassina o corpo exato do job para processamento interno", () => {
    process.env.WA_AKG_WEBHOOK_SECRET = "webhook-test-secret";
    const raw = '{"event":"message.received","data":{}}';
    expect(signQueuedPayload(raw)).toBe(`sha256=${createHmac("sha256", "webhook-test-secret").update(raw).digest("hex")}`);
  });
});
