import { NextResponse } from "next/server";
import { requireAdminUser } from "@/lib/server/auth";
import {
  cleanIneaText,
  createIneaCampaignToken,
  hashIneaCampaignToken,
  isUuid,
} from "@/lib/server/inea-signatures";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { assertSameOrigin, readJsonBody } from "@/lib/server/request";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";

export const dynamic = "force-dynamic";

type CampaignInput = {
  agendaId?: unknown;
  title?: unknown;
  guideName?: unknown;
  guideRegistration?: unknown;
  visitDate?: unknown;
  maxSignatures?: unknown;
  expiresAt?: unknown;
};

type CampaignPatch = {
  id?: unknown;
  action?: unknown;
  active?: unknown;
};

export async function GET() {
  const auth = await requireAdminUser();
  if (auth.response) return auth.response;
  const supabase = createSupabaseAdmin();
  const today = new Date().toISOString().slice(0, 10);
  const [campaignResult, signatureResult, agendaResult] = await Promise.all([
    supabase.from("inea_signing_campaigns")
      .select("id, agenda_id, title, guide_name, guide_registration, visit_date, max_signatures, active, expires_at, created_at")
      .order("visit_date", { ascending: false }),
    supabase.from("inea_visitor_signatures")
      .select("id, campaign_id, full_name, email, rg, cpf, phone, signed_at, document_hash, signed_pdf_sha256")
      .order("signed_at", { ascending: true }),
    supabase.from("agendas").select("id, title, date, meeting_point").gte("date", today).order("date"),
  ]);
  if (campaignResult.error || signatureResult.error || agendaResult.error) {
    return NextResponse.json({ error: "Não foi possível carregar os termos do INEA" }, { status: 500 });
  }

  const signaturesByCampaign = new Map<string, unknown[]>();
  for (const signature of signatureResult.data || []) {
    const rows = signaturesByCampaign.get(signature.campaign_id) || [];
    rows.push(signature);
    signaturesByCampaign.set(signature.campaign_id, rows);
  }
  return NextResponse.json({
    campaigns: (campaignResult.data || []).map((campaign) => ({
      ...campaign,
      signatures: signaturesByCampaign.get(campaign.id) || [],
    })),
    agendas: agendaResult.data || [],
  });
}

export async function POST(request: Request) {
  const originError = assertSameOrigin(request);
  if (originError) return originError;
  const auth = await requireAdminUser();
  if (auth.response) return auth.response;
  const limited = await enforceRateLimit(request, `admin-inea-create:${auth.user.id}`, 20, 60 * 60);
  if (limited) return limited;
  const parsed = await readJsonBody<CampaignInput>(request, 20_000);
  if (parsed.response) return parsed.response;

  const input = validateCampaign(parsed.data);
  if ("error" in input) return NextResponse.json({ error: input.error }, { status: 400 });
  const supabase = createSupabaseAdmin();
  let title = input.title;
  if (input.agendaId) {
    const { data: agenda } = await supabase.from("agendas").select("id, title, date").eq("id", input.agendaId).maybeSingle();
    if (!agenda) return NextResponse.json({ error: "Trilha não encontrada" }, { status: 404 });
    title ||= agenda.title;
  }
  if (!title) return NextResponse.json({ error: "Informe a trilha ou o nome da saída" }, { status: 400 });

  const token = createIneaCampaignToken();
  const { data: campaign, error } = await supabase.from("inea_signing_campaigns").insert({
    agenda_id: input.agendaId,
    title,
    guide_name: input.guideName,
    guide_registration: input.guideRegistration || null,
    visit_date: input.visitDate,
    max_signatures: input.maxSignatures,
    token_hash: hashIneaCampaignToken(token),
    expires_at: input.expiresAt,
    created_by: auth.user.id,
  }).select("id").single();
  if (error || !campaign) {
    return NextResponse.json({ error: "Não foi possível criar o link de assinatura" }, { status: 400 });
  }
  await supabase.from("audit_logs").insert({
    actor_id: auth.user.id,
    actor_email: auth.user.email,
    action: "inea.campaign_created",
    resource_type: "inea_signing_campaign",
    resource_id: campaign.id,
    metadata: { title, visit_date: input.visitDate, max_signatures: input.maxSignatures },
  });
  return NextResponse.json({
    id: campaign.id,
    signingUrl: `${new URL(request.url).origin}/inea/saco-bravo/${token}`,
  }, { status: 201 });
}

export async function PATCH(request: Request) {
  const originError = assertSameOrigin(request);
  if (originError) return originError;
  const auth = await requireAdminUser();
  if (auth.response) return auth.response;
  const parsed = await readJsonBody<CampaignPatch>(request, 5_000);
  if (parsed.response) return parsed.response;
  const id = String(parsed.data.id || "");
  const action = String(parsed.data.action || "");
  if (!isUuid(id) || !["rotate", "active"].includes(action)) {
    return NextResponse.json({ error: "Ação inválida" }, { status: 400 });
  }
  const supabase = createSupabaseAdmin();
  if (action === "rotate") {
    const token = createIneaCampaignToken();
    const { error } = await supabase.from("inea_signing_campaigns")
      .update({ token_hash: hashIneaCampaignToken(token), active: true, updated_at: new Date().toISOString() })
      .eq("id", id);
    if (error) return NextResponse.json({ error: "Não foi possível gerar outro link" }, { status: 400 });
    await recordPatchAudit(auth.user, id, "inea.campaign_link_rotated", {});
    return NextResponse.json({ signingUrl: `${new URL(request.url).origin}/inea/saco-bravo/${token}` });
  }

  const active = parsed.data.active === true;
  const { error } = await supabase.from("inea_signing_campaigns")
    .update({ active, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return NextResponse.json({ error: "Não foi possível alterar o status" }, { status: 400 });
  await recordPatchAudit(auth.user, id, "inea.campaign_status_changed", { active });
  return NextResponse.json({ success: true, active });
}

function validateCampaign(input: CampaignInput) {
  const agendaId = cleanIneaText(input.agendaId, 40);
  const title = cleanIneaText(input.title, 150);
  const guideName = cleanIneaText(input.guideName, 150);
  const guideRegistration = cleanIneaText(input.guideRegistration, 80);
  const visitDate = cleanIneaText(input.visitDate, 10);
  const expiresAt = cleanIneaText(input.expiresAt, 40);
  const maxSignatures = Number(input.maxSignatures);
  if (agendaId && !isUuid(agendaId)) return { error: "Trilha inválida" };
  if (guideName.length < 3) return { error: "Informe o nome completo do guia" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(visitDate)) return { error: "Informe a data da visita" };
  if (!Number.isInteger(maxSignatures) || maxSignatures < 1 || maxSignatures > 19) return { error: "O limite deve ficar entre 1 e 19 participantes" };
  const expiryDate = new Date(expiresAt);
  if (!expiresAt || Number.isNaN(expiryDate.getTime()) || expiryDate <= new Date()) return { error: "Informe uma validade futura para o link" };
  return { agendaId: agendaId || null, title, guideName, guideRegistration, visitDate, maxSignatures, expiresAt: expiryDate.toISOString() };
}

async function recordPatchAudit(user: { id: string; email?: string }, id: string, action: string, metadata: Record<string, unknown>) {
  await createSupabaseAdmin().from("audit_logs").insert({
    actor_id: user.id,
    actor_email: user.email,
    action,
    resource_type: "inea_signing_campaign",
    resource_id: id,
    metadata,
  });
}
