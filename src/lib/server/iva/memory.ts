import "server-only";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
import { encryptAssistantContent, decryptAssistantContent } from "@/lib/server/assistant-crypto";

export type MemoryCategory = "preference" | "service" | "commercial";
export type MemoryScope = { kind: "individual" } | { kind: "group"; groupJid: string };
type Identity = { clientId: string; jid: string };
const consentField: Record<MemoryCategory, "preferences" | "service_history" | "commercial"> = { preference: "preferences", service: "service_history", commercial: "commercial" };

function validJid(jid: string) { return /^\d{10,15}@(s\.whatsapp\.net|lid)$/.test(jid); }
function validScope(scope: MemoryScope) {
  if (scope.kind === "group" && !/^\d+@g\.us$/.test(scope.groupJid)) throw new Error("Escopo de grupo inválido");
}
async function requireGroupMembership(jid: string, scope: MemoryScope) {
  if (scope.kind !== "group") return;
  const { data, error } = await createSupabaseAdmin().from("ai_group_participants")
    .select("participant_jid").eq("group_jid", scope.groupJid).eq("participant_jid", jid).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Participação no grupo não verificada");
}
export async function resolveMemoryIdentity(jid: string): Promise<Identity | null> {
  if (!validJid(jid)) return null;
  const { data, error } = await createSupabaseAdmin().from("whatsapp_client_identities")
    .select("client_id,whatsapp_jid,verified_at").eq("whatsapp_jid", jid).not("verified_at", "is", null).maybeSingle();
  if (error) throw error;
  return data?.client_id && data?.verified_at ? { clientId: data.client_id, jid } : null;
}
async function requireIdentity(jid: string) {
  const identity = await resolveMemoryIdentity(jid);
  if (!identity) throw new Error("Identidade WhatsApp não verificada");
  return identity;
}
async function requireConsent(clientId: string, category: MemoryCategory) {
  const { data, error } = await createSupabaseAdmin().from("iva_memory_consents")
    .select("preferences,service_history,commercial").eq("client_id", clientId).maybeSingle();
  if (error) throw error;
  if (!data || data[consentField[category]] !== true) throw new Error("Consentimento de memória ausente");
}
export async function setMemoryConsent(jid: string, category: MemoryCategory, allowed: boolean) {
  const { clientId } = await requireIdentity(jid);
  const field = consentField[category];
  const db = createSupabaseAdmin();
  const { data: current, error: readError } = await db.from("iva_memory_consents").select("preferences,service_history,commercial").eq("client_id", clientId).maybeSingle();
  if (readError) throw readError;
  const { error } = await db.from("iva_memory_consents").upsert({ client_id: clientId,
    preferences: current?.preferences || false, service_history: current?.service_history || false,
    commercial: current?.commercial || false, [field]: allowed,
    granted_at: allowed ? new Date().toISOString() : null,
    revoked_at: !allowed && !(["preferences", "service_history", "commercial"] as const)
      .some((name) => name !== field && current?.[name]) ? new Date().toISOString() : null,
    updated_at: new Date().toISOString() });
  if (error) throw error;
  if (!allowed) {
    const { error: deleteError } = await db.from("iva_memories").delete().eq("client_id", clientId).eq("category", category);
    if (deleteError) throw deleteError;
  }
}
export async function putIvaMemory(jid: string, category: MemoryCategory, key: string, value: string, scope: MemoryScope = { kind: "individual" }) {
  const { clientId } = await requireIdentity(jid);
  validScope(scope);
  await requireGroupMembership(jid, scope);
  if (!/^[a-z0-9_.-]{1,80}$/.test(key) || !value.trim() || value.length > 2000) throw new Error("Memória inválida");
  await requireConsent(clientId, category);
  const { error } = await createSupabaseAdmin().from("iva_memories").upsert({ client_id: clientId,
    scope: scope.kind, group_jid: scope.kind === "group" ? scope.groupJid : null,
    category, memory_key: key, value_encrypted: encryptAssistantContent(value),
    source: category === "preference" ? "declared" : category === "commercial" ? "purchase_event" : "service_event", updated_at: new Date().toISOString() },
  { onConflict: "client_id,scope,group_jid,category,memory_key" });
  if (error) throw error;
}
export async function listIvaMemories(jid: string, category: MemoryCategory, scope: MemoryScope = { kind: "individual" }) {
  const { clientId } = await requireIdentity(jid);
  validScope(scope);
  await requireGroupMembership(jid, scope);
  await requireConsent(clientId, category);
  let query = createSupabaseAdmin().from("iva_memories").select("id,memory_key,value_encrypted,updated_at")
    .eq("client_id", clientId).eq("category", category).eq("scope", scope.kind);
  query = scope.kind === "group" ? query.eq("group_jid", scope.groupJid) : query.is("group_jid", null);
  const { data, error } = await query.order("updated_at", { ascending: false }).limit(20);
  if (error) throw error;
  return (data || []).map((row: { id: string; memory_key: string; value_encrypted: string; updated_at: string }) => ({
    id: row.id, key: row.memory_key, value: decryptAssistantContent(row.value_encrypted), updatedAt: row.updated_at,
  }));
}
export async function deleteIvaMemory(jid: string, memoryId: string) {
  const { clientId } = await requireIdentity(jid);
  const { error } = await createSupabaseAdmin().from("iva_memories").delete().eq("client_id", clientId).eq("id", memoryId);
  if (error) throw error;
}
export async function deleteAllIvaMemories(jid: string) {
  const { clientId } = await requireIdentity(jid);
  const db = createSupabaseAdmin();
  const { error } = await db.from("iva_memories").delete().eq("client_id", clientId);
  if (error) throw error;
  const { error: consentError } = await db.from("iva_memory_consents").delete().eq("client_id", clientId);
  if (consentError) throw consentError;
}
