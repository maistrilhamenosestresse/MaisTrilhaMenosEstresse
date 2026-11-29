import { createHmac, timingSafeEqual } from "node:crypto";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";

export function verifyWaWebhookSignature(raw: string, signature: string | null, secret: string | undefined) {
  if (!secret || !signature) return false;
  const received = signature.replace(/^sha256=/i, "").trim();
  if (!/^[a-f0-9]{64}$/i.test(received)) return false;
  const expected = createHmac("sha256", secret).update(raw).digest();
  return timingSafeEqual(Buffer.from(received, "hex"), expected);
}

export function waDeliveryKey(event: string, data: Record<string, unknown>) {
  const key = data.key as { id?: unknown; remoteJid?: unknown } | undefined;
  const id = key?.id || data.id;
  const chat = data.from || key?.remoteJid;
  if (event !== "message.received" || typeof id !== "string" || !id.trim() || typeof chat !== "string" || !chat.trim()) return null;
  return createHmac("sha256", "iva-wa-delivery-v1").update(`${chat}\0${id}`).digest("hex");
}

export async function claimWaDelivery(key: string) {
  const { error } = await createSupabaseAdmin().from("ai_operational_events").insert({
    source: "wa-akg-delivery", event_type: "message.received", external_id: key,
    metadata: { state: "claimed" },
  });
  if (!error) return "claimed" as const;
  if (error.code === "23505") return "replay" as const;
  throw error;
}
