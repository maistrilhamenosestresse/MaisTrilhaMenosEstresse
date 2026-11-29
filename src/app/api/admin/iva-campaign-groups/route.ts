import { NextResponse } from "next/server";
import { requireAdminRequest } from "@/lib/server/auth";
import { hasAdminSensitiveUnlock } from "@/lib/server/admin-sensitive-session";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
import { getWhatsAppGroupInfo, getWhatsAppGroupParticipants, listWhatsAppGroups } from "@/lib/whatsapp";

function validGroupJid(value: unknown): value is string {
  return typeof value === "string" && /^\d{10,20}@g\.us$/.test(value);
}

export async function GET(request: Request) {
  const auth = await requireAdminRequest(request);
  if (auth.response) return auth.response;
  if (!(await hasAdminSensitiveUnlock(auth.user.id))) {
    return NextResponse.json({ error: "Confirme a sessão sensível no painel." }, { status: 403 });
  }
  const [groups, selected] = await Promise.all([
    listWhatsAppGroups(),
    createSupabaseAdmin().from("iva_commercial_group_selection")
      .select("group_jid,group_name,participant_count,verified_at,active")
      .eq("scope", "default").maybeSingle(),
  ]);
  return NextResponse.json({ groups, selected: selected.data || null });
}

export async function POST(request: Request) {
  const auth = await requireAdminRequest(request);
  if (auth.response) return auth.response;
  if (!(await hasAdminSensitiveUnlock(auth.user.id))) {
    return NextResponse.json({ error: "Confirme a sessão sensível no painel." }, { status: 403 });
  }
  const body = await request.json().catch(() => null) as { groupJid?: unknown } | null;
  if (!validGroupJid(body?.groupJid)) {
    return NextResponse.json({ error: "JID de grupo inválido." }, { status: 400 });
  }
  const info = await getWhatsAppGroupInfo(body.groupJid);
  if (!info?.subject) {
    return NextResponse.json({ error: "O grupo não está disponível na sessão WA-AKG conectada." }, { status: 409 });
  }
  const participants = await getWhatsAppGroupParticipants(body.groupJid);
  const row = {
    scope: "default",
    group_jid: body.groupJid,
    group_name: info.subject,
    participant_count: participants.length,
    selected_by: auth.user.id,
    verified_at: new Date().toISOString(),
    active: true,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await createSupabaseAdmin().from("iva_commercial_group_selection")
    .upsert(row, { onConflict: "scope" })
    .select("group_jid,group_name,participant_count,verified_at,active").single();
  if (error) return NextResponse.json({ error: "Não foi possível persistir a seleção do grupo." }, { status: 500 });
  return NextResponse.json({ selected: data });
}

