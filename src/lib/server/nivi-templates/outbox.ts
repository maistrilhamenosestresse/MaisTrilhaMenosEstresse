import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { after } from "next/server";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
import { brDate, brMoney, cleanParam, getNiviTemplate, normalizeRecipient, resolveParams, type NiviTemplate } from "./catalog";

/*
 * Fila única dos 55 modelos da Nivi.
 * - Gatilhos no banco e o painel admin só registram o envio (nivi_template_outbox).
 * - drainNiviTemplates() confere tudo de novo na hora (status, consentimento, telefone)
 *   e envia pela Cloud API. Timeouts viram "uncertain" e nunca são reenviados sozinhos.
 * - Nada sai enquanto NIVI_TEMPLATES_ENABLED !== "true".
 */

const TABLE = "nivi_template_outbox";
const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.maistrilhasmenosestresse.com").replace(/\/$/, "");
const STALE_MS = 3 * 86400000;
const RETRY_MINUTES = [5, 30, 120, 720, 1440];

type Row = {
  id: string; dedupe_key: string; template: string; client_id: string | null; recipient: string | null;
  agenda_id: string | null; reserva_id: string | null; expect_status: string | null;
  vars: Record<string, unknown>; source: string; attempts: number; created_at: string;
};
type Outcome = { state: "accepted" | "retry" | "rejected" | "skipped" | "uncertain"; code?: string; providerId?: string; delayMin?: number };

export function niviTemplatesEnabled() {
  return process.env.NIVI_TEMPLATES_ENABLED === "true";
}

function metaConfig() {
  const token = process.env.NIVI_META_ACCESS_TOKEN?.trim();
  const phoneId = process.env.NIVI_META_PHONE_NUMBER_ID?.trim();
  const version = process.env.NIVI_META_GRAPH_VERSION?.trim() || "v27.0";
  if (!token || !phoneId || !/^\d+$/.test(phoneId) || !/^v\d{1,2}\.\d+$/.test(version)) return null;
  return { token, phoneId, version };
}

export const todayBRIso = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const addDays = (iso: string, days: number) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };

export type EnqueueInput = {
  key: string; template: string; clientId?: string | null; recipient?: string | null; agendaId?: string | null; reservaId?: string | null;
  vars?: Record<string, string>; delayMinutes?: number; expectStatus?: string | null; source?: "system" | "schedule" | "admin" | "admin_broadcast"; actorId?: string | null;
};

export async function enqueueNiviTemplate(x: EnqueueInput) {
  if (!getNiviTemplate(x.template)) throw Error("Modelo desconhecido: " + x.template);
  const { data, error } = await createSupabaseAdmin().rpc("nivi_enqueue_template", {
    p_key: x.key.slice(0, 200), p_template: x.template, p_client: x.clientId || null, p_agenda: x.agendaId || null,
    p_reserva: x.reservaId || null, p_vars: x.vars || {}, p_delay: `${Math.max(0, Math.round(x.delayMinutes || 0))} minutes`,
    p_expect_status: x.expectStatus || null, p_recipient: x.recipient || null, p_source: x.source || "system", p_actor: x.actorId || null,
  });
  if (error) throw error;
  return data === true;
}

async function hasMarketingConsent(clientId: string) {
  const { data, error } = await createSupabaseAdmin().from("iva_commercial_consents")
    .select("whatsapp_marketing,revoked_at").eq("client_id", clientId).maybeSingle();
  if (error) throw error;
  return data?.whatsapp_marketing === true && !data.revoked_at;
}

/** Recusou ofertas por WhatsApp de forma expressa (desmarcou nos termos ou pediu para sair). */
async function refusedMarketing(clientId: string) {
  const db = createSupabaseAdmin();
  const [{ data: c, error: ce }, { data: p, error: pe }] = await Promise.all([
    db.from("iva_commercial_consents").select("whatsapp_marketing,revoked_at").eq("client_id", clientId).maybeSingle(),
    db.from("marketing_preferences").select("whatsapp").eq("client_id", clientId).maybeSingle(),
  ]);
  if (ce || pe) throw ce || pe;
  return Boolean(c?.revoked_at) || c?.whatsapp_marketing === false || p?.whatsapp === false;
}

/** Gera um link novo de assinatura e anula os pendentes: só o link mais recente vale. */
async function newContractToken(clientId: string) {
  const token = randomBytes(32).toString("base64url");
  const db = createSupabaseAdmin();
  const { error: re } = await db.from("contract_signing_invites").update({ used_at: new Date().toISOString() }).eq("client_id", clientId).is("used_at", null);
  if (re) throw re;
  const { error } = await db.from("contract_signing_invites").insert({
    client_id: clientId, token_hash: createHash("sha256").update(token).digest("hex"),
    expires_at: new Date(Date.now() + 14 * 86400000).toISOString(),
  });
  if (error) throw error;
  return token;
}

async function extraVars(row: Row, template: NiviTemplate): Promise<Record<string, unknown> | { skip: string }> {
  const db = createSupabaseAdmin();
  const vars: Record<string, unknown> = { ...(row.vars || {}) };
  if (template.name === "nivi_pagamento_confirmado" && row.reserva_id) {
    const batch = typeof vars.batch === "string" && /^[0-9a-f-]{36}$/i.test(vars.batch) ? vars.batch : null;
    const q = db.from("reservas").select("valor_pago,status_pagamento,agendas(title)");
    const { data, error } = batch ? await q.eq("checkout_batch_id", batch) : await q.eq("id", row.reserva_id);
    if (error) throw error;
    const paid = (data || []).filter(r => r.status_pagamento === "pago");
    if (!paid.length) return { skip: "not_paid" };
    const total = paid.reduce((s, r) => s + Number(r.valor_pago || 0), 0);
    const titles = [...new Set(paid.flatMap(r => { const a = Array.isArray(r.agendas) ? r.agendas[0] : r.agendas; return a?.title ? [String(a.title)] : []; }))];
    vars.valor = brMoney(Math.round(total * 100));
    if (titles.length) vars.expedicao = titles.join(", ") + (paid.length > 1 ? ` (${paid.length} vagas)` : "");
  }
  if (vars.valor_reais !== undefined && !vars.valor) vars.valor = brMoney(Math.round(Number(vars.valor_reais) * 100));
  if (vars.valor_cents !== undefined && !vars.valor) vars.valor = brMoney(vars.valor_cents);
  return vars;
}

async function processRow(row: Row): Promise<Outcome> {
  const template = getNiviTemplate(row.template);
  if (!template) return { state: "rejected", code: "unknown_template" };
  if (row.source !== "admin" && row.source !== "admin_broadcast" && Date.now() - new Date(row.created_at).getTime() > STALE_MS)
    return { state: "skipped", code: "stale" };
  const db = createSupabaseAdmin();

  let fullName: string | null = null, phone: string | null = row.recipient;
  if (row.client_id) {
    const { data: c, error } = await db.from("clients").select("full_name,phone").eq("id", row.client_id).maybeSingle();
    if (error) throw error;
    if (!c) return { state: "skipped", code: "client_missing" };
    fullName = c.full_name;
    phone = row.recipient || c.phone;
  }
  const recipient = normalizeRecipient(phone);
  if (!recipient) return { state: "skipped", code: "no_whatsapp" };

  if (row.reserva_id && row.expect_status) {
    const { data: r, error } = await db.from("reservas").select("status_pagamento").eq("id", row.reserva_id).maybeSingle();
    if (error) throw error;
    if (!r || r.status_pagamento !== row.expect_status) return { state: "skipped", code: "status_changed" };
  }

  let agenda: { title: string | null; date: string | null; departure_time: string | null; meeting_point: string | null; requirements: string | null } | null = null;
  if (row.agenda_id) {
    const { data: a, error } = await db.from("agendas").select("title,date,departure_time,meeting_point,requirements").eq("id", row.agenda_id).maybeSingle();
    if (error) throw error;
    if (!a) return { state: "skipped", code: "agenda_missing" };
    agenda = a;
    if (typeof row.vars?.agenda_date === "string" && row.vars.agenda_date !== String(a.date || "").slice(0, 10)) return { state: "skipped", code: "agenda_changed" };
  }

  if (template.category === "MARKETING") {
    if (!row.client_id) return { state: "skipped", code: "no_marketing_consent" };
    // Exceção pontual, só gravável direto no banco pelo responsável (não existe no painel):
    // envia a quem não se manifestou, mas nunca a quem recusou ofertas.
    if (row.vars?.consent_scope === "not_refused") {
      if (await refusedMarketing(row.client_id)) return { state: "skipped", code: "refused_marketing" };
    } else if (!(await hasMarketingConsent(row.client_id))) return { state: "skipped", code: "no_marketing_consent" };
  }

  const vars = await extraVars(row, template);
  if ("skip" in vars) return { state: "skipped", code: String(vars.skip) };
  const resolved = resolveParams(template, { fullName, agenda, vars, today: brDate(todayBRIso()) });
  if ("missing" in resolved) return { state: "rejected", code: "missing_param:" + resolved.missing };

  const components: unknown[] = [{ type: "body", parameters: resolved.values.map(text => ({ type: "text", text })) }];
  if (template.contractButton) {
    if (!row.client_id) return { state: "rejected", code: "contract_without_client" };
    components.push({ type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: await newContractToken(row.client_id) }] });
  }

  const meta = metaConfig();
  if (!meta) return { state: "retry", code: "meta_config_missing", delayMin: 60 };
  let response: Response;
  try {
    response = await fetch(`https://graph.facebook.com/${meta.version}/${meta.phoneId}/messages`, {
      method: "POST", headers: { Authorization: "Bearer " + meta.token, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: recipient, type: "template", template: { name: template.name, language: { code: "pt_BR" }, components } }),
      signal: AbortSignal.timeout(10000), redirect: "error", cache: "no-store",
    });
  } catch {
    return { state: "uncertain", code: "transport" };
  }
  const json = await response.json().catch(() => null) as { messages?: { id?: string }[]; error?: { code?: number } } | null;
  const providerId = typeof json?.messages?.[0]?.id === "string" ? json.messages[0].id : undefined;
  if (response.ok && providerId) return { state: "accepted", providerId };
  return classifyMetaError(response.status, Number(json?.error?.code || 0), response.ok);
}

export function classifyMetaError(status: number, code: number, ok = false): Outcome {
  if (ok) return { state: "uncertain", code: "no_receipt" };
  if ([131049].includes(code)) return { state: "retry", code: String(code), delayMin: 1440 }; // limite de marketing por pessoa
  if ([132015, 132016].includes(code)) return { state: "retry", code: String(code), delayMin: 720 }; // modelo pausado
  // Limites explícitos: a Meta garante que não enviou, então dá para tentar de novo.
  if ([4, 80007, 130429, 131048, 131056, 133004].includes(code)) return { state: "retry", code: String(code) };
  // Erro genérico/5xx: pode ter saído. Não reenviar sozinho (evita mensagem duplicada).
  if (code === 131000 || status === 429 || status >= 500) return { state: "uncertain", code: String(code || status) };
  return { state: "rejected", code: String(code || status) };
}

export async function drainNiviTemplates(opts: { budgetMs?: number; max?: number } = {}) {
  const totals: Record<string, number> = {};
  if (!niviTemplatesEnabled()) return { disabled: true };
  const db = createSupabaseAdmin();
  const start = Date.now(), budget = opts.budgetMs ?? 40000, max = opts.max ?? 300;
  let processed = 0;
  while (Date.now() - start < budget && processed < max) {
    const { data, error } = await db.rpc("nivi_claim_template_outbox", { p_limit: 10 });
    if (error) throw error;
    const rows = (data || []) as Row[];
    if (!rows.length) break;
    await Promise.all(rows.map(async row => {
      let out: Outcome;
      try { out = await processRow(row); } catch { out = { state: "retry", code: "internal" }; }
      if (out.state === "retry" && row.attempts >= 6) out = { state: "rejected", code: "retry_limit:" + out.code };
      const delay = out.delayMin ?? RETRY_MINUTES[Math.min(row.attempts - 1, RETRY_MINUTES.length - 1)] ?? 60;
      const { error: ue } = await db.from(TABLE).update({
        state: out.state, error_code: out.code?.slice(0, 120) || null, provider_id: out.providerId || null,
        sent_at: out.state === "accepted" ? new Date().toISOString() : null,
        next_attempt_at: new Date(Date.now() + delay * 60000).toISOString(),
      }).eq("id", row.id).eq("state", "sending");
      if (ue) console.error("[Nivi templates] update failed");
      totals[out.state] = (totals[out.state] || 0) + 1;
    }));
    processed += rows.length;
  }
  return { processed, ...totals };
}

/** Mensagens agendadas por data da expedição, aniversário e assinatura pendente. Idempotente. */
export async function scheduleNiviTemplates() {
  const db = createSupabaseAdmin();
  const today = todayBRIso();
  const counts: Record<string, number> = {};
  const plan: { template: string; offset: number; needs: ("requirements" | "departure")[] }[] = [
    { template: "nivi_checklist_aventura", offset: 5, needs: ["requirements"] },
    { template: "nivi_instrucoes_embarque", offset: 2, needs: ["departure"] },
    { template: "nivi_lembrete_embarque", offset: 1, needs: ["departure"] },
    { template: "nivi_agradecimento_viagem", offset: -1, needs: [] },
    { template: "nivi_avaliacao_experiencia", offset: -3, needs: [] },
  ];
  for (const step of plan) {
    const date = addDays(today, step.offset);
    const { data: agendas, error } = await db.from("agendas").select("id,date,departure_time,meeting_point,requirements").eq("date", date);
    if (error) throw error;
    for (const a of agendas || []) {
      if (step.needs.includes("requirements") && !cleanParam(a.requirements)) continue;
      if (step.needs.includes("departure") && (!a.departure_time || !cleanParam(a.meeting_point))) continue;
      counts[step.template] = (counts[step.template] || 0) + await enqueueForParticipants(a.id, step.template, `${step.template}:${date}`, { agenda_date: String(a.date).slice(0, 10) }, "schedule");
    }
  }
  // Álbum: expedições dos últimos 60 dias que já têm fotos.
  const { data: recent, error: re } = await db.from("agendas").select("id,date").gte("date", addDays(today, -60)).lt("date", today);
  if (re) throw re;
  for (const a of recent || []) {
    const { count, error } = await db.from("fotos_trilhas").select("id", { count: "exact", head: true }).eq("agenda_id", a.id);
    if (error) throw error;
    if (count) counts.nivi_album_disponivel = (counts.nivi_album_disponivel || 0) + await enqueueForParticipants(a.id, "nivi_album_disponivel", "album", {}, "schedule");
  }
  // Assinatura pendente há 3 dias (uma vez por convite).
  const { data: invites, error: ie } = await db.from("contract_signing_invites").select("id,client_id")
    .is("used_at", null).gt("expires_at", new Date().toISOString())
    .lte("created_at", new Date(Date.now() - 3 * 86400000).toISOString()).gte("created_at", new Date(Date.now() - 4 * 86400000).toISOString()).limit(500);
  if (ie) throw ie;
  for (const inv of invites || []) {
    // O lembrete gera um link novo; sem esta trava ele se repetiria a cada 3 dias.
    const { count: recent, error: le } = await db.from(TABLE).select("id", { count: "exact", head: true })
      .eq("template", "nivi_lembrete_assinatura").eq("client_id", inv.client_id).gte("created_at", new Date(Date.now() - 30 * 86400000).toISOString());
    if (le) throw le;
    if (recent) continue;
    if (await enqueueNiviTemplate({ key: "lembrete_assinatura:" + inv.id, template: "nivi_lembrete_assinatura", clientId: inv.client_id, source: "schedule" })) counts.nivi_lembrete_assinatura = (counts.nivi_lembrete_assinatura || 0) + 1;
  }
  // Aniversário pelo modelo oficial (substitui o envio antigo quando ativado).
  if (process.env.NIVI_BIRTHDAY_VIA_TEMPLATE === "true") {
    const { data: consents, error: ce } = await db.from("iva_commercial_consents").select("client_id").eq("whatsapp_marketing", true).is("revoked_at", null).limit(5000);
    if (ce) throw ce;
    const ids = (consents || []).map(c => c.client_id);
    const md = today.slice(5);
    for (let i = 0; i < ids.length; i += 200) {
      const { data: clients, error } = await db.from("clients").select("id,birth_date").in("id", ids.slice(i, i + 200));
      if (error) throw error;
      for (const c of clients || []) {
        if (String(c.birth_date || "").slice(5, 10) !== md) continue;
        if (await enqueueNiviTemplate({ key: `aniversario:${c.id}:${today.slice(0, 4)}`, template: "nivi_aniversario", clientId: c.id, source: "schedule" })) counts.nivi_aniversario = (counts.nivi_aniversario || 0) + 1;
      }
    }
  }
  return counts;
}

export async function participantsOf(agendaId: string, includePending = false) {
  const { data, error } = await createSupabaseAdmin().from("reservas").select("id,client_id,status_pagamento")
    .eq("agenda_id", agendaId).in("status_pagamento", includePending ? ["pago", "pendente"] : ["pago"]);
  if (error) throw error;
  const seen = new Map<string, string>();
  for (const r of data || []) if (r.client_id && !seen.has(r.client_id)) seen.set(r.client_id, r.id);
  return [...seen.entries()].map(([clientId, reservaId]) => ({ clientId, reservaId }));
}

async function enqueueForParticipants(agendaId: string, template: string, keyPrefix: string, vars: Record<string, string>, source: EnqueueInput["source"]) {
  let n = 0;
  for (const p of await participantsOf(agendaId)) {
    if (await enqueueNiviTemplate({ key: `${keyPrefix}:${p.reservaId}`, template, clientId: p.clientId, agendaId, reservaId: p.reservaId, vars, expectStatus: "pago", source })) n++;
  }
  return n;
}

export type ManualTarget = { kind: "client"; clientId: string } | { kind: "agenda"; agendaId: string; includePending?: boolean } | { kind: "marketing" };

/** Envio pelo painel: valida, filtra consentimento de marketing e coloca na fila. */
export async function enqueueManual(input: { template: string; target: ManualTarget; agendaId?: string | null; vars: Record<string, string>; actorId: string }) {
  const template = getNiviTemplate(input.template);
  if (!template || template.external) throw Error("Este modelo é enviado automaticamente por outro fluxo.");
  const agendaId = input.target.kind === "agenda" ? input.target.agendaId : input.agendaId || null;
  let agenda: Record<string, unknown> | null = null;
  if (agendaId) {
    const { data, error } = await createSupabaseAdmin().from("agendas").select("title,date,departure_time,meeting_point,requirements").eq("id", agendaId).maybeSingle();
    if (error) throw error;
    if (!data) throw Error("Expedição não encontrada.");
    agenda = data;
  }
  const vars: Record<string, string> = {};
  for (const p of template.params) {
    const v = cleanParam(input.vars[p.key], p.key === "orientacoes" ? 500 : 200);
    if (v) { vars[p.key] = v; continue; }
    if (p.auto === "first_name" || p.auto === "today") continue;
    if (!p.auto) throw Error(`Preencha o campo "${p.label}".`);
    if (!agenda) throw Error("Escolha a expedição.");
    const field = p.auto === "agenda_title" ? "title" : p.auto === "agenda_date" ? "date" : p.auto;
    if (!cleanParam(agenda[field])) throw Error(`A expedição não tem "${p.label}" cadastrado. Preencha o campo ou cadastre na expedição.`);
  }
  const batch = randomUUID();
  let targets: { clientId: string; reservaId?: string }[] = [];
  if (input.target.kind === "client") targets = [{ clientId: input.target.clientId }];
  else if (input.target.kind === "agenda") targets = await participantsOf(input.target.agendaId, input.target.includePending);
  else {
    if (template.category !== "MARKETING") throw Error("Envio para toda a base só vale para modelos de marketing.");
    const { data, error } = await createSupabaseAdmin().from("iva_commercial_consents").select("client_id").eq("whatsapp_marketing", true).is("revoked_at", null).limit(3000);
    if (error) throw error;
    targets = (data || []).map(c => ({ clientId: c.client_id }));
  }
  let queued = 0;
  for (const t of targets) {
    if (await enqueueNiviTemplate({ key: `admin:${batch}:${t.clientId}`, template: template.name, clientId: t.clientId, agendaId, reservaId: t.reservaId || null, vars, source: input.target.kind === "marketing" ? "admin_broadcast" : "admin", actorId: input.actorId })) queued++;
  }
  return { batch, queued, total: targets.length };
}

export async function recentOutbox(limit = 60) {
  const db = createSupabaseAdmin();
  const { data, error } = await db.from(TABLE).select("id,template,state,error_code,source,created_at,sent_at,client_id,agenda_id").order("created_at", { ascending: false }).limit(limit);
  if (error) throw error;
  const ids = [...new Set((data || []).map(r => r.client_id).filter(Boolean))] as string[];
  const { data: clients } = ids.length ? await db.from("clients").select("id,full_name").in("id", ids) : { data: [] };
  const names = new Map((clients || []).map(c => [c.id, c.full_name]));
  const { count: pending } = await db.from(TABLE).select("id", { count: "exact", head: true }).in("state", ["pending", "retry"]);
  return { pending: pending || 0, rows: (data || []).map(r => ({ ...r, client_name: r.client_id ? names.get(r.client_id) || null : null })) };
}

export const niviSite = SITE;

// No máximo um processamento extra a cada 20 s por instância: rotas públicas
// chamam isto e não podem virar um gatilho de custo para quem fica repetindo a chamada.
const KICK_INTERVAL_MS = 20000;
let lastKick = 0;
export function shouldKick(now: number, last: number) {
  return now - last >= KICK_INTERVAL_MS;
}

/** Processa a fila logo após a resposta da rota (usar dentro de route handlers, depois da validação). */
export function kickNiviTemplates() {
  if (!niviTemplatesEnabled()) return;
  const now = Date.now();
  if (!shouldKick(now, lastKick)) return;
  lastKick = now;
  try {
    after(async () => { try { await drainNiviTemplates({ budgetMs: 20000, max: 40 }); } catch { console.error("[Nivi templates] drain failed"); } });
  } catch { /* fora de uma requisição: o cron processa depois */ }
}
