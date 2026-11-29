import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";

export async function POST(request: Request) {
  try {
    const body = await request.json() as { token?: string; rating?: number; comment?: string };
    const token = String(body.token || "").trim();
    const rating = Number(body.rating);
    if (!token || !Number.isInteger(rating) || rating < 1 || rating > 5) return NextResponse.json({ error: "Informe uma nota de 1 a 5." }, { status: 400 });
    const supabase = createSupabaseAdmin();
    const { data: conversation } = await supabase.from("whatsapp_conversations").select("id").eq("evaluation_token", token).maybeSingle();
    if (!conversation) return NextResponse.json({ error: "Atendimento não encontrado." }, { status: 404 });
    const { error } = await supabase.from("whatsapp_conversation_ratings").upsert({ conversation_id: conversation.id, token, rating, comment: String(body.comment || "").slice(0, 2000) || null }, { onConflict: "token" });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  } catch { return NextResponse.json({ error: "Não foi possível registrar a avaliação." }, { status: 400 }); }
}
