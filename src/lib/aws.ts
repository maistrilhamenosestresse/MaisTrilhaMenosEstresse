/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

import "server-only";

import { S3Client } from "@aws-sdk/client-s3";
import { requireServerEnv } from "@/lib/server/env";

const region = process.env.AWS_REGION || "us-east-1";
/**
 * Resolves AWS credentials only when a media operation is executed.
 *
 * Route modules are evaluated by Next.js during `next build`. Reading required
 * runtime secrets at module scope made an otherwise unrelated build fail when
 * Vercel had not received the AWS variables yet. The SDK accepts an async
 * credentials provider, so validation remains strict for uploads, downloads
 * and Rekognition, without turning the build itself into an AWS dependency.
 */
const credentials = async () => ({
  accessKeyId: requireServerEnv("AWS_ACCESS_KEY_ID"),
  secretAccessKey: requireServerEnv("AWS_SECRET_ACCESS_KEY"),
});

/**
 * Cloudflare R2 (S3-compatible) takes over file storage when its keys are
 * configured. Without them every call keeps using AWS S3, so a deploy before
 * the variables exist behaves exactly as before.
 */
export const R2_ENABLED = Boolean(process.env.R2_ACCOUNT_ID?.trim() && process.env.R2_ACCESS_KEY_ID?.trim() && process.env.R2_SECRET_ACCESS_KEY?.trim());
const r2Credentials = async () => ({
  accessKeyId: requireServerEnv("R2_ACCESS_KEY_ID"),
  secretAccessKey: requireServerEnv("R2_SECRET_ACCESS_KEY"),
});

// Storage client (R2 when configured, otherwise S3)
export const s3Client = new S3Client({
  region: R2_ENABLED ? "auto" : region,
  ...(R2_ENABLED ? { endpoint: `https://${process.env.R2_ACCOUNT_ID!.trim()}.r2.cloudflarestorage.com` } : {}),
  credentials: R2_ENABLED ? r2Credentials : credentials,
  // URLs pré-assinadas são criadas antes de o navegador fornecer o corpo.
  // Evita que o SDK assine automaticamente o CRC32 de um corpo vazio.
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
});


/**
 * Bucket names are consumed by route handlers, never by client code. Keep this
 * import-safe for build-time route discovery; the AWS SDK will still reject an
 * operation if a deployment has not been configured with its media bucket.
 */
const LEGACY_AWS_BUCKET = process.env.AWS_S3_BUCKET_NAME?.trim() ?? "";
export const BUCKET_NAME = R2_ENABLED ? (process.env.R2_MEDIA_BUCKET?.trim() || "maistrilha-midia") : LEGACY_AWS_BUCKET;
/** Signatures, registration photos and documents: never publicly readable on R2. */
export const PRIVATE_BUCKET_NAME = R2_ENABLED ? (process.env.R2_PRIVATE_BUCKET?.trim() || "maistrilha-privado") : LEGACY_AWS_BUCKET;
export function backupBucketName() {
  if (R2_ENABLED) return process.env.R2_BACKUP_BUCKET?.trim() || "maistrilha-backups";
  return requireServerEnv("AWS_BACKUP_BUCKET_NAME");
}
/** AWS-only extras (S3 server-side encryption header) that R2 does not accept. */
export const STORAGE_PUT_EXTRAS: { ServerSideEncryption?: "AES256" } = R2_ENABLED ? {} : { ServerSideEncryption: "AES256" };

const PUBLIC_BASE = (process.env.MEDIA_PUBLIC_URL?.trim() || "https://media.maistrilhasmenosestresse.com").replace(/\/+$/, "");
const legacyHost = () => LEGACY_AWS_BUCKET ? `${LEGACY_AWS_BUCKET}.s3.${region}.amazonaws.com` : "";
export const PRIVATE_MEDIA_PREFIX = "/api/media/private/";

function encodeKey(key: string) {
  return key.split("/").map(encodeURIComponent).join("/");
}
/** Public URL for an object of the public media bucket. */
export function publicMediaUrl(key: string) {
  return R2_ENABLED ? `${PUBLIC_BASE}/${encodeKey(key)}` : `https://${legacyHost()}/${encodeKey(key)}`;
}
/** Reference stored in the database for a private object: served only through the authorised proxy route. */
export function privateMediaRef(key: string) {
  return R2_ENABLED ? `${PRIVATE_MEDIA_PREFIX}${encodeKey(key)}` : publicMediaUrl(key);
}

export type MediaRef = { key: string; private: boolean };
/** Parses any stored media reference (old S3 URL, new public URL or private proxy path). */
export function parseMediaRef(value: string | null | undefined): MediaRef | null {
  const raw = String(value || "").trim();
  if (!raw || raw.length > 2048) return null;
  try {
    if (raw.startsWith(PRIVATE_MEDIA_PREFIX)) {
      const key = decodeURIComponent(raw.slice(PRIVATE_MEDIA_PREFIX.length).split("?")[0]);
      return isSafeKey(key) ? { key, private: true } : null;
    }
    const url = new URL(raw);
    if (url.protocol !== "https:") return null;
    const key = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
    if (!isSafeKey(key)) return null;
    if (url.origin === new URL(PUBLIC_BASE).origin) return { key, private: false };
    if (legacyHost() && url.hostname === legacyHost()) return { key, private: /^(signatures\/|cadastro-docs\/)/.test(key) };
    return null;
  } catch {
    return null;
  }
}
function isSafeKey(key: string) {
  return key.length > 0 && key.length <= 1024 && !key.includes("..") && !key.startsWith("/") && !/[\u0000-\u001f\\]/.test(key);
}
/** True for references that point at this system's own storage (legacy S3 or R2). */
export function isOwnMediaUrl(value: string | null | undefined, opts: { prefix?: string } = {}) {
  const ref = parseMediaRef(value);
  return Boolean(ref && (!opts.prefix || ref.key.startsWith(opts.prefix)));
}
/** Reads an object referenced by a stored media URL (private ones straight from the private bucket). */
export async function readMediaBytes(value: string): Promise<{ bytes: Uint8Array; contentType: string } | null> {
  const ref = parseMediaRef(value);
  if (!ref) return null;
  const { GetObjectCommand } = await import("@aws-sdk/client-s3");
  const bucket = ref.private ? PRIVATE_BUCKET_NAME : BUCKET_NAME;
  try {
    const out = await s3Client.send(new GetObjectCommand({ Bucket: bucket, Key: ref.key }));
    const bytes = await out.Body?.transformToByteArray();
    return bytes ? { bytes, contentType: out.ContentType || "" } : null;
  } catch {
    // Objects not yet moved stay reachable on the legacy public URL during the migration window.
    if (!R2_ENABLED || !legacyHost()) return null;
    const response = await fetch(`https://${legacyHost()}/${encodeKey(ref.key)}`, { cache: "no-store" }).catch(() => null);
    if (!response?.ok) return null;
    return { bytes: new Uint8Array(await response.arrayBuffer()), contentType: response.headers.get("content-type") || "" };
  }
}
