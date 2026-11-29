import "server-only";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";

export type ReviewDecision = "observed_sent" | "not_found";
export function maskOutboxTarget(target: string) {
  const [local, domain] = target.split("@");
  return `${local?.slice(0, 2) || "**"}***${local?.slice(-4) || ""}${domain === "g.us" ? "@g.us" : ""}`;
}
export async function listUncertainOutbox() {
  const { data, error } = await createSupabaseAdmin().from("iva_outbox")
    .select("id,idempotency_key,channel,target,status,attempts,created_at,last_error,provider_message_id")
    .eq("status", "uncertain").order("created_at", { ascending: false }).limit(50);
  if (error) throw error;
  return (data || []).map((item) => ({ ...item, target: maskOutboxTarget(item.target) }));
}
export async function reviewUncertainOutbox(input: { id: string; reviewerId: string; decision: ReviewDecision; note: string; providerMessageId?: string }) {
  if (!/^[0-9a-f-]{36}$/i.test(input.id) || !/^[0-9a-f-]{36}$/i.test(input.reviewerId)) throw new Error("Identificador inválido");
  if (!(["observed_sent", "not_found"] as string[]).includes(input.decision) || input.note.trim().length < 8 || input.note.length > 1000)
    throw new Error("Revisão inválida");
  if (input.providerMessageId && !/^[A-Za-z0-9._:-]{5,180}$/.test(input.providerMessageId)) throw new Error("ID do provedor inválido");
  const { data, error } = await createSupabaseAdmin().rpc("iva_review_uncertain_outbox", {
    p_id: input.id, p_reviewer: input.reviewerId, p_decision: input.decision,
    p_note: input.note.trim(), p_provider_message_id: input.providerMessageId || null,
  });
  if (error) throw error;
  return data === true;
}
