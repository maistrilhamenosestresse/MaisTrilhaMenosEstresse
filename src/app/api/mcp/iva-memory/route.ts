import { createMcpHandler, McpServer, hostHeaderValidationResponse, originValidationResponse } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import { authenticateIvaMemoryMcp } from "@/lib/server/iva/memory-mcp-auth";
import { callIvaMemoryTool } from "@/lib/server/iva/memory-mcp";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (process.env.IVA_MEMORY_MCP_ENABLED !== "true") return Response.json({ error: "MCP desativado" }, { status: 503 });
  const allowed = ["localhost", "127.0.0.1"];
  const rejected = hostHeaderValidationResponse(request, allowed) || originValidationResponse(request, allowed);
  if (rejected) return rejected;
  const jid = await authenticateIvaMemoryMcp(request);
  if (!jid) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const invoke = async (name: "memory.list" | "memory.put" | "memory.consent" | "memory.delete" | "memory.delete_all", args: Record<string, unknown>) => ({
    content: [{ type: "text" as const, text: JSON.stringify(await callIvaMemoryTool({ verifiedActorJid: jid, privateChannel: true }, { name, arguments: args })) }],
  });
  const handler = createMcpHandler(() => {
    const server = new McpServer({ name: "iva-memory", version: "0.1.0" });
    const category = z.enum(["preference", "service", "commercial"]);
    server.registerTool("memory.list", { description: "Listar memórias consentidas do próprio cliente", inputSchema: z.object({ category, scope: z.string().optional() }) }, (args) => invoke("memory.list", args));
    server.registerTool("memory.put", { description: "Guardar memória declarada pelo próprio cliente", inputSchema: z.object({ category, key: z.string(), value: z.string(), scope: z.string().optional() }) }, (args) => invoke("memory.put", args));
    server.registerTool("memory.consent", { description: "Alterar consentimento de memória do próprio cliente", inputSchema: z.object({ category, allowed: z.boolean() }) }, (args) => invoke("memory.consent", args));
    server.registerTool("memory.delete", { description: "Apagar memória do próprio cliente por ID", inputSchema: z.object({ id: z.string() }) }, (args) => invoke("memory.delete", args));
    server.registerTool("memory.delete_all", { description: "Apagar todas as memórias e consentimentos do próprio cliente", inputSchema: z.object({}) }, (args) => invoke("memory.delete_all", args));
    return server;
  }, { responseMode: "json" });
  try { return await handler.fetch(request); }
  finally { await handler.close(); }
}
