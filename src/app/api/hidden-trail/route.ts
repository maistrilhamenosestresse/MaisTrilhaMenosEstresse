import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
import { requireServerEnv } from "@/lib/server/env";
import { assertSameOrigin } from "@/lib/server/request";
import { enforceRateLimit } from "@/lib/server/rate-limit";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = createSupabaseAdmin();
  const { data } = await supabase.from("hidden_trail_campaigns")
    .select("id,redemption_limit,discount_label,contact_name,agenda_id,agendas(id,title,flyer_url,images)")
    .eq("active", true).maybeSingle();
  if (!data) return NextResponse.json({ available: false }, { headers: { "Cache-Control": "no-store" } });
  const { count } = await supabase.from("hidden_trail_claims").select("id", { count: "exact", head: true })
    .eq("campaign_id", data.id).neq("status", "cancelled");
  const agenda = Array.isArray(data.agendas) ? data.agendas[0] : data.agendas;
  return NextResponse.json({
    available: (count || 0) < data.redemption_limit,
    trail: agenda ? { id: agenda.id, title: agenda.title, image: agenda.flyer_url || agenda.images?.[0] || null } : null,
    discountLabel: data.discount_label,
    contactName: data.contact_name,
    remaining: Math.max(0, data.redemption_limit - (count || 0)),
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const originError = assertSameOrigin(request);
  if (originError) return originError;
  const rateLimit = await enforceRateLimit(request, "hidden-trail-claim", 5, 3600);
  if (rateLimit) return rateLimit;
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
  const ipHash = createHash("sha256").update(`${requireServerEnv("RATE_LIMIT_SECRET")}:${ip}`).digest("hex");
  const admin = createSupabaseAdmin();
  const { data, error } = await admin.rpc("claim_hidden_trail", {
    p_ip_hash: ipHash,
    p_user_agent: request.headers.get("user-agent") || "unknown",
  });
  if (error) return NextResponse.json({ error: "Não foi possível registrar a descoberta." }, { status: 500 });
  if (!data?.available) return NextResponse.json({ available: false, exhausted: data?.reason === "exhausted" }, { status: 409 });
  const { data: agenda } = await admin
    .from("agendas")
    .select("title")
    .eq("id", data.agendaId)
    .maybeSingle();

  const trailName = agenda?.title?.trim() || data.agendaId;
  const message = `${data.message}\n\nTrilha: ${trailName}\nIdentificação: ${data.claimCode}`;
  return NextResponse.json({ ...data, whatsappUrl: `https://wa.me/${String(data.whatsappNumber).replace(/\D/g, "")}?text=${encodeURIComponent(message)}` });
}
