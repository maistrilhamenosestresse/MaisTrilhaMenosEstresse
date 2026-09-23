/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

import "server-only";

import { S3Client } from "@aws-sdk/client-s3";
import { RekognitionClient } from "@aws-sdk/client-rekognition";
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

// S3 Client
export const s3Client = new S3Client({
  region,
  credentials,
  // URLs pré-assinadas são criadas antes de o navegador fornecer o corpo.
  // Evita que o SDK assine automaticamente o CRC32 de um corpo vazio.
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
});

// Rekognition Client
export const rekognitionClient = new RekognitionClient({
  region,
  credentials,
});

/**
 * Bucket names are consumed by route handlers, never by client code. Keep this
 * import-safe for build-time route discovery; the AWS SDK will still reject an
 * operation if a deployment has not been configured with its media bucket.
 */
export const BUCKET_NAME = process.env.AWS_S3_BUCKET_NAME?.trim() ?? "";
