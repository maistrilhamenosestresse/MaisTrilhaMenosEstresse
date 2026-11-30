/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

import { NextResponse } from "next/server";
import {
  type AgendaMutationInput,
  parseAgendaMutation,
} from "@/lib/server/admin-agendas";
import { requireAdminUser } from "@/lib/server/auth";
import { assertSameOrigin, readJsonBody } from "@/lib/server/request";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
import { isArchivedTrailDate } from "@/lib/trails";
import { normalizeTrailGeoJson } from "@/lib/trail-map";

export async function POST(request: Request) {
  const originError = assertSameOrigin(request);
  if (originError) return originError;
  const auth = await requireAdminUser();
  if (auth.response) return auth.response;

  const parsed = await readJsonBody<AgendaMutationInput>(request, 2_000_000);
  if (parsed.response) return parsed.response;

  try {
    const agenda = parseAgendaMutation(parsed.data);
    if (
      !agenda.description || !agenda.meeting_point ||
      agenda.duration_hours === null || agenda.duration_hours <= 0 ||
      agenda.distance_km === null || agenda.distance_km <= 0 ||
      !agenda.images.length || !agenda.video_url || !agenda.flyer_url ||
      !String(parsed.data.difficulty ?? "").trim()
    ) {
      return NextResponse.json(
        { error: "Preencha todos os dados obrigatórios da trilha, flyer, galeria e vídeo promocional. O GPX pode ser anexado depois." },
        { status: 400 },
      );
    }
    if (
      parsed.data.gpx_geojson != null && parsed.data.gpx_geojson !== "" &&
      !normalizeTrailGeoJson(parsed.data.gpx_geojson)
    ) {
      return NextResponse.json({ error: "O arquivo GPX enviado não contém um percurso válido." }, { status: 400 });
    }
    if (isArchivedTrailDate(agenda.date)) {
      return NextResponse.json(
        { error: "Não é permitido cadastrar uma nova trilha com data encerrada" },
        { status: 400 },
      );
    }

    const supabase = createSupabaseAdmin();
    const { data, error } = await supabase
      .from("agendas")
      .insert(agenda)
      .select("*")
      .single();
    if (error || !data) {
      const code = error?.code || "UNKNOWN";
      console.error("agenda.create.failed", { code });
      const reason = code === "42703" || code === "PGRST204" ? "Configuração do banco desatualizada (verifique o Pix parcelado)." : code === "23514" ? "Um dos campos viola uma regra do banco (verifique formas de pagamento e dados da trilha)." : code === "23502" ? "Um campo obrigatório do banco não foi preenchido." : code === "23505" ? "Já existe um registro com os mesmos dados." : code === "42501" ? "O banco recusou a permissão de cadastro." : "Falha ao gravar os dados.";
      return NextResponse.json(
        { error: `Não foi possível cadastrar a trilha. ${reason} Código: ${code}` },
        { status: 400 },
      );
    }

    if (parsed.data.gpx_geojson != null && parsed.data.gpx_geojson !== "") {
      const { error: gpxError } = await supabase.from("trilha_gpx").insert({
        agenda_id: data.id,
        geojson: parsed.data.gpx_geojson,
      });
      if (gpxError) {
        await supabase.from("agendas").delete().eq("id", data.id);
        return NextResponse.json({ error: "Não foi possível salvar o mapa GPX da trilha" }, { status: 400 });
      }
    }

    await supabase.from("audit_logs").insert({
      actor_id: auth.user.id,
      actor_email: auth.user.email,
      action: "agenda.created",
      resource_type: "agenda",
      resource_id: data.id,
      metadata: { date: data.date, title: data.title },
    });
    return NextResponse.json({ agenda: data }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Dados inválidos" },
      { status: 400 },
    );
  }
}
