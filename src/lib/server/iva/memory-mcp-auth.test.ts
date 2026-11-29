import { afterEach, describe, expect, it, vi } from "vitest";
const { resolveMemoryIdentity } = vi.hoisted(() => ({ resolveMemoryIdentity: vi.fn(async (jid: string) => jid.endsWith("@s.whatsapp.net") ? { clientId: "client-1", jid } : null) }));
vi.mock("./memory", () => ({ resolveMemoryIdentity }));
import { authenticateIvaMemoryMcp, signIvaMemoryMcpActor } from "./memory-mcp-auth";

const oldSecret = process.env.IVA_MCP_AUTH_SECRET;
afterEach(() => { if (oldSecret === undefined) delete process.env.IVA_MCP_AUTH_SECRET; else process.env.IVA_MCP_AUTH_SECRET = oldSecret; });
describe("autenticação HTTP do MCP de memória", () => {
  it("vincula token ao JID verificado e prazo curto", async () => {
    process.env.IVA_MCP_AUTH_SECRET = "segredo-local-de-teste-com-mais-de-32-caracteres";
    const expiry = Date.now() + 60_000;
    const jid = "5531991112222@s.whatsapp.net";
    const token = signIvaMemoryMcpActor(jid, expiry);
    const headers = { authorization: `Bearer ${token}`, "x-iva-actor-jid": jid, "x-iva-auth-expires": String(expiry) };
    expect(await authenticateIvaMemoryMcp(new Request("http://localhost/mcp", { headers }))).toBe(jid);
    expect(await authenticateIvaMemoryMcp(new Request("http://localhost/mcp", { headers: { ...headers, "x-iva-actor-jid": "5531991112223@s.whatsapp.net" } }))).toBeNull();
    expect(await authenticateIvaMemoryMcp(new Request("http://localhost/mcp", { headers: { ...headers, "x-iva-auth-expires": String(Date.now() - 1000) } }))).toBeNull();
    expect(resolveMemoryIdentity).toHaveBeenCalledWith(jid);
  });
});
