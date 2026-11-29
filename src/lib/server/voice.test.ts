import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { synthesizeKokoroSpeech, transcribeWhatsAppAudio } from "./voice";

const originalEnv = { ...process.env };

afterEach(() => {
  vi.restoreAllMocks();
  process.env = { ...originalEnv };
});

describe("WhatsApp audio transcription", () => {
  it("uses the configured local ASR service", async () => {
    process.env.WA_AKG_API_URL = "http://wa.local";
    process.env.WA_AKG_API_KEY = "wa-key";
    process.env.WHATSAPP_TRANSCRIPTION_URL = "http://asr.local/asr";
    delete process.env.WHATSAPP_TRANSCRIPTION_API_KEY;
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { "content-type": "audio/ogg" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ text: "qual e a proxima trilha" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(transcribeWhatsAppAudio("/api/media/audio.ogg")).resolves.toBe("qual e a proxima trilha");
    expect(String(fetchMock.mock.calls[1][0])).toContain("http://asr.local/asr?task=transcribe&language=pt&output=json");
    expect(fetchMock.mock.calls[1][1]?.headers).toEqual({});
    expect((fetchMock.mock.calls[1][1]?.body as FormData).has("audio_file")).toBe(true);
  });
});

describe("Kokoro speech", () => {
  it("returns null when the speech server is unreachable so text can be sent", async () => {
    process.env.KOKORO_TTS_URL = "http://kokoro.local";
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("connection refused")));
    await expect(synthesizeKokoroSpeech("Oi!")).resolves.toBeNull();
  });
  it("uses the Brazilian Portuguese female voice and natural speed by default", async () => {
    process.env.KOKORO_TTS_URL = "http://kokoro.local";
    delete process.env.KOKORO_TTS_VOICE;
    delete process.env.KOKORO_TTS_SPEED;
    const fetchMock = vi.fn().mockResolvedValue(new Response(new Uint8Array([79, 103, 103, 83]), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(synthesizeKokoroSpeech("Olá! Vamos para a próxima trilha?")).resolves.not.toBeNull();
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body.voice).toBe("pf_dora");
    expect(body.speed).toBe(0.95);
    expect(body.response_format).toBe("opus");
  });
});
