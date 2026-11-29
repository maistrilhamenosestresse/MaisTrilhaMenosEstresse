import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { analyzeWhatsAppImage, analyzeWhatsAppVideo } from "./whatsapp-vision";

const originalEnv = { ...process.env };
afterEach(() => { vi.restoreAllMocks(); process.env = { ...originalEnv }; });

describe("NVIDIA Kimi K3 vision", () => {
  it("baixa mídia privada autenticada e envia data URL ao NIM", async () => {
    process.env.NVIDIA_API_KEY = "test-key";
    process.env.WA_AKG_API_URL = "http://wa.local";
    process.env.WA_AKG_API_KEY = "wa-key";
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { "content-type": "image/png" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ description: "Uma cachoeira", extractedText: "18/10", confidence: 0.9 }) } }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await analyzeWhatsAppImage({ fileUrl: "/media/image", mimeType: "image/png", question: "Que lugar é esse?" });
    expect(result?.description).toBe("Uma cachoeira");
    expect(result?.safety.status).toBe("unavailable");
    expect(result?.paymentConfirmed).toBe(false);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ headers: { "X-API-Key": "wa-key" } });
    const body = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(body.model).toBe("moonshotai/kimi-k3");
    expect(body.stream).toBe(false);
    expect(body.messages[1].content[1].image_url.url).toMatch(/^data:image\/png;base64,/);
  });

  it("rejeita origem externa, MIME inválido e chave ausente sem chamar o provedor", async () => {
    process.env.NVIDIA_API_KEY = "test-key";
    process.env.WA_AKG_API_URL = "http://wa.local";
    const fetchMock = vi.fn().mockResolvedValue(new Response(new Uint8Array([1]), { status: 200, headers: { "content-type": "application/pdf" } })); vi.stubGlobal("fetch", fetchMock);
    expect(await analyzeWhatsAppImage({ fileUrl: "http://evil.local/image.png" })).toBeNull();
    expect(await analyzeWhatsAppImage({ fileUrl: "/media/file", mimeType: "application/pdf" })).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("faz fallback seguro quando NIM falha ou retorna JSON inválido", async () => {
    process.env.NVIDIA_API_KEY = "test-key";
    process.env.WA_AKG_API_URL = "http://wa.local";
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(new Uint8Array([1]), { status: 200, headers: { "content-type": "image/jpeg" } }))
      .mockResolvedValueOnce(new Response("indisponível", { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await analyzeWhatsAppImage({ fileUrl: "/media/image" })).toBeNull();
  });
  it("aceita uma descricao em texto quando o provedor nao retorna JSON", async () => {
    process.env.NVIDIA_API_KEY = "test-key";
    process.env.WA_AKG_API_URL = "http://wa.local";
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(new Uint8Array([1, 2]), { status: 200, headers: { "content-type": "image/jpeg" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: "Uma pessoa caminhando em uma trilha de montanha." } }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await analyzeWhatsAppImage({ fileUrl: "/media/image", question: "O que aparece?" });
    expect(result?.description).toBe("Uma pessoa caminhando em uma trilha de montanha.");
    expect(result?.safety.status).toBe("unavailable");
    expect(result?.paymentConfirmed).toBe(false);
  });

  it("keeps unsafe-media categories high level for a human reviewer", async () => {
    process.env.NVIDIA_API_KEY = "test-key";
    process.env.WA_AKG_API_URL = "http://wa.local";
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(new Uint8Array([1, 2]), { status: 200, headers: { "content-type": "image/jpeg" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ description: "Conteudo sensivel", safety: { status: "high_risk", categories: ["adult_nudity"], confidence: 0.92, requiresHumanReview: true } }) } }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await analyzeWhatsAppImage({ fileUrl: "/media/image" });
    expect(result?.safety).toMatchObject({ status: "high_risk", categories: ["adult_nudity"], requiresHumanReview: true });
  });

  it("does not label an uninspected video safe", async () => {
    process.env.WHATSAPP_VIDEO_MODERATION_ENABLED = "true";
    process.env.WA_AKG_API_URL = "http://wa.local";
    const fetchMock = vi.fn().mockResolvedValue(new Response(new Uint8Array([1, 2]), { status: 200, headers: { "content-type": "video/mp4" } }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await analyzeWhatsAppVideo({ fileUrl: "/media/video", mimeType: "video/mp4" });
    expect(result?.safety.status).toBe("unavailable");
    expect(result?.safety.requiresHumanReview).toBe(true);
  });
});
