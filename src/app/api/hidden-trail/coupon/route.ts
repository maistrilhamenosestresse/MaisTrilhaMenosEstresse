import { NextResponse } from "next/server";
import { assertSameOrigin, readJsonBody } from "@/lib/server/request";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";

export async function POST(request: Request) {
  const originError = assertSameOrigin(request);
  if (originError) return originError;
  const rateLimit = await enforceRateLimit(request, "hidden-trail-coupon", 15, 3600);
  if (rateLimit) return rateLimit;
  const parsed = await readJsonBody<{ code?: string; agendaIds?: string[] }>(request, 10_000);
  if (parsed.response) return parsed.response;
  const code = String(parsed.data.code || "").trim().toUpperCase();
  const agendaIds = [...new Set(parsed.data.agendaIds || [])].filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  if (!/^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(code) || !agendaIds.length) return NextResponse.json({ error: "Código inválido." }, { status: 400 });
  if (!/^MT-[A-Z0-9]{8}$/.test(code)) {
    const { data: promo, error } = await createSupabaseAdmin().from("sale_coupons").select("*, agendas(title)").eq("code",code).eq("active",true).maybeSingle();
    if (error || !promo || (promo.expires_at && Date.parse(promo.expires_at)<=Date.now()) || !agendaIds.includes(promo.agenda_id)) return NextResponse.json({error:"Cupom inválido, vencido ou não aplicável."},{status:404});
    const agenda = Array.isArray(promo.agendas) ? promo.agendas[0] : promo.agendas;
    return NextResponse.json({valid:true,code,agendaId:promo.agenda_id,trailTitle:agenda?.title || "Aventura",discountPercent:Number(promo.discount_percent)});
  }
  const { data: claim } = await createSupabaseAdmin().from("hidden_trail_claims")
    .select("claim_code,status,campaign_id,hidden_trail_campaigns(agenda_id,discount_percent,agendas(title))")
    .eq("claim_code", code).maybeSingle();
  const campaign = Array.isArray(claim?.hidden_trail_campaigns) ? claim.hidden_trail_campaigns[0] : claim?.hidden_trail_campaigns;
  if (!claim || claim.status === "cancelled" || claim.status === "redeemed") return NextResponse.json({ error: claim?.status === "redeemed" ? "Este cupom já foi utilizado." : "Cupom não encontrado." }, { status: 404 });
  if (!campaign || !agendaIds.includes(campaign.agenda_id)) return NextResponse.json({ error: "Este cupom vale somente para a trilha escondida selecionada." }, { status: 409 });
  const agenda = Array.isArray(campaign.agendas) ? campaign.agendas[0] : campaign.agendas;
  return NextResponse.json({ valid: true, code, agendaId: campaign.agenda_id, trailTitle: agenda?.title || "Trilha escondida", discountPercent: Number(campaign.discount_percent) });
}
