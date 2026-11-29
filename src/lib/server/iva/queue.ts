import "server-only";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
import { encryptAssistantContent, decryptAssistantContent } from "@/lib/server/assistant-crypto";

type JobKind = "inbound_message" | "memory_task" | "commercial_task";
type OutboxChannel = "whatsapp" | "internal";
export type ClaimedTask = { id: string; idempotency_key: string; kind?: JobKind; channel?: OutboxChannel;
  payload: Record<string, unknown>; target?: string; leased_until: string; attempts: number };
export type DeliveryOutcome = { state: "accepted"; providerMessageId?: string } |
  { state: "rejected" | "uncertain"; reason: string };

function assertKey(key: string) {
  if (!/^[a-z0-9:._-]{8,160}$/i.test(key)) throw new Error("Chave idempotente inválida");
}
function seal(payload: Record<string, unknown>) {
  const serialized = JSON.stringify(payload);
  if (serialized.length > 32_000) throw new Error("Payload excede limite");
  return { ciphertext: encryptAssistantContent(serialized) };
}
function unseal(task: ClaimedTask): ClaimedTask {
  const ciphertext = task.payload?.ciphertext;
  if (typeof ciphertext !== "string") throw new Error("Payload não cifrado");
  return { ...task, payload: JSON.parse(decryptAssistantContent(ciphertext)) as Record<string, unknown> };
}
export async function enqueueIvaJob(input: { key: string; kind: JobKind; payload: Record<string, unknown> }) {
  assertKey(input.key);
  const { data, error } = await createSupabaseAdmin().from("iva_jobs").upsert({
    idempotency_key: input.key, kind: input.kind, payload: seal(input.payload),
  }, { onConflict: "idempotency_key", ignoreDuplicates: true }).select("id").maybeSingle();
  if (error) throw error;
  return { inserted: Boolean(data?.id), id: data?.id || null };
}
export async function enqueueIvaOutbox(input: { key: string; jobId?: string; channel: OutboxChannel; target: string; payload: Record<string, unknown> }) {
  assertKey(input.key);
  if (!input.target || input.target.length > 180) throw new Error("Destino inválido");
  const { data, error } = await createSupabaseAdmin().from("iva_outbox").upsert({
    idempotency_key: input.key, job_id: input.jobId || null, channel: input.channel,
    target: input.target, payload: seal(input.payload),
  }, { onConflict: "idempotency_key", ignoreDuplicates: true }).select("id").maybeSingle();
  if (error) throw error;
  return { inserted: Boolean(data?.id), id: data?.id || null };
}
export async function claimIvaTask(kind: "job" | "outbox"): Promise<ClaimedTask | null> {
  const { data, error } = await createSupabaseAdmin().rpc(kind === "job" ? "iva_claim_job" : "iva_claim_outbox", { p_lease_seconds: 90 });
  if (error) throw error;
  return data?.id ? unseal(data as ClaimedTask) : null;
}
export async function finishIvaTask(kind: "job" | "outbox", task: ClaimedTask, errorText?: string) {
  if (kind === "outbox") throw new Error("Use resolveIvaOutbox para registrar o resultado do envio");
  const { data, error } = await createSupabaseAdmin().rpc("iva_finish_job", {
    p_id: task.id, p_lease: task.leased_until, p_error: errorText ? errorText.slice(0, 500) : null,
  });
  if (error) throw error;
  if (data !== true) throw new Error("Lease expirado; tarefa não finalizada");
}

export async function resolveIvaOutbox(task: ClaimedTask, outcome: DeliveryOutcome) {
  const { data, error } = await createSupabaseAdmin().rpc("iva_resolve_outbox", {
    p_id: task.id, p_lease: task.leased_until, p_outcome: outcome.state,
    p_provider_message_id: outcome.state === "accepted" ? outcome.providerMessageId || null : null,
    p_error: outcome.state === "accepted" ? null : outcome.reason.slice(0, 500),
  });
  if (error) throw error;
  if (data !== true) throw new Error("Lease expirado; entrega pendente de reconciliação");
}

// A network failure may happen after provider acceptance. Never infer a safe retry
// from a timeout, and never retry an expired in-flight lease automatically.
export async function processOneIvaOutbox(deliver: (task: ClaimedTask) => Promise<DeliveryOutcome>) {
  const task = await claimIvaTask("outbox");
  if (!task) return "idle" as const;
  let outcome: DeliveryOutcome;
  try {
    outcome = await deliver(task);
  } catch (error) {
    outcome = { state: "uncertain", reason: error instanceof Error ? error.message : "Falha de rede desconhecida" };
  }
  await resolveIvaOutbox(task, outcome);
  return outcome.state;
}

export async function processOneIvaJob(handle: (task: ClaimedTask) => Promise<void>) {
  const task = await claimIvaTask("job");
  if (!task) return "idle" as const;
  try {
    await handle(task);
    await finishIvaTask("job", task);
    return "completed" as const;
  } catch (error) {
    await finishIvaTask("job", task, error instanceof Error ? error.message : "Falha desconhecida");
    return "retry" as const;
  }
}
