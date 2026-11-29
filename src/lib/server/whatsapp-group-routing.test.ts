import { describe, expect, it } from "vitest";
import { isAdminMentionOrOperationalQuestion, isDirectIvaCall, shouldQueueAdminQuestion } from "./whatsapp-group-routing";

describe("roteamento da Iva nos grupos", () => {
  it.each(["Iva, qual é a próxima trilha?", "Assistente me ajuda", "oi, assiste"])("aciona imediatamente por nome: %s", (message) => {
    expect(isDirectIvaCall(message)).toBe(true);
  });

  it("não confunde Nívia com Iva", () => {
    expect(isDirectIvaCall("Nívia, qual é o ponto de embarque?")).toBe(false);
    expect(isAdminMentionOrOperationalQuestion({ content: "Nívia, qual é o ponto de embarque?" })).toBe(true);
  });

  it.each(["Qual é a próxima trilha?", "Quanto custa o passeio?", "Onde é o embarque?"])("aguarda a equipe em perguntas operacionais: %s", (message) => {
    expect(isAdminMentionOrOperationalQuestion({ content: message })).toBe(true);
  });

  it("ignora conversa casual sem pergunta", () => {
    expect(isAdminMentionOrOperationalQuestion({ content: "A trilha de ontem foi ótima" })).toBe(false);
  });

  it("aguarda quando um administrador pergunta para outro administrador", () => {
    expect(shouldQueueAdminQuestion({
      isGroup: true,
      adminNeedsHelp: true,
      directAssistantCall: false,
      actorIsAdmin: true,
      explicitlyCallsAnotherAdmin: true,
      adminOffline: false,
      moderationFlagged: false,
    })).toBe(true);
  });

  it("não coloca conversa administrativa sem destinatário na fila", () => {
    expect(shouldQueueAdminQuestion({
      isGroup: true,
      adminNeedsHelp: true,
      directAssistantCall: false,
      actorIsAdmin: true,
      explicitlyCallsAnotherAdmin: false,
      adminOffline: false,
      moderationFlagged: false,
    })).toBe(false);
  });
});
