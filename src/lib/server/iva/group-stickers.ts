import "server-only";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
import { sendWhatsAppText } from "@/lib/whatsapp";
import { decideStickerPolicy, type GroupStickerPolicy } from "./sticker-policy";

/** Advisory-only. The installed WA-AKG DELETE endpoint only deletes fromMe messages. */
export async function handleIncomingGroupSticker(input: {
  groupJid: string; senderJid: string; externalMessageId: string; isVerifiedAdmin: boolean; fromMe: boolean;
}) {
  if (process.env.IVA_GROUP_STICKER_POLICY_ENABLED !== "true" || !input.externalMessageId) return "disabled";
  const db = createSupabaseAdmin();
  const { data: policy, error: policyError } = await db.from("iva_group_policies")
    .select("sticker_policy,sticker_allowlist,sticker_notice_cooldown_seconds")
    .eq("group_jid", input.groupJid).maybeSingle();
  if (policyError) { console.error("[Nivi] Sticker policy lookup failed", policyError.code); return "unavailable"; }
  const decision = decideStickerPolicy(policy as GroupStickerPolicy | null, input);
  if (decision.action === "allow" || !policy) return "allowed";
  const { data: recorded, error: recordError } = await db.from("iva_group_sticker_actions").upsert({
    group_jid: input.groupJid, external_message_id: input.externalMessageId,
    sender_jid: input.senderJid, decision: decision.action, reason: decision.reason,
  }, { onConflict: "group_jid,external_message_id", ignoreDuplicates: true }).select("id").maybeSingle();
  if (recordError) { console.error("[Nivi] Sticker policy audit failed", recordError.code); return "unavailable"; }
  if (!recorded?.id) return "duplicate";
  const cooldown = Math.max(60, Number(policy.sticker_notice_cooldown_seconds || 300));
  const cutoff = new Date(Date.now() - cooldown * 1000).toISOString();
  const { data: recent } = await db.from("iva_group_sticker_actions").select("id")
    .eq("group_jid", input.groupJid).not("notified_at", "is", null).gte("notified_at", cutoff).limit(1);
  if (recent?.length) return "warned_cooldown";
  const sent = await sendWhatsAppText(input.groupJid,
    "Pessoal, este grupo está configurado para evitar figurinhas de participantes. Vamos manter a conversa focada nas trilhas. 🌿 A mensagem não foi removida automaticamente.");
  if (sent) await db.from("iva_group_sticker_actions").update({ notified_at: new Date().toISOString() }).eq("id", recorded.id);
  return sent ? "warned" : "delivery_failed";
}
