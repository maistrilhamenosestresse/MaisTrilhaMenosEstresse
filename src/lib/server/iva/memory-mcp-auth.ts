import { createHmac, timingSafeEqual } from "node:crypto";
import { resolveMemoryIdentity } from "./memory";

export async function authenticateIvaMemoryMcp(request: Request): Promise<string | null> {
  const secret = process.env.IVA_MCP_AUTH_SECRET;
  const jid = request.headers.get("x-iva-actor-jid") || "";
  const expiry = request.headers.get("x-iva-auth-expires") || "";
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
  if (!secret || secret.length < 32 || !/^\d{10,15}@s\.whatsapp\.net$/.test(jid) || !/^\d{10,13}$/.test(expiry) || !/^[a-f0-9]{64}$/i.test(token)) return null;
  const expires = Number(expiry);
  if (expires < Date.now() || expires > Date.now() + 5 * 60_000) return null;
  const expected = createHmac("sha256", secret).update(`${jid}\0${expiry}`).digest();
  if (!timingSafeEqual(expected, Buffer.from(token, "hex"))) return null;
  return await resolveMemoryIdentity(jid) ? jid : null;
}

// Called only by a trusted backend holding IVA_MCP_AUTH_SECRET, never by an LLM.
export function signIvaMemoryMcpActor(jid: string, expiresAt: number) {
  const secret = process.env.IVA_MCP_AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("Segredo MCP ausente");
  return createHmac("sha256", secret).update(`${jid}\0${expiresAt}`).digest("hex");
}
