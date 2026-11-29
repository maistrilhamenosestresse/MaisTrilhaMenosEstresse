import { beforeEach, describe, expect, it, vi } from "vitest";

const { resolveIdentity, selectAgent, runAgent, sendText } = vi.hoisted(() => ({
  resolveIdentity: vi.fn(), selectAgent: vi.fn(), runAgent: vi.fn(), sendText: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("./memory", () => ({ resolveMemoryIdentity: resolveIdentity }));
vi.mock("./supervisor", () => ({ selectIvaAgent: selectAgent, runIvaAgent: runAgent }));
vi.mock("./outbound", () => ({ sendIvaEventText: sendText }));
vi.mock("@/lib/whatsapp",()=>({sendWhatsAppCustomerQuickReplies:vi.fn(async()=>true)}));
vi.mock("./adventure-card",()=>({sendAdventureCard:vi.fn(async()=>true)}));
import { runPrivateIvaJourney } from "./private-journey";

beforeEach(() => {
  vi.clearAllMocks();
  resolveIdentity.mockResolvedValue({ clientId: "client-a" });
  selectAgent.mockReturnValue("vendas");
  runAgent.mockResolvedValue({ status: "ok", source: "agendas+reservas", text: "Trilha real: R$ 100,00." });
  sendText.mockResolvedValue(true);
});

describe("jornada privada integrada e isolada", () => {
  it("encadeia identidade, agente, consulta e outbox com chave estável", async () => {
    const result = await runPrivateIvaJourney({ deliveryKey: "chat-a:msg-1", actorJid: "5511999999999@s.whatsapp.net",
      text: "Quero reservar a Serra Azul", conversationId: "conversation-a", queued: true, siteUrl: "https://example.com" });
    expect(result).toMatchObject({ handled: true, agent: "vendas", queued: true });
    expect(resolveIdentity).toHaveBeenCalledWith("5511999999999@s.whatsapp.net");
    expect(runAgent).toHaveBeenCalledWith(expect.objectContaining({ actorJid: "5511999999999@s.whatsapp.net", verified: true }));
    expect(sendText).toHaveBeenCalledWith(expect.objectContaining({ key: "wa:chat-a:msg-1:private-supervisor",
      target: "5511999999999@s.whatsapp.net", conversationId: "conversation-a", queued: true }));
  });

  it("atende visitante sem cadastro, sem liberar identidade privada", async () => {
    resolveIdentity.mockResolvedValue(null);
    await expect(runPrivateIvaJourney({ deliveryKey: "chat-b:msg-1", actorJid: "5522888888888@s.whatsapp.net",
      text: "Quero comprar uma trilha", queued: true, siteUrl: "https://example.com" })).resolves.toMatchObject({ handled: true });
    expect(runAgent).toHaveBeenCalledWith(expect.objectContaining({ verified: false }));
    expect(sendText).toHaveBeenCalled();
  });
  it("protege consulta pessoal de visitante sem cadastro", async () => {
    resolveIdentity.mockResolvedValue(null);
    selectAgent.mockReturnValue("fidelizacao");
    runAgent.mockResolvedValue({ status: "needs_identity", text: "" });
    const result = await runPrivateIvaJourney({ deliveryKey: "chat-b:msg-2", actorJid: "5522888888888@s.whatsapp.net",
      text: "Meu saldo", queued: true, siteUrl: "https://example.com" });
    expect(result).toMatchObject({ handled: true, text: expect.stringContaining("proteger seus dados") });
    expect(runAgent).toHaveBeenCalledWith(expect.objectContaining({ verified: false }));
  });

  it("mantém duas identidades e conversas separadas", async () => {
    await Promise.all([
      runPrivateIvaJourney({ deliveryKey: "chat-a:msg-2", actorJid: "5511111111111@s.whatsapp.net", text: "Minha indicação",
        conversationId: "conversation-a", queued: true, siteUrl: "https://example.com" }),
      runPrivateIvaJourney({ deliveryKey: "chat-b:msg-2", actorJid: "5522222222222@s.whatsapp.net", text: "Minha indicação",
        conversationId: "conversation-b", queued: true, siteUrl: "https://example.com" }),
    ]);
    expect(sendText).toHaveBeenCalledWith(expect.objectContaining({ target: "5511111111111@s.whatsapp.net", conversationId: "conversation-a" }));
    expect(sendText).toHaveBeenCalledWith(expect.objectContaining({ target: "5522222222222@s.whatsapp.net", conversationId: "conversation-b" }));
  });
});
