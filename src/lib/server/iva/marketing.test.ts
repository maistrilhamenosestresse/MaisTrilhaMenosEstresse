import { afterEach, describe, expect, it, vi } from "vitest";
const { from } = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/supabase-admin", () => ({ createSupabaseAdmin: () => ({ from }) }));
import { analyzeInstagramContent, createEditorialDraft, listPostizIntegrations, readInstagramMedia } from "./marketing";
afterEach(() => { vi.unstubAllGlobals(); from.mockReset();
  for (const key of ["IVA_INSTAGRAM_READ_ENABLED", "INSTAGRAM_IG_USER_ID", "INSTAGRAM_GRAPH_ACCESS_TOKEN", "INSTAGRAM_GRAPH_VERSION", "IVA_POSTIZ_READ_ENABLED", "POSTIZ_API_KEY", "IVA_EDITORIAL_DRAFTS_ENABLED"]) delete process.env[key]; });
describe("marketing local sem publicação", () => {
  it("bloqueia acesso externo por padrão", async () => {
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    await expect(readInstagramMedia()).rejects.toThrow("desativada");
    await expect(listPostizIntegrations()).rejects.toThrow("desativada");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("lê somente mídia própria com token no header e sintetiza métricas sem inventar alcance", async () => {
    process.env.IVA_INSTAGRAM_READ_ENABLED = "true"; process.env.INSTAGRAM_IG_USER_ID = "123";
    process.env.INSTAGRAM_GRAPH_ACCESS_TOKEN = "test-token"; process.env.INSTAGRAM_GRAPH_VERSION = "v25.0";
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: [{ id: "m1", media_type: "IMAGE", like_count: 4, comments_count: 2 }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const posts = await readInstagramMedia(1);
    expect(fetchMock.mock.calls[0][0]).not.toContain("test-token");
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("Bearer test-token");
    expect(analyzeInstagramContent(posts)).toMatchObject({ sampleSize: 1, averageInteractions: 6 });
  });
  it("exige origem real ou rótulo de conteúdo artificial antes do rascunho", async () => {
    process.env.IVA_EDITORIAL_DRAFTS_ENABLED = "true";
    const input = { agendaId: "11111111-1111-1111-1111-111111111111", creatorId: "22222222-2222-2222-2222-222222222222",
      title: "Trilha real", caption: "Vamos conhecer a trilha no domingo!", format: "feed" as const, provenance: "synthetic_labeled" as const };
    await expect(createEditorialDraft(input)).rejects.toThrow("identificado");
    expect(from).not.toHaveBeenCalled();
    const single = vi.fn().mockResolvedValueOnce({ data: { id: input.agendaId }, error: null }).mockResolvedValueOnce({ data: { id: "draft-1", status: "draft" }, error: null });
    from.mockImplementation((table: string) => table === "agendas" ? { select: () => ({ eq: () => ({ maybeSingle: single }) }) }
      : { insert: () => ({ select: () => ({ single }) }) });
    expect(await createEditorialDraft({ ...input, caption: `${input.caption} Ilustração gerada digitalmente.` })).toEqual({ id: "draft-1", status: "draft" });
  });
});
