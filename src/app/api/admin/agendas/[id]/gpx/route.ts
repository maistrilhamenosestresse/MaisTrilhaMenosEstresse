import { NextResponse } from "next/server";
import { requireAdminUser } from "@/lib/server/auth";
import { assertSameOrigin, readJsonBody } from "@/lib/server/request";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
import { isValidAgendaId } from "@/lib/server/admin-agendas";
import { normalizeTrailGeoJson } from "@/lib/trail-map";

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const originError = assertSameOrigin(request);
  if (originError) return originError;
  const auth = await requireAdminUser();
  if (auth.response) return auth.response;
  const { id } = await context.params;
  if (!isValidAgendaId(id)) return NextResponse.json({ error: "Trilha inválida." }, { status: 400 });
  const parsed = await readJsonBody<{ geojson?: unknown }>(request, 5_000_000);
  if (parsed.response) return parsed.response;
  if (!normalizeTrailGeoJson(parsed.data.geojson)) return NextResponse.json({ error: "O GPX não contém um percurso válido." }, { status: 400 });
  const supabase = createSupabaseAdmin();
  const { data: agenda } = await supabase.from("agendas").select("id,title").eq("id", id).maybeSingle();
  if (!agenda) return NextResponse.json({ error: "Trilha não encontrada." }, { status: 404 });
  const { data: current } = await supabase.from("trilha_gpx").select("id").eq("agenda_id", id).maybeSingle();
  const result = current
    ? await supabase.from("trilha_gpx").update({ geojson: parsed.data.geojson }).eq("id", current.id)
    : await supabase.from("trilha_gpx").insert({ agenda_id: id, geojson: parsed.data.geojson });
  if (result.error) return NextResponse.json({ error: "Não foi possível salvar o mapa da trilha." }, { status: 400 });
  await supabase.from("audit_logs").insert({ actor_id: auth.user.id, actor_email: auth.user.email, action: "agenda.gpx.updated", resource_type: "agenda", resource_id: id, metadata: { title: agenda.title } });
  return NextResponse.json({ success: true });
}
