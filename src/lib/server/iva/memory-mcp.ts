import "server-only";
import { deleteAllIvaMemories, deleteIvaMemory, listIvaMemories, putIvaMemory, setMemoryConsent,
  type MemoryCategory, type MemoryScope } from "./memory";

// MCP tool core. The transport must inject this trusted JID from the verified
// WA event/session; never accept actorJid from tool arguments or model output.
export type MemoryMcpContext = { verifiedActorJid: string; privateChannel: boolean };
export type MemoryMcpCall = { name: "memory.list" | "memory.put" | "memory.consent" | "memory.delete" | "memory.delete_all";
  arguments: Record<string, unknown> };
const categories = new Set(["preference", "service", "commercial"]);
function categoryOf(input: unknown): MemoryCategory {
  if (typeof input !== "string" || !categories.has(input)) throw new Error("Categoria inválida");
  return input as MemoryCategory;
}
function scopeOf(input: unknown): MemoryScope {
  if (input === undefined || input === "individual") return { kind: "individual" };
  if (typeof input === "string" && /^\d+@g\.us$/.test(input)) return { kind: "group", groupJid: input };
  throw new Error("Escopo inválido");
}
function requiredString(input: unknown, field: string) {
  if (typeof input !== "string" || !input.trim()) throw new Error(`${field} inválido`);
  return input;
}
export const memoryMcpTools = ["memory.list", "memory.put", "memory.consent", "memory.delete", "memory.delete_all"] as const;
export async function callIvaMemoryTool(context: MemoryMcpContext, call: MemoryMcpCall) {
  if (!context.privateChannel) throw new Error("Memória pessoal disponível apenas no privado");
  const jid = context.verifiedActorJid;
  const args = call.arguments;
  switch (call.name) {
    case "memory.list": return listIvaMemories(jid, categoryOf(args.category), scopeOf(args.scope));
    case "memory.put": await putIvaMemory(jid, categoryOf(args.category), requiredString(args.key, "Chave"), requiredString(args.value, "Valor"), scopeOf(args.scope)); return { ok: true };
    case "memory.consent":
      if (typeof args.allowed !== "boolean") throw new Error("Consentimento inválido");
      await setMemoryConsent(jid, categoryOf(args.category), args.allowed); return { ok: true };
    case "memory.delete": await deleteIvaMemory(jid, requiredString(args.id, "ID")); return { ok: true };
    case "memory.delete_all": await deleteAllIvaMemories(jid); return { ok: true };
    default: throw new Error("Ferramenta indisponível");
  }
}
