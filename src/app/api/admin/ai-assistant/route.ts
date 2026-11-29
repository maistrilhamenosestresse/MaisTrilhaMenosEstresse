import { NextResponse } from "next/server";
import { requireAdminRequest } from "@/lib/server/auth";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
import { assertSameOrigin, readJsonBody } from "@/lib/server/request";
import { createAndDeliverDailyReport, getAssistantSettings, recordOperationalEvent } from "@/lib/server/ai-operations";
import { sendWhatsAppText } from "@/lib/whatsapp";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const auth = await requireAdminRequest(request); if (auth.response) return auth.response;
  const supabase = createSupabaseAdmin();
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const [
    { data: settings, error },
    { data: reports },
    { count: eventCount },
    { data: participants },
    { data: conversations },
  ] = await Promise.all([
    supabase.from("ai_assistant_settings").select("*").eq("id", true).single(),
    supabase.from("ai_assistant_reports").select("id,report_type,period_start,period_end,summary,delivered_at,delivery_error").order("created_at", { ascending: false }).limit(8),
    supabase.from("ai_operational_events").select("id", { count: "exact", head: true }).gte("occurred_at", since),
    supabase.from("ai_group_participants").select("participant_jid,display_name,message_count,reaction_count,last_seen_at").order("message_count", { ascending: false }).limit(20),
    supabase.from("whatsapp_conversations").select("id,participant_jid,participant_name,group_jid,status,close_reason,started_at,last_message_at,closed_at,message_count").order("last_message_at", { ascending: false }).limit(30),
  ]);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({
    settings,
    reports: reports || [],
    monitoring: {
      eventCount: eventCount || 0,
      participants: participants || [],
    },
    conversations: conversations || [],
  });
}
export async function PUT(request: Request) {
  const originError = assertSameOrigin(request); if (originError) return originError;
  const auth = await requireAdminRequest(request); if (auth.response) return auth.response;
  const parsed = await readJsonBody<Record<string, unknown>>(request, 50_000); if (parsed.response) return parsed.response;
  const allowed = ["enabled", "monitoring_enabled", "wa_session_id", "monitored_group_jid", "admin_phone", "admin_group_jid", "command_prefix", "daily_report_time", "retention_days", "notify_purchase", "notify_support", "notify_comment", "personality_prompt", "training_notes", "admin_offline", "admin_offline_until", "moderation_enabled", "moderation_words"];
  const update = Object.fromEntries(Object.entries(parsed.data).filter(([key]) => allowed.includes(key)));
  if (typeof update.admin_phone === "string") { const digits = update.admin_phone.replace(/\D/g, ""); update.admin_phone = digits ? (digits.startsWith("55") ? digits : `55${digits}`) : null; }
  update.timezone = "America/Sao_Paulo"; update.updated_at = new Date().toISOString(); update.updated_by = auth.user.id;
  const { data, error } = await createSupabaseAdmin().from("ai_assistant_settings").update(update).eq("id", true).select("*").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ settings: data });
}

export async function POST(request: Request) {
  const originError = assertSameOrigin(request); if (originError) return originError;
  const auth = await requireAdminRequest(request); if (auth.response) return auth.response;
  const parsed = await readJsonBody<{ action?: string }>(request, 10_000); if (parsed.response) return parsed.response;
  const action = String(parsed.data.action || ""); const now = new Date(); const testId = `test:${action}:${now.getTime()}`;
  if (action === "test-site") await recordOperationalEvent({ source: "site", event_type: "page.view", external_id: testId, actor_id: "painel-admin", content: "/teste-monitoramento", metadata: { test: true } });
  else if (action === "test-purchase") await recordOperationalEvent({ source: "checkout", event_type: "purchase.completed", external_id: testId, actor_name: "Cliente de teste", content: "Pedido simulado pelo painel", metadata: { test: true, paidValue: 149.9 } });
  else if (action === "test-support") await recordOperationalEvent({ source: "support", event_type: "support.requested", external_id: testId, actor_name: "Visitante de teste", content: "Solicitação simulada pelo painel", metadata: { test: true } });
  else if (action === "test-whatsapp") { const settings = await getAssistantSettings(); if (!settings.admin_phone) return NextResponse.json({ error: "Configure o WhatsApp destinatário" }, { status: 400 }); const sent = await sendWhatsAppText(settings.admin_phone, "✅ Teste do Assistente Mais Trilha: este é o número configurado para receber relatórios diários."); if (!sent) return NextResponse.json({ error: "O WA-AKG recusou o envio" }, { status: 502 }); }
  else if (action === "generate-report") { const settings = await getAssistantSettings(); const localDate = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now); const result = await createAndDeliverDailyReport(settings, localDate); if (!result.delivered) return NextResponse.json({ error: "Relatório criado, mas o WhatsApp não confirmou o envio" }, { status: 502 }); return NextResponse.json({ ok: true, delivered: true }); }
  else return NextResponse.json({ error: "Ação inválida" }, { status: 400 });
  return NextResponse.json({ ok: true });
}
