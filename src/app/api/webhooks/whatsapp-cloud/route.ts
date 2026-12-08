import { timingSafeEqual } from "node:crypto";
import { verifyMetaSignature } from "@/lib/server/iva/commerce/whatsapp-contract";

import { after } from "next/server";
import { storeCloudMessages, drainCloudInbox } from "@/lib/server/iva/cloud-runtime";
import { kickNiviTemplates } from "@/lib/server/nivi-templates/outbox";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const plain = (body:string, status:number) => new Response(body, {
  status, headers: {"Content-Type":"text/plain; charset=utf-8", "Cache-Control":"no-store"},
});

export async function GET(request:Request) {
  const secret = process.env.NIVI_META_VERIFY_TOKEN;
  if (!secret) return plain("Webhook not configured",503);
  const params = new URL(request.url).searchParams;
  const token = params.get("hub.verify_token") || "";
  const challenge = params.get("hub.challenge") || "";
  const expected = Buffer.from(secret);
  const supplied = Buffer.from(token);
  if (params.get("hub.mode") !== "subscribe" || !challenge || challenge.length > 512 ||
      supplied.length !== expected.length || !timingSafeEqual(expected,supplied))
    return plain("Forbidden",403);
  return plain(challenge,200);
}

export async function POST(request:Request) {
  const secret = process.env.NIVI_META_APP_SECRET;
  if (!secret) return plain("Event receiver not configured",503);
  const declared = Number(request.headers.get("content-length") || "0");
  if (declared > 262144) return plain("Payload too large",413);
  const raw = await request.text();
  if (Buffer.byteLength(raw) > 262144) return plain("Payload too large",413);
  if (!verifyMetaSignature(raw,request.headers.get("x-hub-signature-256"),secret))
    return plain("Forbidden",403);
  if (process.env.NIVI_META_INBOX_ENABLED !== "true") return plain("Event processing not enabled",503);
  const phoneId = process.env.NIVI_META_PHONE_NUMBER_ID;
  if (!phoneId) return plain("Phone not configured",503);
  // Keep delivery retryable until both sending and encrypted storage are configured.
  if (!process.env.NIVI_META_ACCESS_TOKEN) return plain("Message sender not configured",503);
  if ((process.env.AI_DATA_ENCRYPTION_KEY || "").length < 32) return plain("Encrypted inbox not configured",503);
  let payload:unknown;
  try { payload=JSON.parse(raw); } catch { return plain("Invalid JSON",400); }
  try {
    await storeCloudMessages(payload,phoneId);
    after(async()=>{try{await drainCloudInbox(4);}catch{console.error("[Nivi Cloud] inbox processing failed");}});
    kickNiviTemplates();
    return plain("EVENT_RECEIVED",200);
  } catch {
    return plain("Inbox unavailable",503);
  }
}
