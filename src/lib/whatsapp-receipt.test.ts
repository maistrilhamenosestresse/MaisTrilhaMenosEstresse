import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { sendWhatsAppTextWithReceipt } from "./whatsapp";

const prior = { provider: process.env.WHATSAPP_PROVIDER, url: process.env.WA_AKG_API_URL,
  key: process.env.WA_AKG_API_KEY, session: process.env.WA_AKG_SESSION_ID };
afterEach(() => {
  vi.unstubAllGlobals();
  for (const [name, value] of Object.entries({ WHATSAPP_PROVIDER: prior.provider, WA_AKG_API_URL: prior.url,
    WA_AKG_API_KEY: prior.key, WA_AKG_SESSION_ID: prior.session })) {
    if (value === undefined) delete process.env[name]; else process.env[name] = value;
  }
});
function setup() {
  process.env.WHATSAPP_PROVIDER = "wa-akg";
  process.env.WA_AKG_API_URL = "http://127.0.0.1:3001";
  process.env.WA_AKG_API_KEY = "test-only";
  process.env.WA_AKG_SESSION_ID = "test-session";
}
describe("WA-AKG outbox receipt", () => {
  it("extracts the stable send-result ID without exposing the API key", async () => {
    setup();
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: true, data: { key: { id: "MSG-123" } } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await sendWhatsAppTextWithReceipt("5511999999999@s.whatsapp.net", "olá")).toEqual({ state: "accepted", providerMessageId: "MSG-123" });
    expect(fetchMock.mock.calls[0][0]).toContain("/api/messages/test-session/");
  });
  it("distinguishes pre-send rejection from ambiguous timeout/server failure", async () => {
    setup();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response("bad", { status: 400 }))
      .mockResolvedValueOnce(new Response("failed", { status: 503 })).mockRejectedValueOnce(new Error("timeout")));
    expect((await sendWhatsAppTextWithReceipt("5511999999999", "a")).state).toBe("rejected");
    expect((await sendWhatsAppTextWithReceipt("5511999999999", "a")).state).toBe("uncertain");
    expect((await sendWhatsAppTextWithReceipt("5511999999999", "a")).state).toBe("uncertain");
  });
});
