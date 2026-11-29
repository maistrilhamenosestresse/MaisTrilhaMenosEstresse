import { NextResponse } from "next/server";
import { processOneIvaJob, processOneIvaOutbox } from "@/lib/server/iva/queue";
import { isIvaQueueEnabled, signQueuedPayload } from "@/lib/server/iva/queue-routing";
import { sendWhatsAppPresence, sendWhatsAppTextWithReceipt } from "@/lib/whatsapp";
import { recordWhatsAppConversationMessage } from "@/lib/server/whatsapp-conversations";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isIvaQueueEnabled()) return NextResponse.json({ ok: true, disabled: true });
  try {
    const job = await processOneIvaJob(async (task) => {
      if (task.kind !== "inbound_message") throw new Error("Tipo de job ainda não suportado");
      const raw = JSON.stringify(task.payload);
      const origin = new URL(request.url).origin;
      const data = task.payload.data as {from?: string; key?: {remoteJid?: string; fromMe?: boolean}; fromMe?: boolean} | undefined;
      const target = String(data?.from || data?.key?.remoteJid || "").replace(/:\d+(?=@)/, "");
      const typing = /^(\d{10,15}@s\.whatsapp\.net|\d+@lid)$/.test(target) && data?.key?.fromMe !== true && data?.fromMe !== true;
      let timer: ReturnType<typeof setInterval> | undefined;
      if (typing) { void sendWhatsAppPresence(target, "composing"); timer = setInterval(() => { void sendWhatsAppPresence(target, "composing"); }, 4000); }
      try {
      const response = await fetch(`${origin}/api/webhooks/wa-akg`, { method: "POST",
        headers: { "content-type": "application/json", "x-webhook-signature": signQueuedPayload(raw), "x-iva-queue-worker": secret },
        body: raw, signal: AbortSignal.timeout(45_000) });
      if (!response.ok) throw new Error(`Webhook HTTP ${response.status}`);
      } finally { if (timer) clearInterval(timer); if (typing) void sendWhatsAppPresence(target, "paused"); }
    });
    const outbox = await processOneIvaOutbox(async (task) => {
      if (task.channel !== "whatsapp" || task.payload.type !== "text" || typeof task.payload.text !== "string" || !task.target) {
        throw new Error("Payload de outbox não suportado");
      }
      void sendWhatsAppPresence(task.target, "composing");
      const outcome = await sendWhatsAppTextWithReceipt(task.target, task.payload.text);
      void sendWhatsAppPresence(task.target, "paused");
      if (outcome.state === "accepted" && typeof task.payload.conversationId === "string")
        await recordWhatsAppConversationMessage(task.payload.conversationId, "outbound", task.payload.text);
      return outcome;
    });
    return NextResponse.json({ ok: true, job, outbox });
  } catch (error) {
    const detail = error instanceof Error ? { message: error.message } : error && typeof error === "object"
      ? { message: String((error as { message?: unknown }).message || "erro desconhecido"), code: String((error as { code?: unknown }).code || "") }
      : { message: "erro desconhecido" };
    console.error("[Nivi queue] Falha operacional", detail);
    return NextResponse.json({ error: "Fila temporariamente indisponível" }, { status: 503 });
  }
}
