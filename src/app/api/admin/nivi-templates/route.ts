import { requireAdminUser } from "@/lib/server/auth";
import { assertSameOrigin, readJsonBody } from "@/lib/server/request";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
import { searchRecurringClients } from "@/lib/server/admin-recurring-client-search";
import { NIVI_TEMPLATES } from "@/lib/server/nivi-templates/catalog";
import { drainNiviTemplates, enqueueManual, kickNiviTemplates, niviTemplatesEnabled, recentOutbox, todayBRIso, type ManualTarget } from "@/lib/server/nivi-templates/outbox";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const uuid = (x: unknown): x is string => typeof x === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const fail = (error: string, status = 400) => Response.json({ error }, { status });

export async function GET() {
  const auth = await requireAdminUser(); if (auth.response) return auth.response;
  try {
    const from = new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
    const { data: agendas, error } = await createSupabaseAdmin().from("agendas").select("id,title,date,departure_time,meeting_point").gte("date", from).order("date", { ascending: true }).limit(200);
    if (error) throw error;
    return Response.json({ enabled: niviTemplatesEnabled(), today: todayBRIso(), templates: NIVI_TEMPLATES, agendas, ...(await recentOutbox()) }, { headers: { "Cache-Control": "no-store" } });
  } catch { return fail("Não consegui carregar os modelos.", 503); }
}

export async function POST(request: Request) {
  const origin = assertSameOrigin(request); if (origin) return origin;
  const auth = await requireAdminUser(); if (auth.response) return auth.response;
  const parsed = await readJsonBody<Record<string, unknown>>(request, 20000); if (parsed.response) return parsed.response;
  const d = parsed.data;
  try {
    if (d.action === "search_clients") {
      if (typeof d.query !== "string") return fail("Busca inválida.");
      const clients = await searchRecurringClients(d.query);
      return Response.json({ clients: clients.map((c: { id: string; full_name: string; phone?: string | null }) => ({ id: c.id, full_name: c.full_name, has_phone: Boolean(c.phone) })) });
    }
    if (d.action === "drain") {
      if (!niviTemplatesEnabled()) return fail("Envio desativado (NIVI_TEMPLATES_ENABLED).", 409);
      return Response.json({ ok: true, result: await drainNiviTemplates({ budgetMs: 45000, max: 200 }) });
    }
    if (d.action === "set_departure") {
      if (!uuid(d.agendaId) || typeof d.time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(d.time)) return fail("Horário inválido (use HH:MM).");
      const { error } = await createSupabaseAdmin().from("agendas").update({ departure_time: d.time }).eq("id", d.agendaId);
      if (error) throw error;
      return Response.json({ ok: true });
    }
    if (d.action === "send") {
      if (d.confirmed !== true) return fail("Confirme o envio.");
      if (typeof d.template !== "string") return fail("Escolha o modelo.");
      const t = d.target as Record<string, unknown> | undefined;
      let target: ManualTarget;
      if (t?.kind === "client" && uuid(t.clientId)) target = { kind: "client", clientId: t.clientId };
      else if (t?.kind === "agenda" && uuid(t.agendaId)) target = { kind: "agenda", agendaId: t.agendaId, includePending: t.includePending === true };
      else if (t?.kind === "marketing") target = { kind: "marketing" };
      else return fail("Escolha para quem enviar.");
      const vars: Record<string, string> = {};
      if (d.vars && typeof d.vars === "object") for (const [k, v] of Object.entries(d.vars as Record<string, unknown>)) if (/^[a-z_]{2,30}$/.test(k) && typeof v === "string") vars[k] = v;
      const result = await enqueueManual({ template: d.template, target, agendaId: uuid(d.agendaId) ? d.agendaId : null, vars, actorId: auth.user.id });
      await createSupabaseAdmin().from("audit_logs").insert({ actor_id: auth.user.id, actor_email: auth.user.email, action: "nivi.template_send", resource_type: "nivi_template", resource_id: null, metadata: { template: d.template, target: target.kind, queued: result.queued, batch: result.batch } });
      kickNiviTemplates();
      return Response.json({ ok: true, ...result, enabled: niviTemplatesEnabled() });
    }
    return fail("Ação inválida.");
  } catch (e) {
    const message = e instanceof Error && /^(Preencha|Escolha|A expedição|Expedição|Este modelo|Envio para)/.test(e.message) ? e.message : "Não consegui concluir. Tente novamente.";
    return fail(message, message.startsWith("Não consegui") ? 503 : 400);
  }
}
