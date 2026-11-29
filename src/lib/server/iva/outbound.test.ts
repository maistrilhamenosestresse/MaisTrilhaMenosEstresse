import { describe, expect, it, vi } from "vitest";
const { enqueueIvaOutbox, sendWhatsAppText } = vi.hoisted(() => ({ enqueueIvaOutbox: vi.fn(), sendWhatsAppText: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("./queue", () => ({ enqueueIvaOutbox }));
vi.mock("@/lib/whatsapp", () => ({ sendWhatsAppText }));
import { sendIvaEventText } from "./outbound";
describe("envio com chave estável", () => {
  it("preserva envio imediato quando fila desligada", async () => {
    sendWhatsAppText.mockResolvedValueOnce(true);
    expect(await sendIvaEventText({ key: "wa:test:message:reply", target: "user", text: "olá", queued: false })).toBe(true);
    expect(enqueueIvaOutbox).not.toHaveBeenCalled();
  });
  it("na fila usa a mesma chave e não envia diretamente, inclusive duplicata", async () => {
    enqueueIvaOutbox.mockResolvedValueOnce({ inserted: false, id: null });
    expect(await sendIvaEventText({ key: "wa:test:message:reply", target: "user", text: "olá", queued: true })).toBe(true);
    expect(enqueueIvaOutbox).toHaveBeenCalledWith(expect.objectContaining({ key: "wa:test:message:reply" }));
    expect(sendWhatsAppText).toHaveBeenCalledTimes(1);
  });
});
