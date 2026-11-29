import "server-only";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";

export type IvaAdminRole = "owner" | "operational" | "finance" | "support";
export type IvaAdminIdentity = { id: string | null; role: IvaAdminRole; source: "database" | "configuration" };
// Confirmed by the live gateway. Never derive a privileged identity from a display name or LID.
export const IVA_OWNER_JID = "553172479895@s.whatsapp.net";
export function isIvaOwnerJid(actorId: string) {
  return actorId.replace(/:\d+(?=@)/, "") === IVA_OWNER_JID;
}
export function matchesConfiguredAdminPhone(actorId: string, configuredPhones: string[]) {
  if (!isIvaOwnerJid(actorId)) return false;
  return configuredPhones.some(value => ["553172479895","5531972479895","3172479895","31972479895"].includes(value.replace(/\D/g,"")));
}
export async function resolveIvaAdminIdentity(actorId: string, _configuredAdminPhones: string[] = []): Promise<IvaAdminIdentity | null> {
  if (!isIvaOwnerJid(actorId)) return null;
  try {
    const {data,error} = await createSupabaseAdmin().from("iva_admin_identities").select("id,role")
      .eq("whatsapp_jid",IVA_OWNER_JID).eq("active",true).eq("role","owner").maybeSingle();
    return !error && data?.id && data.role === "owner" ? {id:data.id,role:"owner",source:"database"} : null;
  } catch { return null; }
}
export function canIvaAdmin(identity: IvaAdminIdentity | null, _permission: "operations" | "finance" | "support") {
  return Boolean(identity?.id && identity.role === "owner" && identity.source === "database");
}
export function requiredIvaAdminPermission(command: string): "operations" | "finance" {
  const text = command.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{Diacritic}/gu, "");
  return /\b(financeir|lucro|preju|receita|custo|comiss|afiliad|indic|desconto|saldo|pagament|faturament|vend)[\p{L}]*/u.test(text) ? "finance" : "operations";
}
