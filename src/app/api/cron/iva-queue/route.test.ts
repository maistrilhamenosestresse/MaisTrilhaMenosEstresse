import { afterEach, describe, expect, it, vi } from "vitest";
const { processOneIvaJob, processOneIvaOutbox } = vi.hoisted(() => ({
  processOneIvaJob: vi.fn(async (handle?: (task: { id: string; kind: string; payload: Record<string, unknown> }) => Promise<void>) => { void handle; return "idle"; }),
  processOneIvaOutbox: vi.fn(async () => "idle"),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/iva/queue", () => ({ processOneIvaJob, processOneIvaOutbox }));
vi.mock("@/lib/server/iva/queue-routing", () => ({ isIvaQueueEnabled: () => process.env.IVA_PERSISTENT_QUEUE_ENABLED === "true", signQueuedPayload: () => "sha256=test" }));
vi.mock("@/lib/whatsapp", () => ({ sendWhatsAppTextWithReceipt: vi.fn() }));
vi.mock("@/lib/server/whatsapp-conversations", () => ({ recordWhatsAppConversationMessage: vi.fn() }));
import { GET } from "./route";

const originalQueue = process.env.IVA_PERSISTENT_QUEUE_ENABLED;
const originalCron = process.env.CRON_SECRET;
afterEach(() => {
  if (originalQueue === undefined) delete process.env.IVA_PERSISTENT_QUEUE_ENABLED; else process.env.IVA_PERSISTENT_QUEUE_ENABLED = originalQueue;
  if (originalCron === undefined) delete process.env.CRON_SECRET; else process.env.CRON_SECRET = originalCron;
  processOneIvaJob.mockClear(); processOneIvaOutbox.mockClear();
});
describe("cron isolado da IVa", () => {
  it("nega chamadas sem autenticação", async () => {
    process.env.CRON_SECRET = "test-secret"; process.env.IVA_PERSISTENT_QUEUE_ENABLED = "true";
    const response = await GET(new Request("http://localhost/api/cron/iva-queue"));
    expect(response.status).toBe(401);
    expect(processOneIvaJob).not.toHaveBeenCalled();
  });
  it("não acessa fila com flag desligada", async () => {
    process.env.CRON_SECRET = "test-secret"; process.env.IVA_PERSISTENT_QUEUE_ENABLED = "false";
    const response = await GET(new Request("http://localhost/api/cron/iva-queue", { headers: { authorization: "Bearer test-secret" } }));
    expect(await response.json()).toMatchObject({ disabled: true });
    expect(processOneIvaJob).not.toHaveBeenCalled();
  });
  it("processa uma tarefa e uma saída autenticadas", async () => {
    process.env.CRON_SECRET = "test-secret"; process.env.IVA_PERSISTENT_QUEUE_ENABLED = "true";
    const response = await GET(new Request("http://localhost/api/cron/iva-queue", { headers: { authorization: "Bearer test-secret" } }));
    expect(await response.json()).toMatchObject({ job: "idle", outbox: "idle" });
    expect(processOneIvaJob).toHaveBeenCalledOnce();
    expect(processOneIvaOutbox).toHaveBeenCalledOnce();
  });
  it("reenvia job assinado ao webhook interno sem recursão de fila", async () => {
    process.env.CRON_SECRET = "test-secret"; process.env.IVA_PERSISTENT_QUEUE_ENABLED = "true";
    processOneIvaJob.mockImplementationOnce(async (handle) => {
      if (!handle) throw new Error("Handler ausente");
      await handle({ id: "job-1", kind: "inbound_message", payload: { event: "message.received", data: { from: "123@g.us", key: { id: "m1" } } } });
      return "completed";
    });
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response("{}", { status: 200 }));
    try {
      const response = await GET(new Request("http://127.0.0.1:3100/api/cron/iva-queue", { headers: { authorization: "Bearer test-secret" } }));
      expect((await response.json()).job).toBe("completed");
      expect(fetchMock).toHaveBeenCalledWith("http://127.0.0.1:3100/api/webhooks/wa-akg", expect.objectContaining({
        headers: expect.objectContaining({ "x-iva-queue-worker": "test-secret", "x-webhook-signature": "sha256=test" }),
      }));
    } finally { fetchMock.mockRestore(); }
  });
});
