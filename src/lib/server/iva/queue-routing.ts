import { createHmac, timingSafeEqual } from "node:crypto";

export function isIvaQueueEnabled() { return process.env.IVA_PERSISTENT_QUEUE_ENABLED === "true"; }
export function isTrustedQueueWorker(header: string | null) {
  const secret = process.env.CRON_SECRET;
  if (!isIvaQueueEnabled() || !secret || !header || header.length !== secret.length) return false;
  return timingSafeEqual(Buffer.from(header), Buffer.from(secret));
}
export function signQueuedPayload(raw: string) {
  const secret = process.env.WA_AKG_WEBHOOK_SECRET;
  if (!secret) throw new Error("Segredo do webhook ausente");
  return `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`;
}
