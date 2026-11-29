import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const { listIvaMemories } = vi.hoisted(() => ({ listIvaMemories: vi.fn(async () => [{ key: "ritmo", value: "leve" }]) }));
vi.mock("./memory", () => ({ listIvaMemories, putIvaMemory: vi.fn(), setMemoryConsent: vi.fn(), deleteIvaMemory: vi.fn(), deleteAllIvaMemories: vi.fn() }));
import { callIvaMemoryTool } from "./memory-mcp";

describe("núcleo MCP de memória", () => {
  it("ignora JID fornecido pelo modelo e usa identidade do transporte", async () => {
    const data = await callIvaMemoryTool({ verifiedActorJid: "alice@s.whatsapp.net", privateChannel: true },
      { name: "memory.list", arguments: { category: "preference", actorJid: "bob@s.whatsapp.net" } });
    expect(data).toEqual([{ key: "ritmo", value: "leve" }]);
    expect(listIvaMemories).toHaveBeenCalledWith("alice@s.whatsapp.net", "preference", { kind: "individual" });
  });
  it("nega qualquer ferramenta pessoal no grupo", async () => {
    await expect(callIvaMemoryTool({ verifiedActorJid: "alice@s.whatsapp.net", privateChannel: false },
      { name: "memory.delete_all", arguments: {} })).rejects.toThrow("privado");
  });
});
