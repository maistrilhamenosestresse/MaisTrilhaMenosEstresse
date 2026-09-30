import { NextResponse } from "next/server";
import { requireAdminUser } from "@/lib/server/auth";
import { assertSameOrigin, readJsonBody } from "@/lib/server/request";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";

export async function GET() {
  const auth = await requireAdminUser();
  if (auth.response) return auth.response;
  const supabase = createSupabaseAdmin();
  const [{ data: campaign }, { data: claims }] = await Promise.all([
    supabase.from("hidden_trail_campaigns").select("*").order("updated_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("hidden_trail_claims").select("id,claim_code,status,person_name,created_at,redeemed_at").order("created_at", { ascending: false }).limit(100),
  ]);
  return NextResponse.json({ campaign, claims: claims || [] });
}

export async function PUT(request: Request) {
  const originError = assertSameOrigin(request);
  if (originError) return originError;
  const auth = await requireAdminUser();
  if (auth.response) return auth.response;
  const parsed = await readJsonBody<Record<string, unknown>>(request, 30_000);
  if (parsed.response) return parsed.response;
  const agendaId = String(parsed.data.agenda_id || "");
  const limit = Number(parsed.data.redemption_limit);
  const contactName = String(parsed.data.contact_name || "").trim().slice(0, 100);
  const phone = String(parsed.data.whatsapp_number || "").replace(/\D/g, "").slice(0, 15);
  const message = String(parsed.data.whatsapp_message || "").trim().slice(0, 500);
  const discountLabel = String(parsed.data.discount_label || "").trim().slice(0, 120);
  const discountPercent = Number(parsed.data.discount_percent);
  if (!agendaId || !Number.isInteger(limit) || limit < 1 || !Number.isFinite(discountPercent) || discountPercent <= 0 || discountPercent > 99 || !contactName || phone.length < 10 || !message || !discountLabel) {
    return NextResponse.json({ error: "Preencha corretamente todos os dados da trilha escondida." }, { status: 400 });
  }
  const supabase = createSupabaseAdmin();
  const { data: agenda } = await supabase.from("agendas").select("id").eq("id", agendaId).maybeSingle();
  if (!agenda) return NextResponse.json({ error: "Selecione uma trilha cadastrada válida." }, { status: 400 });
  const { data: current } = await supabase.from("hidden_trail_campaigns").select("id").order("updated_at", { ascending: false }).limit(1).maybeSingle();
  const payload = { agenda_id: agendaId, active: Boolean(parsed.data.active), redemption_limit: limit, discount_percent: discountPercent, contact_name: contactName, whatsapp_number: phone, whatsapp_message: message, discount_label: discountLabel, updated_at: new Date().toISOString() };
  const result = current
    ? await supabase.from("hidden_trail_campaigns").update(payload).eq("id", current.id).select("*").single()
    : await supabase.from("hidden_trail_campaigns").insert(payload).select("*").single();
  if (result.error) return NextResponse.json({ error: "Não foi possível salvar a campanha. Verifique se já existe outra campanha ativa." }, { status: 400 });
  await supabase.from("audit_logs").insert({ actor_id: auth.user.id, actor_email: auth.user.email, action: "hidden_trail.updated", resource_type: "hidden_trail_campaign", resource_id: result.data.id, metadata: payload });
  return NextResponse.json({ campaign: result.data });
}
