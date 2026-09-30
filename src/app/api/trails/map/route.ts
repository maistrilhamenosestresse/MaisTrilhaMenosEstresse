import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ids = [...new Set((new URL(request.url).searchParams.get("ids") || "").split(","))]
    .filter((id) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))
    .slice(0, 30);
  if (!ids.length) return NextResponse.json({ routes: [] }, { headers: { "Cache-Control": "no-store" } });
  const { data, error } = await createSupabaseAdmin().from("trilha_gpx").select("agenda_id,geojson").in("agenda_id", ids);
  if (error) return NextResponse.json({ error: "Não foi possível consultar os percursos." }, { status: 500 });
  return NextResponse.json({ routes: data || [] }, { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" } });
}
