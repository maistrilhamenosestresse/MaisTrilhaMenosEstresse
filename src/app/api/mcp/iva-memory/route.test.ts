import { afterEach, describe, expect, it, vi } from "vitest";
const { authenticateIvaMemoryMcp, callIvaMemoryTool } = vi.hoisted(() => ({
  authenticateIvaMemoryMcp: vi.fn(async () => "5531991112222@s.whatsapp.net"),
  callIvaMemoryTool: vi.fn(async () => [{ key: "ritmo", value: "leve" }]),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/iva/memory-mcp-auth", () => ({ authenticateIvaMemoryMcp }));
vi.mock("@/lib/server/iva/memory-mcp", () => ({ callIvaMemoryTool }));
import { POST } from "./route";

const oldFlag = process.env.IVA_MEMORY_MCP_ENABLED;
afterEach(() => { if (oldFlag === undefined) delete process.env.IVA_MEMORY_MCP_ENABLED; else process.env.IVA_MEMORY_MCP_ENABLED = oldFlag; });
describe("MCP HTTP da memória", () => {
  it("fica desativado por padrão", async () => {
    process.env.IVA_MEMORY_MCP_ENABLED = "false";
    const response = await POST(new Request("http://localhost/api/mcp/iva-memory", { method: "POST" }));
    expect(response.status).toBe(503);
    expect(authenticateIvaMemoryMcp).not.toHaveBeenCalled();
  });
  it("recusa host não local antes de ler identidade", async () => {
    process.env.IVA_MEMORY_MCP_ENABLED = "true";
    const response = await POST(new Request("http://example.com/api/mcp/iva-memory", { method: "POST", headers: { host: "example.com" } }));
    expect(response.status).toBe(403);
    expect(authenticateIvaMemoryMcp).not.toHaveBeenCalled();
  });
  it("responde ao handshake MCP local após autenticação", async () => {
    process.env.IVA_MEMORY_MCP_ENABLED = "true";
    const response = await POST(new Request("http://localhost/api/mcp/iva-memory", { method: "POST",
      headers: { host: "localhost", "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {
        protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "iva-test", version: "1.0.0" },
      } }),
    }));
    expect(response.status).toBe(200);
    const body = await response.text();
    const message = response.headers.get("content-type")?.includes("text/event-stream")
      ? JSON.parse(body.match(/^data:\s*(\{.*\})$/m)?.[1] || "{}") : JSON.parse(body);
    expect(message.result.serverInfo.name).toBe("iva-memory");
  });
  it("lista ferramentas sem permitir que o modelo escolha a identidade", async () => {
    process.env.IVA_MEMORY_MCP_ENABLED = "true";
    const response = await POST(new Request("http://localhost/api/mcp/iva-memory", { method: "POST",
      headers: { host: "localhost", "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-11-25" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }),
    }));
    expect(response.status).toBe(200);
    const body = await response.text();
    const message = response.headers.get("content-type")?.includes("text/event-stream")
      ? JSON.parse(body.match(/^data:\s*(\{.*\})$/m)?.[1] || "{}") : JSON.parse(body);
    expect(message.result.tools.map((tool: { name: string }) => tool.name)).toContain("memory.list");
    expect(message.result.tools[0].inputSchema.properties).not.toHaveProperty("actorJid");
  });
  it("executa consulta MCP vinculada ao JID autenticado", async () => {
    process.env.IVA_MEMORY_MCP_ENABLED = "true";
    const response = await POST(new Request("http://localhost/api/mcp/iva-memory", { method: "POST",
      headers: { host: "localhost", "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-11-25" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "memory.list", arguments: { category: "preference", actorJid: "outro@s.whatsapp.net" } } }),
    }));
    expect(response.status).toBe(200);
    expect(callIvaMemoryTool).toHaveBeenCalledWith({ verifiedActorJid: "5531991112222@s.whatsapp.net", privateChannel: true },
      { name: "memory.list", arguments: { category: "preference" } });
  });
});
