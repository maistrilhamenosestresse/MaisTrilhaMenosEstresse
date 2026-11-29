import { afterEach, describe, expect, it, vi } from "vitest";
const { upsert } = vi.hoisted(() => ({ upsert: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/supabase-admin", () => ({ createSupabaseAdmin: () => ({ from: () => ({ upsert: (...args: unknown[]) => {
  upsert(...args); return { select: () => ({ maybeSingle: async () => ({ data: { id: "job-1" }, error: null }) }) };
} }) }) }));
import { createMediaPlan, enqueueMediaJob, submitComfyWorkflow } from "./media-pipeline";
afterEach(() => { upsert.mockClear(); vi.unstubAllGlobals();
  for (const key of ["IVA_MEDIA_PIPELINE_ENABLED", "IVA_COMFYUI_ENABLED", "COMFYUI_API_URL", "COMFYUI_API_KEY"]) delete process.env[key]; });
describe("pipeline audiovisual isolado", () => {
  it("rotula mídia artificial e não inventa fatos", () => {
    const plan = createMediaPlan({ trailTitle: "Serra Azul", facts: ["Data: 20/11", "Valor oficial: R$ 100"],
      sourceMedia: [{ url: "https://example.com/frame.webp", provenance: "synthetic_labeled" }] });
    expect(plan.caption).toContain("geradas digitalmente");
    expect(plan.script).toContain("Valor oficial: R$ 100");
  });
  it("exige flag e aprovação por pessoa diferente antes de enfileirar", async () => {
    const plan = createMediaPlan({ trailTitle: "Serra", facts: ["Data confirmada"] });
    const base = { plan, workflow: { "1": { class_type: "WanVideo" } }, creatorId: "11111111-1111-1111-1111-111111111111", approverId: "22222222-2222-2222-2222-222222222222" };
    await expect(enqueueMediaJob(base)).rejects.toThrow("desativado");
    process.env.IVA_MEDIA_PIPELINE_ENABLED = "true";
    await expect(enqueueMediaJob({ ...base, approverId: base.creatorId })).rejects.toThrow("independente");
    expect(await enqueueMediaJob(base)).toEqual({ inserted: true, id: "job-1" });
  });
  it("submete ao contrato /prompt apenas com ComfyUI habilitado", async () => {
    process.env.IVA_COMFYUI_ENABLED = "true"; process.env.COMFYUI_API_URL = "http://127.0.0.1:8188";
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ prompt_id: "prompt-1", number: 1 }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await submitComfyWorkflow({ "1": { class_type: "WanVideo" } }, "iva-worker-1")).toEqual({ promptId: "prompt-1" });
    expect(fetchMock.mock.calls[0][0]).toBe("http://127.0.0.1:8188/prompt");
    process.env.COMFYUI_API_URL = "http://external.example";
    await expect(submitComfyWorkflow({ "1": {} }, "iva-worker-1")).rejects.toThrow("HTTPS");
  });
});
