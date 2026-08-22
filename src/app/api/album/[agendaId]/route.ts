/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

import { NextResponse } from "next/server";
import { s3Client, BUCKET_NAME } from "@/lib/aws";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { requireAgendaCustomer } from "@/lib/server/auth";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
import { classifyAlbumMedia } from "@/lib/album-media";

export async function GET(
  req: Request,
  context: { params: Promise<{ agendaId: string }> }
) {
  try {
    const { agendaId } = await context.params;
    const searchParams = new URL(req.url).searchParams;
    const mediaFilter = searchParams.get("media") === "videos" ? "videos" : "photos";
    const requestedOffset = Number.parseInt(searchParams.get("offset") || "0", 10);
    const requestedPageSize = Number.parseInt(searchParams.get("limit") || "16", 10);
    const offset = Number.isFinite(requestedOffset) ? Math.max(0, requestedOffset) : 0;
    const pageSize = Number.isFinite(requestedPageSize)
      ? Math.min(32, Math.max(8, requestedPageSize))
      : 16;

    if (!agendaId) {
      return NextResponse.json({ error: "Missing agendaId" }, { status: 400 });
    }

    const auth = await requireAgendaCustomer(agendaId);
    if (auth.response) return auth.response;

    const { data, error } = await createSupabaseAdmin()
      .from('fotos_trilhas')
      .select('id, aws_key, aws_url, aws_face_id, original_aws_key')
      .eq('agenda_id', agendaId)
      .order('id', { ascending: false });

    if (error) throw error;

    const stats = {
      total: 0,
      publicMedia: 0,
      searchablePhotos: 0,
      searchableVideos: 0,
      landscapes: 0,
      groups: 0,
      privatePortraits: 0,
      videos: 0,
    };
    const publicPhotos = (data || []).filter((photo) => {
      const classification = classifyAlbumMedia(photo);
      stats.total += 1;
      if (classification.type === "video") {
        stats.videos += 1;
        if (classification.searchable) stats.searchableVideos += 1;
      } else if (classification.searchable) {
        stats.searchablePhotos += 1;
      }
      if (classification.privacyClass === "landscape") {
        stats.landscapes += 1;
      } else if (classification.privacyClass === "large-group") {
        stats.groups += 1;
      } else {
        stats.privatePortraits += 1;
      }
      if (classification.isPublic) stats.publicMedia += 1;
      return classification.isPublic;
    });

    const publicImages = publicPhotos.filter((photo) => classifyAlbumMedia(photo).type === "image");
    const publicVideos = publicPhotos.filter((photo) => classifyAlbumMedia(photo).type === "video");
    const filteredMedia = mediaFilter === "videos" ? publicVideos : publicImages;
    const page = filteredMedia.slice(offset, offset + pageSize);

    const photosWithSignedUrls = await Promise.all(
      page.map(async (foto) => {
        const mediaType = classifyAlbumMedia(foto).type;
        if (!foto.aws_key) return { id: foto.id, aws_url: foto.aws_url, download_url: foto.aws_url, type: mediaType };
        
        try {
          const command = new GetObjectCommand({
            Bucket: BUCKET_NAME,
            Key: foto.aws_key,
          });
          const signedUrl = await getSignedUrl(s3Client, command, { expiresIn: 3600 * 24 }); // 24 hours
          const downloadUrl = foto.original_aws_key
            ? await getSignedUrl(s3Client, new GetObjectCommand({ Bucket: BUCKET_NAME, Key: foto.original_aws_key }), { expiresIn: 3600 * 24 })
            : signedUrl;
          return { id: foto.id, aws_url: signedUrl, download_url: downloadUrl, type: mediaType };
        } catch {
          return { id: foto.id, aws_url: foto.aws_url, download_url: foto.aws_url, type: mediaType };
        }
      })
    );

    return NextResponse.json({
      photos: photosWithSignedUrls,
      stats,
      mediaCounts: { photos: publicImages.length, videos: publicVideos.length },
      pagination: {
        offset,
        limit: pageSize,
        nextOffset: offset + photosWithSignedUrls.length,
        hasMore: offset + photosWithSignedUrls.length < filteredMedia.length,
      },
      faceSearchAvailable: stats.searchablePhotos + stats.searchableVideos > 0,
    }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error: any) {
    console.error("Erro ao buscar fotos:", error);
    return NextResponse.json({ error: 'Não foi possível carregar o álbum agora' }, { status: 500 });
  }
}
