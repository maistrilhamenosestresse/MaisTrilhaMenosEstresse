import "server-only";
import { createHash } from "node:crypto";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";

export type MediaPlan = { title: string; script: string; caption: string; syntheticDisclosure: string;
  sourceMedia: Array<{ url: string; provenance: "real_authorized" | "synthetic_labeled" }> };
export function createMediaPlan(input: { trailTitle: string; facts: string[]; sourceMedia?: MediaPlan["sourceMedia"] }): MediaPlan {
  const title = input.trailTitle.trim().slice(0, 120);
  const facts = input.facts.map((fact) => fact.trim()).filter(Boolean).slice(0, 8);
  if (!title || !facts.length) throw new Error("Dados reais insuficientes para o roteiro");
  const sources = input.sourceMedia || [];
  const hasSynthetic = sources.some((item) => item.provenance === "synthetic_labeled");
  const disclosure = hasSynthetic ? "As cenas identificadas como ilustração foram geradas digitalmente e não são registros reais da trilha." : "";
  return { title, script: [`Conheça ${title}.`, ...facts, "Confira os dados atualizados no site oficial."].join(" "),
    caption: `${title}\n\n${facts.join("\n")}\n\nConsulte disponibilidade e valores no site oficial.${disclosure ? `\n\n${disclosure}` : ""}`,
    syntheticDisclosure: disclosure, sourceMedia: sources };
}
export async function enqueueMediaJob(input: { plan: MediaPlan; workflow: Record<string, unknown>; creatorId: string; approverId: string }) {
  if (process.env.IVA_MEDIA_PIPELINE_ENABLED !== "true") throw new Error("Pipeline audiovisual desativado");
  if (!/^[0-9a-f-]{36}$/i.test(input.creatorId) || !/^[0-9a-f-]{36}$/i.test(input.approverId) || input.creatorId === input.approverId)
    throw new Error("Aprovação independente obrigatória");
  if (!Object.keys(input.workflow).length) throw new Error("Workflow vazio");
  const key = `media:${createHash("sha256").update(JSON.stringify({ plan: input.plan, workflow: input.workflow })).digest("hex")}`;
  const { data, error } = await createSupabaseAdmin().from("iva_media_jobs").upsert({ idempotency_key: key,
    kind: "comfyui_wan22_video", payload: { plan: input.plan, workflow: input.workflow }, created_by: input.creatorId,
    approved_by: input.approverId, approved_at: new Date().toISOString() },
  { onConflict: "idempotency_key", ignoreDuplicates: true }).select("id").maybeSingle();
  if (error) throw error;
  return { inserted: Boolean(data?.id), id: data?.id || null };
}

function safeComfyUrl() {
  const raw = process.env.COMFYUI_API_URL;
  if (!raw) throw new Error("ComfyUI não configurado");
  const url = new URL(raw);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)))
    throw new Error("ComfyUI remoto exige HTTPS");
  return url.toString().replace(/\/$/, "");
}
export async function submitComfyWorkflow(workflow: Record<string, unknown>, clientId: string) {
  if (process.env.IVA_COMFYUI_ENABLED !== "true") throw new Error("ComfyUI desativado");
  if (!/^[A-Za-z0-9._-]{3,80}$/.test(clientId) || !Object.keys(workflow).length) throw new Error("Workflow inválido");
  const response = await fetch(`${safeComfyUrl()}/prompt`, { method: "POST", headers: { "Content-Type": "application/json",
    ...(process.env.COMFYUI_API_KEY ? { Authorization: `Bearer ${process.env.COMFYUI_API_KEY}` } : {}) },
    body: JSON.stringify({ prompt: workflow, client_id: clientId }), cache: "no-store", signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`ComfyUI HTTP ${response.status}`);
  const result = await response.json() as { prompt_id?: string; node_errors?: unknown };
  if (!result.prompt_id) throw new Error("ComfyUI não aceitou o workflow");
  return { promptId: result.prompt_id };
}

type MediaJob = { id: string; kind: string; payload: { plan?: MediaPlan; workflow?: Record<string, unknown> };
  leased_until: string };
export async function processOneMediaJob() {
  if (process.env.IVA_MEDIA_PIPELINE_ENABLED !== "true" || process.env.IVA_COMFYUI_ENABLED !== "true") return "disabled" as const;
  const db = createSupabaseAdmin();
  const { data, error } = await db.rpc("iva_claim_media_job", { p_lease_seconds: 900 });
  if (error) throw error;
  const job = data as MediaJob | null;
  if (!job?.id) return "idle" as const;
  try {
    if (job.kind !== "comfyui_wan22_video" || !job.payload?.workflow || !job.payload?.plan) throw new Error("Job audiovisual inválido");
    const submitted = await submitComfyWorkflow(job.payload.workflow, `iva-${job.id}`);
    const { data: finished, error: finishError } = await db.rpc("iva_finish_media_job", { p_id: job.id,
      p_lease: job.leased_until, p_external_id: submitted.promptId,
      p_output: { state: "submitted", syntheticDisclosure: job.payload.plan.syntheticDisclosure }, p_error: null });
    if (finishError) throw finishError;
    if (finished !== true) throw new Error("Lease audiovisual expirado");
    return "submitted" as const;
  } catch (caught) {
    await db.rpc("iva_finish_media_job", { p_id: job.id, p_lease: job.leased_until, p_external_id: null,
      p_output: null, p_error: caught instanceof Error ? caught.message : "Falha audiovisual" });
    return "failed" as const;
  }
}
