import "server-only";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
import { encryptAssistantContent } from "@/lib/server/assistant-crypto";

type ConversationInput = { channel: string; participantJid: string; participantName?: string; groupJid?: string };
const timeoutMs = () => Math.max(5, Number(process.env.WHATSAPP_CONVERSATION_TIMEOUT_MINUTES || 30)) * 60_000;

export async function openWhatsAppConversation(input: ConversationInput) {
  try {
    const supabase = createSupabaseAdmin();
    const { data: current } = await supabase.from("whatsapp_conversations").select("id,last_message_at,evaluation_token,context").eq("channel", input.channel).eq("participant_jid", input.participantJid).eq("status", "open").order("last_message_at", { ascending: false }).limit(1).maybeSingle();
    if (current && Date.now() - new Date(current.last_message_at).getTime() <= timeoutMs()) return current;
    if (current) await supabase.from("whatsapp_conversations").update({ status: "closed", close_reason: "inatividade", closed_at: new Date().toISOString() }).eq("id", current.id);
    const { data, error } = await supabase.from("whatsapp_conversations").insert({ channel: input.channel, participant_jid: input.participantJid, participant_name: input.participantName || null, group_jid: input.groupJid || null }).select("id,last_message_at,evaluation_token,context").single();
    if (error) throw error;
    return data;
  } catch (error) { console.error("[whatsapp-conversations] open failed", error); return null; }
}

export async function updateWhatsAppConversationContext(conversationId: string | undefined, context: Record<string, unknown>) {
  if (!conversationId) return;
  try {
    const supabase = createSupabaseAdmin();
    const { error } = await supabase.rpc("iva_merge_whatsapp_conversation_context", { p_conversation_id: conversationId, p_patch: context });
    if (error) {
      // Compatibilidade enquanto a migration ainda não foi autorizada no
      // ambiente remoto. Homologação/produção multi-instância exige a RPC.
      if (["PGRST202", "42883"].includes(String(error.code || ""))) {
        const {data:previous,error:readError}=await supabase.from("whatsapp_conversations").select("context").eq("id",conversationId).single();
        if(readError)throw readError;
        const {error:writeError}=await supabase.from("whatsapp_conversations").update({ context:{...(previous?.context||{}),...context}, last_message_at: new Date().toISOString() }).eq("id", conversationId);
        if(writeError)throw writeError;
      } else throw error;
    }
  }
  catch (error) { console.error("[whatsapp-conversations] context failed", error); }
}

export async function recordWhatsAppConversationMessage(conversationId: string | undefined, direction: "inbound" | "outbound", content: string, messageType = "text") {
  if (!conversationId) return;
  try {
    const supabase = createSupabaseAdmin();
    await supabase.from("whatsapp_conversation_messages").insert({ conversation_id: conversationId, direction, content_encrypted: content ? encryptAssistantContent(content) : null, message_type: messageType });
    const { data } = await supabase.from("whatsapp_conversations").select("message_count").eq("id", conversationId).single();
    if (data) await supabase.from("whatsapp_conversations").update({ message_count: Number(data.message_count || 0) + 1, last_message_at: new Date().toISOString() }).eq("id", conversationId);
  } catch (error) { console.error("[whatsapp-conversations] message failed", error); }
}

export async function closeWhatsAppConversation(conversationId: string | undefined, reason: string) {
  if (!conversationId) return null;
  try {
    const supabase = createSupabaseAdmin();
    const { data } = await supabase.from("whatsapp_conversations").update({ status: "closed", close_reason: reason, closed_at: new Date().toISOString() }).eq("id", conversationId).select("evaluation_token").maybeSingle();
    return data?.evaluation_token || null;
  } catch (error) { console.error("[whatsapp-conversations] close failed", error); return null; }
}

export function conversationEvaluationUrl(token: string, siteUrl: string) { return `${siteUrl.replace(/\/$/, "")}/avaliacoes?atendimento=${encodeURIComponent(token)}`; }
