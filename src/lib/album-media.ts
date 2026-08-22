/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

export const PUBLIC_GROUP_MIN_FACES = 6;

const FACE_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const VIDEO_ANALYSIS_PATTERN = /^video-(processing|analyzed):(\d{1,3})(?::(\d{1,3}))?$/i;

export type AlbumMediaType = "image" | "video";
export type AlbumPrivacyClass = "landscape" | "large-group" | "protected" | "processing";

export function albumMediaType(key: unknown, url: unknown): AlbumMediaType {
  return /\.(mp4|mov|m4v)(?:\?|$)/i.test(String(key || url || "")) ? "video" : "image";
}

export function parseAlbumFaceIds(value: unknown) {
  return String(value || "")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => FACE_ID_PATTERN.test(id));
}

export function parseVideoAnalysis(value: unknown) {
  const marker = String(value || "")
    .split(",")
    .map((part) => part.trim())
    .find((part) => VIDEO_ANALYSIS_PATTERN.test(part));
  const match = marker?.match(VIDEO_ANALYSIS_PATTERN);
  return match
    ? {
        status: match[1].toLowerCase() as "processing" | "analyzed",
        maxFaces: Number(match[2]),
        minPositiveFaces: Number(match[3] || match[2]),
      }
    : null;
}

export function serializeVideoAnalysis(
  faceIds: string[],
  maxFaces: number,
  minPositiveFaces: number,
  status: "processing" | "analyzed",
) {
  const uniqueFaceIds = [...new Set(faceIds.filter((id) => FACE_ID_PATTERN.test(id)))];
  const safeMax = Math.max(0, Math.min(100, Math.trunc(maxFaces)));
  const safeMin = Math.max(0, Math.min(safeMax, Math.trunc(minPositiveFaces)));
  return [`video-${status}:${safeMax}:${safeMin}`, ...uniqueFaceIds].join(",");
}

export function classifyAlbumMedia(input: {
  aws_face_id?: unknown;
  aws_key?: unknown;
  aws_url?: unknown;
}) {
  const type = albumMediaType(input.aws_key, input.aws_url);
  const faceIds = parseAlbumFaceIds(input.aws_face_id);

  if (type === "image") {
    const faceCount = faceIds.length;
    const privacyClass: AlbumPrivacyClass = faceCount === 0
      ? "landscape"
      : faceCount >= PUBLIC_GROUP_MIN_FACES
        ? "large-group"
        : "protected";
    return {
      type,
      faceIds,
      faceCount,
      searchable: faceCount > 0,
      analyzed: true,
      isPublic: privacyClass !== "protected",
      privacyClass,
    };
  }

  const analysis = parseVideoAnalysis(input.aws_face_id);
  if (!analysis || analysis.status === "processing") {
    return {
      type,
      faceIds,
      faceCount: analysis?.maxFaces || 0,
      searchable: faceIds.length > 0,
      analyzed: false,
      isPublic: false,
      privacyClass: "processing" as AlbumPrivacyClass,
    };
  }

  const privacyClass: AlbumPrivacyClass = analysis.maxFaces === 0
    ? "landscape"
    : analysis.minPositiveFaces >= PUBLIC_GROUP_MIN_FACES
      ? "large-group"
      : "protected";
  return {
    type,
    faceIds,
    faceCount: analysis.maxFaces,
    searchable: faceIds.length > 0,
    analyzed: true,
    isPublic: privacyClass !== "protected",
    privacyClass,
  };
}
