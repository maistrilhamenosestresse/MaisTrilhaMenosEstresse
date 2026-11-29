import "server-only";

import { decryptAssistantContent, encryptAssistantContent } from "@/lib/server/assistant-crypto";
import { classifyIvaIntent, isSensitiveIvaIntent, ivaPolicies, normalizeIvaText } from "@/lib/server/iva/library";
import { answerBot } from "@/lib/server/whatsapp-bot";
import { openWhatsAppConversation, recordWhatsAppConversationMessage } from "@/lib/server/whatsapp-conversations";
import { adminGracePeriodMs } from "@/lib/server/whatsapp-group-routing";
import { maybeSendIvaSticker } from "@/lib/server/whatsapp-stickers";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
import { sendWhatsAppPresence, sendWhatsAppText } from "@/lib/whatsapp";

type PendingQuestionInput = {
  groupJid: string; participantJid: string; participantName?: string; externalMessageId: string;
  question: string; assistantGuidance?: string; targetAdminId?: string;
};

type PendingQuestionRow = {
  id: string; group_jid: string; participant_jid: string; participant_name: string | null;
  external_message_id: string; question_encrypted: string; assistant_guidance_encrypted: string | null;
  intent: string | null; confidence: number | null; attempt_count: number;
};

export async function enqueueAdminQuestion(input: PendingQuestionInput) {
  const classification = classifyIvaIntent(input.question);
  const dueAt = new Date(Date.now() + adminGracePeriodMs()).toISOString();
  const { error } = await createSupabaseAdmin().from("iva_pending_questions").upsert({
    group_jid: input.groupJid, participant_jid: input.participantJid, participant_name: input.participantName || null,
    external_message_id: input.externalMessageId, question_encrypted: encryptAssistantContent(input.question),
    assistant_guidance_encrypted: input.assistantGuidance ? encryptAssistantContent(input.assistantGuidance) : null,
    intent: classification.intent, confidence: classification.confidence, target_admin_id: input.targetAdminId || null,
    context_json: { category: classification.category, dataSource: classification.data_source, libraryVersion: "1.0" },
    due_at: dueAt, status: "pending", updated_at: new Date().toISOString(),
  }, { onConflict: "external_message_id", ignoreDuplicates: true });
  if (error) throw error;
  return dueAt;
}

function isSufficientHumanAnswer(answer: string) {
  const text = normalizeIvaText(answer);
  if (!text || /^(oi|ola|bom dia|boa tarde|boa noite|nivi|iva|assistente)$/.test(text)) return false;
  if (/\?$/.test(answer.trim()) || /^(qual|quando|onde|como|quanto|quem)\b/.test(text)) return false;
  return text.length >= 2;
}

function tokenOverlap(left: string, right: string) {
  const ignored = new Set(["uma", "nivi", "iva", "nivea", "nivia", "wellington", "para"]);
  const leftTokens = new Set(normalizeIvaText(left).split(" ").filter((token) => token.length > 2 && !ignored.has(token)));
  const rightTokens = new Set(normalizeIvaText(right).split(" ").filter((token) => token.length > 2 && !ignored.has(token)));
  return [...leftTokens].some((token) => rightTokens.has(token));
}

export async function resolvePendingQuestionsFromHumanMessage(input: {
  groupJid: string; actorJid: string; externalMessageId: string; text: string; quotedMessageId?: string; isAdmin: boolean;
}) {
  if (!isSufficientHumanAnswer(input.text)) return 0;
  const supabase = createSupabaseAdmin();
  const { data, error } = await supabase.from("iva_pending_questions")
    .select("id,participant_jid,external_message_id,question_encrypted,intent")
    .eq("group_jid", input.groupJid).in("status", ["pending", "processing"]).order("created_at", { ascending: false }).limit(12);
  if (error) throw error;
  const answerIntent = classifyIvaIntent(input.text);
  let resolved = 0;
  for (const row of data || []) {
    const question = decryptAssistantContent(row.question_encrypted);
    const quoted = Boolean(input.quotedMessageId && input.quotedMessageId === row.external_message_id);
    const sameIntent = Boolean(row.intent && row.intent === answerIntent.intent && answerIntent.confidence >= 0.7);
    const relatedAdminContinuation = input.isAdmin && tokenOverlap(question, input.text);
    const askerClosed = input.actorJid === row.participant_jid && /\b(resolvid|ja consegui|deixa pra la|era so isso|obrigad)\b/.test(normalizeIvaText(input.text));
    if (!quoted && !sameIntent && !relatedAdminContinuation && !askerClosed) continue;
    const { data: updated } = await supabase.from("iva_pending_questions").update({
      status: "cancelled", cancelled_at: new Date().toISOString(), cancelled_by: input.actorJid,
      resolved_by: "human", resolution_message_id: input.externalMessageId, updated_at: new Date().toISOString(),
    }).eq("id", row.id).in("status", ["pending", "processing"]).select("id");
    resolved += updated?.length || 0;
  }
  return resolved;
}

async function claimDueQuestions(limit: number) {
  const { data, error } = await createSupabaseAdmin().rpc("claim_due_iva_questions", { p_limit: limit });
  if (error) throw error;
  return (data || []) as PendingQuestionRow[];
}

export async function processDueAdminQuestions(limit = 20) {
  const supabase = createSupabaseAdmin();
  const rows = await claimDueQuestions(limit);
  let answered = 0; let failed = 0; let escalated = 0;
  for (const row of rows) {
    try {
      const question = decryptAssistantContent(row.question_encrypted);
      const guidance = decryptAssistantContent(row.assistant_guidance_encrypted);
      if (!question) throw new Error("Pergunta pendente vazia ou ilegível");
      const classification = classifyIvaIntent(question);
      if (classification.confidence < 0.35 || classification.data_source === "admin_private" || classification.data_source === "deny") {
        await supabase.from("iva_pending_questions").update({
          status: "escalated", resolved_by: "human_required",
          last_error: classification.data_source === "admin_private" ? "Consulta administrativa exige canal privado autorizado" : "Confiança insuficiente para resposta automática",
          updated_at: new Date().toISOString(),
        }).eq("id", row.id).eq("status", "processing");
        escalated += 1; continue;
      }
      const oneHourAgo = new Date(Date.now() - 60 * 60_000).toISOString();
      const { data: recentGroupResponses } = await supabase.from("iva_pending_questions")
        .select("answered_at").eq("group_jid", row.group_jid).eq("status", "responded")
        .gte("answered_at", oneHourAgo).order("answered_at", { ascending: false }).limit(Number(ivaPolicies.max_spontaneous_per_group_hour));
      const lastResponseAt = recentGroupResponses?.[0]?.answered_at ? new Date(recentGroupResponses[0].answered_at).getTime() : 0;
      const cooldownMs = Number(ivaPolicies.spontaneous_group_cooldown_seconds) * 1000;
      const maxPerHour = Number(ivaPolicies.max_spontaneous_per_group_hour);
      if ((recentGroupResponses?.length || 0) >= maxPerHour || (lastResponseAt && Date.now() - lastResponseAt < cooldownMs)) {
        const nextAttempt = (recentGroupResponses?.length || 0) >= maxPerHour
          ? new Date(new Date(recentGroupResponses?.[recentGroupResponses.length - 1]?.answered_at || Date.now()).getTime() + 60 * 60_000)
          : new Date(lastResponseAt + cooldownMs);
        await supabase.from("iva_pending_questions").update({ status: "pending", due_at: nextAttempt.toISOString(), claimed_at: null, updated_at: new Date().toISOString() }).eq("id", row.id).eq("status", "processing");
        continue;
      }
      const conversation = await openWhatsAppConversation({ channel: row.group_jid, participantJid: row.participant_jid, participantName: row.participant_name || undefined, groupJid: row.group_jid });
      const response = await answerBot({
        actorId: row.participant_jid, actorName: row.participant_name || "", channel: row.group_jid, text: question,
        isAdmin: false, siteUrl: process.env.NEXT_PUBLIC_SITE_URL || "https://maistrilhasmenosestresse.com",
        assistantGuidance: [guidance, `Intenção recuperada seletivamente da Biblioteca Nivi 1.0: ${classification.intent}. Fonte permitida: ${classification.data_source}.`, "A pergunta permaneceu aberta após o prazo da equipe. Responda diretamente e com naturalidade, sem dizer que alguém ignorou a pessoa. Não invente dados."].filter(Boolean).join("\n\n"),
        memory: (conversation?.context as Record<string, unknown> | null) || undefined,
      });
      const target = (response.private || isSensitiveIvaIntent(classification)) ? row.participant_jid : row.group_jid;
      const { data: stillOpen } = await supabase.from("iva_pending_questions").select("status").eq("id", row.id).maybeSingle();
      if (stillOpen?.status !== "processing") continue;
      await sendWhatsAppPresence(target, "composing");
      const delay = Math.min(800, Math.max(0, Number(process.env.WHATSAPP_TYPING_DELAY_MS || 400)));
      await new Promise((resolve) => setTimeout(resolve, delay));
      const sent = await sendWhatsAppText(target, response.text);
      await sendWhatsAppPresence(target, "paused");
      if (!sent) throw new Error("WA-AKG não confirmou o envio");
      if (target === row.group_jid) await maybeSendIvaSticker(target, question, response.text, classification);
      await recordWhatsAppConversationMessage(conversation?.id, "outbound", response.text, "text");
      await supabase.from("iva_pending_questions").update({ status: "responded", response_encrypted: encryptAssistantContent(response.text), answered_at: new Date().toISOString(), resolved_by: "iva", updated_at: new Date().toISOString(), last_error: null }).eq("id", row.id).eq("status", "processing");
      answered += 1;
    } catch (caught) {
      const retry = Number(row.attempt_count || 0) < 3;
      await supabase.from("iva_pending_questions").update({
        status: retry ? "pending" : "failed", due_at: retry ? new Date(Date.now() + 2 * 60_000).toISOString() : undefined,
        last_error: caught instanceof Error ? caught.message.slice(0, 500) : "Falha desconhecida", updated_at: new Date().toISOString(),
      }).eq("id", row.id).eq("status", "processing");
      failed += 1;
    }
  }
  return { found: rows.length, answered, escalated, failed };
}
