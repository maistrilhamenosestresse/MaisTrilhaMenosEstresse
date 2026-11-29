import { afterEach, describe, expect, it, vi } from "vitest";
const { synthesizeKokoroSpeech } = vi.hoisted(() => ({ synthesizeKokoroSpeech: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/voice", () => ({ synthesizeKokoroSpeech }));
import { synthesizeIvaSpeech } from "./chatterbox-voice";
afterEach(() => { vi.unstubAllGlobals(); delete process.env.IVA_CHATTERBOX_ENABLED; delete process.env.CHATTERBOX_TTS_ENDPOINT; synthesizeKokoroSpeech.mockReset(); });
describe("Chatterbox experimental", () => {
  it("mantém Kokoro se desligado ou se o serviço falhar", async () => {
    synthesizeKokoroSpeech.mockResolvedValue(new Uint8Array([1, 2]));
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    expect(await synthesizeIvaSpeech("Oi")).toEqual(new Uint8Array([1, 2]));
    expect(fetchMock).not.toHaveBeenCalled();
    process.env.IVA_CHATTERBOX_ENABLED = "true"; process.env.CHATTERBOX_TTS_ENDPOINT = "http://127.0.0.1:8881/v1/audio/speech";
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    expect(await synthesizeIvaSpeech("Oi")).toEqual(new Uint8Array([1, 2]));
  });
  it("usa resposta Opus válida e rejeita endpoint remoto sem HTTPS", async () => {
    process.env.IVA_CHATTERBOX_ENABLED = "true"; process.env.CHATTERBOX_TTS_ENDPOINT = "http://127.0.0.1:8881/v1/audio/speech";
    synthesizeKokoroSpeech.mockResolvedValue(null);
    const fetchMock = vi.fn().mockResolvedValue(new Response(new Uint8Array([79, 103, 103, 83, 1])));
    vi.stubGlobal("fetch", fetchMock);
    expect(await synthesizeIvaSpeech("Olá")).toEqual(new Uint8Array([79, 103, 103, 83, 1]));
    expect(synthesizeKokoroSpeech).not.toHaveBeenCalled();
    process.env.CHATTERBOX_TTS_ENDPOINT = "http://untrusted.example/speech";
    expect(await synthesizeIvaSpeech("Oi")).toBeNull();
  });
});
