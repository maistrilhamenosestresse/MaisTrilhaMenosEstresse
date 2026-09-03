import "server-only";

import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { requireServerEnv } from "@/lib/server/env";

export const INEA_DOCUMENT_VERSION = "INEA-192-2019-ANEXO-II-v1";

export function createIneaCampaignToken() {
  return randomBytes(32).toString("base64url");
}

export function hashIneaCampaignToken(token: string) {
  return createHash("sha256")
    .update("inea-campaign:v1:")
    .update(token)
    .digest("hex");
}

export function createIneaReceiptToken(signatureId: string, signedPdfSha256: string) {
  return createHmac("sha256", requireServerEnv("REGISTRATION_SIGNING_SECRET"))
    .update(`inea-receipt:v1:${signatureId}:${signedPdfSha256}`)
    .digest("base64url");
}

export function verifyIneaReceiptToken(
  signatureId: string,
  signedPdfSha256: string,
  token: string,
) {
  const expected = Buffer.from(
    createIneaReceiptToken(signatureId, signedPdfSha256),
    "base64url",
  );
  const received = Buffer.from(String(token || ""), "base64url");
  return expected.length === received.length && timingSafeEqual(expected, received);
}

export function cleanIneaText(value: unknown, maxLength: number) {
  return String(value || "").replace(/\s+/g, " ").trim().slice(0, maxLength);
}

export function formatCpf(value: string) {
  const digits = value.replace(/\D/g, "");
  return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
}

export function formatPhone(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  return digits.length === 11
    ? digits.replace(/(\d{2})(\d{5})(\d{4})/, "($1) $2-$3")
    : digits.replace(/(\d{2})(\d{4})(\d{4})/, "($1) $2-$3");
}

export function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
