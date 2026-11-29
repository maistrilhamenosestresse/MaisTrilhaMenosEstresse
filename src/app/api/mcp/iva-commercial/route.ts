import { createMcpHandler, McpServer, hostHeaderValidationResponse, originValidationResponse } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import { authenticateIvaMemoryMcp } from "@/lib/server/iva/memory-mcp-auth";
import { callIvaCommercialTool, type CommercialToolName } from "@/lib/server/iva/commercial-mcp";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export async function POST(request: Request) {
  if (process.env.IVA_COMMERCIAL_MCP_ENABLED !== "true") return Response.json({ error: "MCP desativado" }, { status: 503 });
  const rejected = hostHeaderValidationResponse(request, ["localhost", "127.0.0.1"]) || originValidationResponse(request, ["localhost", "127.0.0.1"]);
  if (rejected) return rejected;
  const jid = await authenticateIvaMemoryMcp(request);
  if (!jid) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const invoke = async (name: CommercialToolName, args: Record<string, unknown>) => ({ content: [{ type: "text" as const,
    text: JSON.stringify(await callIvaCommercialTool({ verifiedActorJid: jid, privateChannel: true }, { name, arguments: args })) }] });
  const handler = createMcpHandler(() => {
    const server = new McpServer({ name: "iva-commercial", version: "0.1.0" });
    server.registerTool("commercial.find_trail", { description: "Consultar trilha publicada, preço e vagas no sistema", inputSchema: z.object({ query: z.string() }) }, (args) => invoke("commercial.find_trail", args));
    server.registerTool("commercial.my_funnel", { description: "Consultar interesses do próprio cliente", inputSchema: z.object({}) }, (args) => invoke("commercial.my_funnel", args));
    server.registerTool("commercial.record_interest", { description: "Registrar interesse solicitado pelo próprio cliente", inputSchema: z.object({ agendaId: z.string(), followupConsent: z.boolean().optional() }) }, (args) => invoke("commercial.record_interest", args));
    server.registerTool("commercial.my_reservations", { description: "Consultar reservas pagas do próprio cliente", inputSchema: z.object({}) }, (args) => invoke("commercial.my_reservations", args));
    server.registerTool("commercial.my_loyalty", { description: "Consultar fidelidade e indicação do próprio cliente", inputSchema: z.object({}) }, (args) => invoke("commercial.my_loyalty", args));
    return server;
  }, { responseMode: "json" });
  try { return await handler.fetch(request); } finally { await handler.close(); }
}
