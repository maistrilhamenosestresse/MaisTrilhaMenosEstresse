/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

import { NextResponse } from "next/server";
import { rekognitionClient, BUCKET_NAME } from "@/lib/aws";
import { CreateCollectionCommand, IndexFacesCommand } from "@aws-sdk/client-rekognition";
import { requireAdminUser } from "@/lib/server/auth";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
import { assertSameOrigin, readJsonBody } from "@/lib/server/request";

export async function POST(req: Request) {
  const originError = assertSameOrigin(req);
  if (originError) return originError;
  const auth = await requireAdminUser();
  if (auth.response) return auth.response;

  try {
    const parsed = await readJsonBody<{ agendaId?: string; objectKey?: string; contentType?: string }>(req, 50_000);
    if (parsed.response) return parsed.response;
    const { agendaId, objectKey } = parsed.data;
    const contentType = String(parsed.data.contentType || '').toLowerCase();

    if (!agendaId || !objectKey || !contentType) {
      return NextResponse.json({ error: "Missing parameters" }, { status: 400 });
    }
    if (!/^[0-9a-f-]{36}$/i.test(agendaId) || !objectKey.startsWith(`trilhas/${agendaId}/`)) {
      return NextResponse.json({ error: "Arquivo ou trilha inválida" }, { status: 400 });
    }

    const publicUrl = `https://${BUCKET_NAME}.s3.${process.env.AWS_REGION || 'us-east-1'}.amazonaws.com/${objectKey}`;
    const supabase = createSupabaseAdmin();

    // Vídeos pertencem ao álbum, mas não são enviados ao Rekognition Image.
    if (contentType.startsWith('video/')) {
      const { data: dbData, error: dbError } = await supabase
        .from('fotos_trilhas')
        .insert({ agenda_id: agendaId, aws_url: publicUrl, aws_key: objectKey, aws_face_id: null })
        .select('id')
        .single();
      if (dbError) throw dbError;
      return NextResponse.json({ success: true, dbId: dbData.id, facesIndexed: 0, mediaType: 'video' });
    }

    if (!['image/jpeg', 'image/png'].includes(contentType)) {
      return NextResponse.json({ error: "O reconhecimento facial aceita fotos JPG ou PNG" }, { status: 415 });
    }

    const collectionId = `trilha_${agendaId.replace(/-/g, '_')}`;

    // 1. Tenta criar a Collection (se falhar porque já existe, tudo bem)
    try {
      await rekognitionClient.send(new CreateCollectionCommand({ CollectionId: collectionId }));
    } catch (e: any) {
      if (e.name !== 'ResourceAlreadyExistsException') {
        console.warn("Aviso ao criar collection:", e.message);
      }
    }

    // 2. Indexa a foto (encontra os rostos na foto do S3)
    const indexCommand = new IndexFacesCommand({
      CollectionId: collectionId,
      Image: {
        S3Object: {
          Bucket: BUCKET_NAME,
          Name: objectKey,
        },
      },
      ExternalImageId: objectKey.replace(/[^a-zA-Z0-9_.\-:]/g, '_').substring(0, 255), // sanitização exigida pela AWS
      MaxFaces: 30,
      QualityFilter: "AUTO",
      DetectionAttributes: ["DEFAULT"],
    });

    const indexRes = await rekognitionClient.send(indexCommand);

    // 3. Salva a foto no Supabase vinculando os FaceIds encontrados
    const faceIds = indexRes.FaceRecords?.map((f) => f.Face?.FaceId).filter(Boolean) || [];

    const { data: dbData, error: dbError } = await supabase
      .from('fotos_trilhas')
      .insert({
        agenda_id: agendaId,
        aws_url: publicUrl,
        aws_key: objectKey,
        aws_face_id: faceIds.join(','), // Salva todos os rostos encontrados nesta foto
      })
      .select('id')
      .single();

    if (dbError) throw dbError;

    return NextResponse.json({ success: true, dbId: dbData.id, facesIndexed: faceIds.length });

  } catch (error: any) {
    console.error("Erro no index-faces:", error);
    return NextResponse.json({ error: 'Não foi possível indexar as fotos agora' }, { status: 500 });
  }
}
