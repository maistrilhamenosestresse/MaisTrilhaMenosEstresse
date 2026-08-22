/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

import { CreateCollectionCommand, IndexFacesCommand } from "@aws-sdk/client-rekognition";
import { NextResponse } from "next/server";
import { rekognitionClient } from "@/lib/aws";
import {
  albumMediaType,
  parseAlbumFaceIds,
  parseVideoAnalysis,
  serializeVideoAnalysis,
} from "@/lib/album-media";
import { requireAdminUser } from "@/lib/server/auth";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
import { assertSameOrigin, readJsonBody } from "@/lib/server/request";

type VideoFrameInput = {
  agendaId?: string;
  mediaId?: string;
  imageBase64?: string;
  frameIndex?: number;
  finalize?: boolean;
};

export async function POST(request: Request) {
  const originError = assertSameOrigin(request);
  if (originError) return originError;
  const auth = await requireAdminUser();
  if (auth.response) return auth.response;

  const parsed = await readJsonBody<VideoFrameInput>(request, 2_500_000);
  if (parsed.response) return parsed.response;
  const agendaId = String(parsed.data.agendaId || "");
  const mediaId = String(parsed.data.mediaId || "");
  const frameIndex = Number(parsed.data.frameIndex || 0);
  const imageBase64 = String(parsed.data.imageBase64 || "");
  if (!isUuid(agendaId) || !isUuid(mediaId) || !Number.isInteger(frameIndex) || frameIndex < 0 || frameIndex > 30) {
    return NextResponse.json({ error: "Vídeo ou trilha inválida" }, { status: 400 });
  }
  const base64 = imageBase64.replace(/^data:image\/jpeg;base64,/i, "");
  const frame = Buffer.from(base64, "base64");
  if (!frame.length || frame.length > 1_800_000 || frame[0] !== 0xff || frame[1] !== 0xd8) {
    return NextResponse.json({ error: "Quadro do vídeo inválido" }, { status: 400 });
  }

  const supabase = createSupabaseAdmin();
  const { data: media, error } = await supabase
    .from("fotos_trilhas")
    .select("id, agenda_id, aws_key, aws_url, aws_face_id")
    .eq("id", mediaId)
    .eq("agenda_id", agendaId)
    .maybeSingle();
  if (error || !media || albumMediaType(media.aws_key, media.aws_url) !== "video") {
    return NextResponse.json({ error: "Vídeo não encontrado neste álbum" }, { status: 404 });
  }

  const collectionId = `trilha_${agendaId.replace(/-/g, "_")}`;
  try {
    await rekognitionClient.send(new CreateCollectionCommand({ CollectionId: collectionId }));
  } catch (collectionError: any) {
    if (collectionError?.name !== "ResourceAlreadyExistsException") throw collectionError;
  }

  try {
    const indexed = await rekognitionClient.send(new IndexFacesCommand({
      CollectionId: collectionId,
      Image: { Bytes: frame },
      ExternalImageId: `video_${mediaId.replace(/-/g, "_")}_${frameIndex}`,
      MaxFaces: 30,
      QualityFilter: "AUTO",
      DetectionAttributes: ["DEFAULT"],
    }));
    const currentFaceIds = parseAlbumFaceIds(media.aws_face_id);
    const newFaceIds = (indexed.FaceRecords || [])
      .map((record) => record.Face?.FaceId)
      .filter((id): id is string => Boolean(id));
    const previousAnalysis = parseVideoAnalysis(media.aws_face_id);
    const previousMax = previousAnalysis?.maxFaces || 0;
    const maxFaces = Math.max(previousMax, newFaceIds.length);
    const previousMin = previousAnalysis?.minPositiveFaces || 0;
    const minPositiveFaces = newFaceIds.length > 0
      ? (previousMin > 0 ? Math.min(previousMin, newFaceIds.length) : newFaceIds.length)
      : previousMin;
    const allFaceIds = [...new Set([...currentFaceIds, ...newFaceIds])];
    const finalStatus = parsed.data.finalize === true ? "analyzed" : "processing";
    const { error: updateError } = await supabase
      .from("fotos_trilhas")
      .update({ aws_face_id: serializeVideoAnalysis(allFaceIds, maxFaces, minPositiveFaces, finalStatus) })
      .eq("id", mediaId)
      .eq("agenda_id", agendaId);
    if (updateError) throw updateError;

    return NextResponse.json({
      success: true,
      facesInFrame: newFaceIds.length,
      facesIndexed: allFaceIds.length,
      maxFaces,
      minPositiveFaces,
      analyzed: finalStatus === "analyzed",
    });
  } catch (indexError) {
    console.error("Falha ao reconhecer rostos no vídeo:", indexError);
    return NextResponse.json({ error: "Não foi possível analisar este trecho do vídeo" }, { status: 500 });
  }
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
