import "server-only";
import { createHash } from "node:crypto";

export type IvaTraceResult = "started" | "handled" | "ignored" | "blocked" | "failed";

export function ivaCorrelationId(deliveryKey: string) {
  return createHash("sha256").update(deliveryKey).digest("hex").slice(0, 16);
}

export function traceIvaRuntime(input: {
  correlationId: string;
  handler: string;
  result: IvaTraceResult;
  startedAt?: number;
  errorCode?: string;
}) {
  const event = {
    component: "iva_webhook",
    correlationId: input.correlationId,
    handler: input.handler,
    result: input.result,
    durationMs: input.startedAt == null ? undefined : Math.max(0, Math.round(performance.now() - input.startedAt)),
    errorCode: input.errorCode,
  };
  console.info(JSON.stringify(event));
  return event;
}
