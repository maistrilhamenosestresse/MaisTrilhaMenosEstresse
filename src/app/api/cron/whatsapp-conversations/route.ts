import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
import { conversationEvaluationUrl } from "@/lib/server/whatsapp-conversations";
import { sendWhatsAppText } from "@/lib/whatsapp";
import { enqueueIvaOutbox } from "@/lib/server/iva/queue";
import { isIvaQueueEnabled } from "@/lib/server/iva/queue-routing";
import { processDueAdminQuestions } from "@/lib/server/whatsapp-pending-questions";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!process.env.CRON_SECRET || request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  let pending;
  try { pending = await processDueAdminQuestions(); }
  catch (error) {
    console.error("[Nivi] Falha ao processar perguntas pendentes", error);
    pending = { found: 0, answered: 0, failed: 1 };
  }
  const timeout = Math.max(5, Number(process.env.WHATSAPP_CONVERSATION_TIMEOUT_MINUTES || 30));
  const cutoff = new Date(Date.now() - timeout * 60_000).toISOString();
  const supabase = createSupabaseAdmin();
  const { data: stale, error } = await supabase.from("whatsapp_conversations").select("id,participant_jid,evaluation_token").eq("status", "open").lt("last_message_at", cutoff).limit(100);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  let closed = 0;
  for (const conversation of stale || []) {
    const result = await supabase.from("whatsapp_conversations").update({ status: "closed", close_reason: "inatividade", closed_at: new Date().toISOString() }).eq("id", conversation.id).eq("status", "open");
    if (result.error) continue;
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://maistrilhasmenosestresse.com";
    const farewell = `Vou encerrar nosso atendimento por enquanto 😊\n\nQuando precisar, é só chamar novamente. Se puder, avalie como foi sua experiência:\n${conversationEvaluationUrl(conversation.evaluation_token, siteUrl)}`;
    if (isIvaQueueEnabled()) {
      await enqueueIvaOutbox({ key: `wa:conversation:${conversation.id}:inactive-close`, channel: "whatsapp",
        target: conversation.participant_jid, payload: { type: "text", text: farewell, conversationId: conversation.id } });
    } else await sendWhatsAppText(conversation.participant_jid, farewell);
    closed += 1;
  }
  return NextResponse.json({ ok: true, pending, closed });
}
