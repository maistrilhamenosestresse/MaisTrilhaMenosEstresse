import { createHash, randomBytes } from "node:crypto";
import { createSupabaseAdmin } from "../supabase-admin";
import { IVA_OWNER_JID, isIvaOwnerJid, resolveIvaAdminIdentity } from "./admin-identity";
export type WhatsAppAdminPermission = "operations" | "finance" | "support" | "campaigns" | "discounts";
type Permission = WhatsAppAdminPermission;
type Grant = { actorId: string; permissions: Permission[]; expiresAt: number; used: boolean };
// Pure in-memory helpers are retained exclusively for isolated tests; production never falls back to them.
const grants = new Map<string, Grant>();
const sessions = new Map<string, Omit<Grant, "used">>();
export function issueWhatsAppAdminGrant(actorId: string, permissions: Permission[], now = Date.now()) { const token = randomBytes(24).toString("base64url"); grants.set(token, { actorId, permissions: [...new Set(permissions)], expiresAt: now + 600_000, used: false }); return { token, expiresAt: new Date(now + 600_000).toISOString() }; }
export function consumeWhatsAppAdminGrant(token: string, actorId: string, now = Date.now()) { const grant = grants.get(token); if (!grant || grant.used || grant.expiresAt <= now || grant.actorId !== actorId) return false; grant.used = true; sessions.set(actorId, { actorId, permissions: grant.permissions, expiresAt: now + 900_000 }); return true; }
export function hasWhatsAppAdminSession(actorId: string, permission?: Permission, now = Date.now()) { const session = sessions.get(actorId); return Boolean(session && session.expiresAt > now && (!permission || session.permissions.includes(permission))); }
export function clearWhatsAppAdminSessionsForTests() { grants.clear(); sessions.clear(); }
const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");
const allowed = new Set<Permission>(["operations","finance","support","campaigns","discounts"]);
async function verifiedOwner(actorId:string) {return isIvaOwnerJid(actorId) && Boolean((await resolveIvaAdminIdentity(actorId))?.id);}
export async function issuePersistentWhatsAppAdminGrant(actorId: string, permissions: Permission[], issuerId: string) {
  if (!await verifiedOwner(actorId) || !permissions.length || permissions.some(p=>!allowed.has(p))) throw new Error("Autorização administrativa negada");
  const token=randomBytes(24).toString("base64url"); const expiresAt=new Date(Date.now()+600_000).toISOString();
  const {error}=await createSupabaseAdmin().from("iva_whatsapp_admin_grants").insert({token_hash:tokenHash(token),whatsapp_jid:IVA_OWNER_JID,permissions:[...new Set(permissions)],issued_by:issuerId,expires_at:expiresAt});
  if(error) throw new Error("Não foi possível persistir a autorização");
  return {token,expiresAt,persistent:true};
}
export async function consumePersistentWhatsAppAdminGrant(token:string,actorId:string) {
  if (!/^[A-Za-z0-9_-]{32}$/.test(token) || !await verifiedOwner(actorId)) return false;
  try { const {data,error}=await createSupabaseAdmin().rpc("iva_consume_admin_grant",{p_hash:tokenHash(token),p_jid:IVA_OWNER_JID}); return !error && data===true; } catch{return false;}
}
export async function hasPersistentWhatsAppAdminSession(actorId:string,permission?:Permission) {
  if(!await verifiedOwner(actorId))return false;
  try {const {data,error}=await createSupabaseAdmin().from("iva_whatsapp_admin_sessions").select("permissions,expires_at").eq("whatsapp_jid",IVA_OWNER_JID).maybeSingle();
    return Boolean(!error && data && new Date(data.expires_at).getTime()>Date.now() && Array.isArray(data.permissions) && (permission ? data.permissions.includes(permission):data.permissions.some(p=>allowed.has(p))));
  }catch{return false;}
}
