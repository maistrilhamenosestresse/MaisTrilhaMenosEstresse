import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { assertSameOrigin, readJsonBody } from "@/lib/server/request";

export async function POST(request: Request) {
  const originError = assertSameOrigin(request);
  if (originError) return originError;
  const rateLimit = await enforceRateLimit(request, "conversation-feedback", 20, 3600);
  if (rateLimit) return rateLimit;
  try {
    const parsed = await readJsonBody<{ token?: string; rating?: number; comment?: string }>(request, 10_000);
    if (parsed.response) return parsed.response;
    const body = parsed.data;
    const token = String(body.token || "").trim();
    if (token.length > 200) return NextResponse.json({ error: "Atendimento não encontrado." }, { status: 404 });
    const rating = Number(body.rating);
    if (!token || !Number.isInteger(rating) || rating < 1 || rating > 5) return NextResponse.json({ error: "Informe uma nota de 1 a 5." }, { status: 400 });
    const supabase = createSupabaseAdmin();
    const { data: conversation } = await supabase.from("whatsapp_conversations").select("id").eq("evaluation_token", token).maybeSingle();
    if (!conversation) return NextResponse.json({ error: "Atendimento não encontrado." }, { status: 404 });
    const { error } = await supabase.from("whatsapp_conversation_ratings").upsert({ conversation_id: conversation.id, token, rating, comment: String(body.comment || "").slice(0, 2000) || null }, { onConflict: "token" });
    if (error) { console.error("Falha ao salvar avaliação de atendimento", error.code); return NextResponse.json({ error: "Não foi possível registrar a avaliação." }, { status: 500 }); }
    return NextResponse.json({ ok: true });
  } catch { return NextResponse.json({ error: "Não foi possível registrar a avaliação." }, { status: 400 }); }
}
