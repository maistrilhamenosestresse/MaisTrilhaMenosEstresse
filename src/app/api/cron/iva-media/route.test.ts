import { afterEach, describe, expect, it, vi } from "vitest";
const { processOneMediaJob } = vi.hoisted(() => ({ processOneMediaJob: vi.fn(async () => "disabled") }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/iva/media-pipeline", () => ({ processOneMediaJob }));
import { GET } from "./route";
const prior = process.env.CRON_SECRET;
afterEach(() => { if (prior === undefined) delete process.env.CRON_SECRET; else process.env.CRON_SECRET = prior; processOneMediaJob.mockClear(); });
describe("worker audiovisual separado", () => {
  it("nega chamada sem segredo", async () => {
    process.env.CRON_SECRET = "test";
    expect((await GET(new Request("http://localhost/api/cron/iva-media"))).status).toBe(401);
    expect(processOneMediaJob).not.toHaveBeenCalled();
  });
  it("executa uma tarefa autenticada mantendo flags no processador", async () => {
    process.env.CRON_SECRET = "test";
    const response = await GET(new Request("http://localhost/api/cron/iva-media", { headers: { authorization: "Bearer test" } }));
    expect(await response.json()).toMatchObject({ result: "disabled" });
    expect(processOneMediaJob).toHaveBeenCalledOnce();
  });
});
