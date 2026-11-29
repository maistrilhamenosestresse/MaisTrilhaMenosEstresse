import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const { putIvaMemory, listIvaMemories, setMemoryConsent, deleteAllIvaMemories } = vi.hoisted(() => ({
  putIvaMemory: vi.fn(async () => {}), listIvaMemories: vi.fn(async () => [{ id: "1", key: "ritmo", value: "leve" }]), setMemoryConsent: vi.fn(async () => {}), deleteAllIvaMemories: vi.fn(async () => {}),
}));
vi.mock("./memory", () => ({ putIvaMemory, listIvaMemories, setMemoryConsent, deleteIvaMemory: vi.fn(), deleteAllIvaMemories }));
import { handleConversationMemoryFallback, handleIvaMemoryDialogue } from "./memory-dialogue";

describe("memória explícita no atendimento", () => {
  it("não captura conversa comum", async () => { expect(await handleIvaMemoryDialogue("alice", "Qual é a próxima trilha?")).toBeNull(); });
  it("grava apenas pedido explícito no escopo do remetente", async () => {
    expect(await handleIvaMemoryDialogue("alice", "Iva lembrar ritmo: leve")).toContain("Anotei");
    expect(putIvaMemory).toHaveBeenCalledWith("alice", "preference", "ritmo", "leve");
  });
  it("recupera preferências do próprio remetente", async () => {
    expect(await handleIvaMemoryDialogue("bob", "minhas preferências")).toContain("ritmo: leve");
    expect(listIvaMemories).toHaveBeenCalledWith("bob", "preference");
  });
  it("ativa e salva preferência em linguagem natural após consentimento explícito", async () => {
    const reply = await handleIvaMemoryDialogue("wellington", "IVa, quero ativar minha memória. Minha preferência é por trilhas leves e cachoeiras.");
    expect(setMemoryConsent).toHaveBeenCalledWith("wellington", "preference", true);
    expect(putIvaMemory).toHaveBeenCalledWith("wellington", "preference", "estilo", "trilhas leves e cachoeiras");
    expect(reply).toContain("memória foi ativada");
  });
  it("expõe e exclui somente a memória do remetente por frases naturais", async () => {
    expect(await handleIvaMemoryDialogue("wellington", "IVa, qual tipo de trilha eu prefiro? Você lembra do que conversamos?")).toContain("ritmo: leve");
    expect(await handleIvaMemoryDialogue("wellington", "IVa, apague todas as minhas memórias")).toContain("Apaguei");
    expect(deleteAllIvaMemories).toHaveBeenCalledWith("wellington");
  });
  it("mantém consentimento e preferência no contexto quando a migration dedicada ainda não existe", () => {
    const activated = handleConversationMemoryFallback("IVa, quero ativar minha memória. Minha preferência é por trilhas leves e cachoeiras.", {});
    expect(activated?.context).toMatchObject({ ivaMemoryConsent: true, ivaDeclaredPreferences: { estilo: "trilhas leves e cachoeiras" } });
    const recalled = handleConversationMemoryFallback("IVa, qual tipo de trilha eu prefiro?", activated!.context);
    expect(recalled?.text).toContain("trilhas leves e cachoeiras");
    expect(recalled?.text).toContain("memória permanente");
  });
});
