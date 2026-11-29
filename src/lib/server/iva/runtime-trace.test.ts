import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { ivaCorrelationId, traceIvaRuntime } from "./runtime-trace";

describe("runtime trace da IVa", () => {
  it("gera correlação estável sem expor a chave de entrega", () => {
    const key = "grupo@g.us:mensagem-secreta";
    const id = ivaCorrelationId(key);
    expect(id).toBe(ivaCorrelationId(key));
    expect(id).toHaveLength(16);
    expect(id).not.toContain("grupo");
  });

  it("registra somente metadados operacionais", () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => undefined);
    const event = traceIvaRuntime({ correlationId: "abc", handler: "supervisor", result: "handled", startedAt: performance.now() });
    expect(event).toMatchObject({ component: "iva_webhook", correlationId: "abc", handler: "supervisor", result: "handled" });
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });
});
