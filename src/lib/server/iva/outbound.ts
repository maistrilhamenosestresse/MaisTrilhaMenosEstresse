import "server-only";
import { enqueueIvaOutbox } from "./queue";
import { sendWhatsAppText } from "@/lib/whatsapp";

export async function sendIvaEventText(input: { key: string; target: string; text: string; conversationId?: string | null; queued: boolean }) {
  if (!input.queued) return sendWhatsAppText(input.target, input.text);
  await enqueueIvaOutbox({ key: input.key, channel: "whatsapp", target: input.target,
    payload: { type: "text", text: input.text, conversationId: input.conversationId || null } });
  return true; // Duplicate key means the previous item owns delivery; never send directly.
}
