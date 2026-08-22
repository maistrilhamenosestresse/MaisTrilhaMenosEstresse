/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { requireServerEnv } from "@/lib/server/env";

const TOKEN_VERSION = 1;
const TOKEN_TTL_SECONDS = 15 * 60;
const MAX_MEDIA_IDS = 100;

type AlbumAccessPayload = {
  v: number;
  sub: string;
  agenda: string;
  media: string[];
  exp: number;
};

/**
 * Autoriza temporariamente apenas as mídias encontradas para uma selfie.
 * A lista assinada evita que o navegador consiga pedir arquivos privados de
 * outra pessoa alterando manualmente os identificadores do download.
 */
export function createAlbumFaceAccessToken(input: {
  userId: string;
  agendaId: string;
  mediaIds: string[];
}) {
  const media = [...new Set(input.mediaIds.map(String))].slice(0, MAX_MEDIA_IDS);
  const payload: AlbumAccessPayload = {
    v: TOKEN_VERSION,
    sub: input.userId,
    agenda: input.agendaId,
    media,
    exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${sign(encoded)}`;
}

export function verifyAlbumFaceAccessToken(
  token: string,
  expected: { userId: string; agendaId: string },
) {
  const [encoded, signature, extra] = String(token || "").split(".");
  if (!encoded || !signature || extra) return null;

  const expectedSignature = sign(encoded);
  const receivedBytes = Buffer.from(signature, "base64url");
  const expectedBytes = Buffer.from(expectedSignature, "base64url");
  if (
    receivedBytes.length !== expectedBytes.length
    || !timingSafeEqual(receivedBytes, expectedBytes)
  ) return null;

  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as AlbumAccessPayload;
    if (
      payload.v !== TOKEN_VERSION
      || payload.sub !== expected.userId
      || payload.agenda !== expected.agendaId
      || !Number.isInteger(payload.exp)
      || payload.exp <= Math.floor(Date.now() / 1000)
      || !Array.isArray(payload.media)
      || payload.media.length > MAX_MEDIA_IDS
      || payload.media.some((id) => !isUuid(id))
    ) return null;

    return new Set(payload.media);
  } catch {
    return null;
  }
}

function sign(value: string) {
  const secret = requireServerEnv("REGISTRATION_SIGNING_SECRET");
  return createHmac("sha256", secret)
    .update("album-face-access:v1:")
    .update(value)
    .digest("base64url");
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
