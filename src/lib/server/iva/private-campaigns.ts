import "server-only";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
import { findAgendaCandidates } from "./tools/agendas";
import { findWhatsAppGroupsByName, getWhatsAppGroupInfo, getWhatsAppGroupParticipants } from "@/lib/whatsapp";

export type CampaignRequest = { trail: string; group: string; discountPercent: number; installments: number };
export type CampaignAuthorizationState = { owner: boolean; verifiedAdminIdentity: boolean; campaigns: boolean; discounts: boolean };
export type CampaignControl = { action: "consult" | "pause" | "end"; campaignId: string };
export type CampaignDraftContext = { pendingCampaignIntent?: boolean; campaignAgendaId?: string; campaignTrailTitle?: string; campaignGroup?: string; campaignDiscountPercent?: number };
export type CampaignDraftTurn = { handled: boolean; ready: boolean; response?: string; canonicalCommand?: string; context?: CampaignDraftContext; errorCode?: "agenda_unavailable" | "trail_not_found" };
export function parseCampaignControl(text: string): CampaignControl | null { const action = /\b(consultar|status)\b/i.test(text) ? "consult" : /\b(pausar|pause)\b/i.test(text) ? "pause" : /\b(encerrar|cancelar)\b/i.test(text) ? "end" : null; const id = /\b[0-9a-f]{8}-[0-9a-f-]{27,}\b/i.exec(text)?.[0]; return action && id ? { action, campaignId: id } : null; }
export function campaignDeliveryAllowed(input: { consent: boolean; revoked: boolean; alreadyQueued: boolean; lastContactAt?: string | null; now?: number }) { const now = input.now ?? Date.now(); const hour = Number(new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", hour12: false }).format(new Date(now))); if (!input.consent || input.revoked) return { allowed: false, reason: "consent" }; if (input.alreadyQueued) return { allowed: false, reason: "duplicate" }; if (hour < 9 || hour >= 20) return { allowed: false, reason: "quiet_hours" }; if (input.lastContactAt && now - new Date(input.lastContactAt).getTime() < 7 * 86400000) return { allowed: false, reason: "frequency" }; return { allowed: true as const }; }
export function parsePrivateCampaignCommand(text: string): CampaignRequest | null {
  const match = text.match(/venda\s+(?:a\s+)?(.+?)\s+para\s+(?:(?:todos|os)\s+)?(?:integrantes(?:\s+autorizados)?\s+)?d[oa]\s+grupo\s+(.+?)(?=\s*[.,]|\s+pode\s+(?:dar|oferecer)|$)/i);
  if (!match) return null;
  const discount = Number(/(?:at[eé]\s+)?(\d{1,2})%\s+de\s+desconto/i.exec(text)?.[1] || 0);
  const installments = Number(/at[eé]\s+(\d{1,2})\s+vezes/i.exec(text)?.[1] || 1);
  return { trail: match[1].trim(), group: match[2].trim(), discountPercent: discount, installments };
}

export async function resolvePrivateCampaignTurn(text: string, previous: CampaignDraftContext = {}): Promise<CampaignDraftTurn> {
  const normalized = normalizeGroupName(text);
  const continuation = previous.pendingCampaignIntent === true && (/^(?:o )?grupo\b/.test(normalized) || /\d{10,20}@g\.us/.test(text));
  const explicit = /\b(venda|vender|ofereca|oferecer|inicie uma campanha|crie uma campanha)\b/.test(normalized) || continuation;
  if (!explicit) return { handled: false, ready: false };
  const groupFirst = /\b(?:venda|vender|ofereca|oferecer)\s+para\s+(?:(?:todos|as pessoas|os integrantes)(?:\s+que\s+est[aã]o)?\s+)?(?:(?:d[oa]|n[oa])\s+)?grupo\s+(.+?)\s+(?:a\s+)?trilha\s+(.+?)(?=\s*[.,]|\s+com\s+\d|$)/i.exec(text);
  const trailMatch = /\b(?:venda|vender|ofereca|oferecer)\s+(?:a\s+|o\s+|uma\s+|a trilha\s+)?(.+?)(?=\s+(?:para|ao|aos|no|com)\b|$)/i.exec(text);
  let trailText = groupFirst?.[2]?.trim() || trailMatch?.[1]?.trim() || previous.campaignTrailTitle || "";
  if (/^para\b/i.test(trailText) || /^(?:as )?pessoas$|^(?:os )?integrantes$/i.test(trailText)) trailText = "";
  const groupMatch = /\bgrupo\s+(.+?)(?=\s*[.,]|\s+com\s+\d|\s+pode\s|$)/i.exec(text);
  const group = groupFirst?.[1]?.trim() || groupMatch?.[1]?.trim() || previous.campaignGroup || "";
  const discountPercent = Number(/(?:at[eé]\s+)?(\d{1,2})%\s+de\s+desconto/i.exec(text)?.[1] || previous.campaignDiscountPercent || 0);
  let agendaId = previous.campaignAgendaId || "";
  let trailTitle = previous.campaignTrailTitle || "";
  if (trailText && normalizeGroupName(trailText) !== normalizeGroupName(previous.campaignTrailTitle || "")) {
    try {
      const candidates = await findAgendaCandidates(trailText, false);
      if (!candidates.length) return { handled: true, ready: false, response: `Não encontrei *${trailText}* na agenda oficial. Nenhuma campanha foi criada.`, errorCode: "trail_not_found", context: { ...previous, pendingCampaignIntent: true, campaignGroup: group || undefined } };
      if (candidates.length > 1) return { handled: true, ready: false, response: "Encontrei mais de uma edição dessa trilha. Informe a data para eu usar a agenda correta.", context: { ...previous, pendingCampaignIntent: true, campaignGroup: group || undefined } };
      agendaId = candidates[0].id; trailTitle = candidates[0].title;
    } catch {
      return { handled: true, ready: false, response: "A consulta à agenda falhou temporariamente. Mantive a intenção da campanha; tente novamente em instantes.", errorCode: "agenda_unavailable", context: { ...previous, pendingCampaignIntent: true, campaignGroup: group || undefined } };
    }
  }
  const context: CampaignDraftContext = { pendingCampaignIntent: true, campaignAgendaId: agendaId || undefined, campaignTrailTitle: trailTitle || undefined, campaignGroup: group || undefined, campaignDiscountPercent: discountPercent };
  if (!trailTitle && !group) return { handled: true, ready: false, response: "Qual trilha e qual grupo você quer usar na campanha?", context };
  if (!trailTitle) return { handled: true, ready: false, response: `Qual trilha você quer oferecer ao grupo *${group}*?`, context };
  if (!group) return { handled: true, ready: false, response: `Encontrei *${trailTitle}* na agenda. Qual é o nome exato ou JID do grupo?`, context };
  const canonicalCommand = `Venda a ${trailTitle} para os integrantes do grupo ${group}${discountPercent ? `. Pode oferecer ${discountPercent}% de desconto.` : "."}`;
  return { handled: true, ready: true, canonicalCommand, context };
}

export function campaignAuthorizationFailure(request: CampaignRequest, state: CampaignAuthorizationState) {
  if (!state.owner || !state.verifiedAdminIdentity || !state.campaigns) return "campaigns" as const;
  if (request.discountPercent > 0 && !state.discounts) return "discounts" as const;
  return null;
}

const normalizeGroupName = (value: string) => value.toLocaleLowerCase("pt-BR").normalize("NFD")
  .replace(/\p{Diacritic}/gu, "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();

export async function preparePrivateCampaign(command: string, actorJid: string) {
  const request = parsePrivateCampaignCommand(command); if (!request) throw new Error("Comando de campanha inválido");
  const [agenda] = await findAgendaCandidates(request.trail, false); if (!agenda) throw new Error("Trilha não encontrada");
  const directJid = /^\d{10,20}@g\.us$/.test(request.group) ? request.group : "";
  const directInfo = directJid ? await getWhatsAppGroupInfo(directJid) : null;
  const groups = directJid && directInfo?.subject ? [{ jid: directJid, subject: directInfo.subject }] : await findWhatsAppGroupsByName(request.group); if (!groups.length) throw new Error("Grupo não encontrado na sessão WA-AKG");
  if (groups.length > 1) throw new Error("Grupo ambíguo; informe o nome completo");
  if (!directJid && normalizeGroupName(groups[0].subject) !== normalizeGroupName(request.group)) {
    throw new Error(`Encontrei apenas um nome aproximado: "${groups[0].subject}". Confirme usando o nome exato ou o JID do grupo`);
  }
  const participants = await getWhatsAppGroupParticipants(groups[0].jid);
  const db = createSupabaseAdmin();
  const { data: identities } = participants.length ? await db.from("whatsapp_client_identities").select("client_id,whatsapp_jid,verified_at").in("whatsapp_jid", participants) : { data: [] };
  const clientIds = [...new Set((identities || []).map((item: any) => item.client_id).filter(Boolean))];
  const { data: consents } = clientIds.length ? await db.from("iva_commercial_consents").select("client_id,whatsapp_marketing,revoked_at").in("client_id", clientIds) : { data: [] };
  const consentByClient = new Map((consents || []).map((item: any) => [item.client_id, item]));
  const identityByJid = new Map((identities || []).map((item: any) => [item.whatsapp_jid, item]));
  const audience = participants.map((jid) => { const identity: any = identityByJid.get(jid); const consent: any = identity && consentByClient.get(identity.client_id); const eligibility = !identity?.verified_at ? "unresolved" : consent?.revoked_at ? "revoked" : consent?.whatsapp_marketing === true ? "eligible" : "no_consent"; return { jid, clientId: identity?.client_id || null, eligibility }; });
  const supportsCard = Array.isArray((agenda as any).accepted_payment_methods) && (agenda as any).accepted_payment_methods.includes("CREDIT_CARD");
  const commercialTermsVerified = request.discountPercent === 0 && request.installments <= 1;
  const { data: campaign, error } = await db.from("iva_sales_campaigns").insert({ agenda_id: agenda.id, source_group_jid: groups[0].jid, source_group_name: groups[0].subject, requested_by: actorJid, status: commercialTermsVerified ? "draft" : "blocked", requested_discount_percent: request.discountPercent, requested_installments: request.installments }).select("id").single();
  if (error) throw error;
  if (audience.length) await db.from("iva_sales_campaign_audience").insert(audience.map((item) => ({ campaign_id: campaign.id, client_id: item.clientId, whatsapp_jid: item.jid, eligibility: item.eligibility, reason: item.eligibility === "eligible" ? null : item.eligibility })));
  return { campaignId: campaign.id, groupName: groups[0].subject, participants: participants.length, eligible: audience.filter((item) => item.eligibility === "eligible").length, unresolved: audience.filter((item) => item.eligibility !== "eligible").length, status: commercialTermsVerified ? "draft" : "blocked", limitations: [request.discountPercent > 0 ? "desconto solicitado não possui cupom de campanha validado no checkout" : "", request.installments > 1 ? (supportsCard ? "cartão aceito, mas quantidade de parcelas sem juros não está registrada" : "cartão não confirmado para esta agenda") : ""].filter(Boolean) };
}

export async function controlPrivateCampaign(control: CampaignControl) { const db = createSupabaseAdmin(); const { data, error } = control.action === "consult" ? await db.from("iva_sales_campaigns").select("id,status,source_group_name,created_at").eq("id", control.campaignId).maybeSingle() : await db.from("iva_sales_campaigns").update({ status: control.action === "pause" ? "paused" : "cancelled", updated_at: new Date().toISOString() }).eq("id", control.campaignId).in("status", ["draft", "approved", "paused"]).select("id,status,source_group_name,created_at").maybeSingle(); if (error) throw error; if (!data) throw new Error("Campanha não encontrada ou transição não permitida"); return data; }
export async function revokePrivateCampaignConsent(actorJid: string) { const db = createSupabaseAdmin(); const { data: identity } = await db.from("whatsapp_client_identities").select("client_id,verified_at").eq("whatsapp_jid", actorJid).maybeSingle(); if (!identity?.client_id || !identity.verified_at) throw new Error("Identidade não vinculada"); const { error } = await db.from("iva_commercial_consents").upsert({ client_id: identity.client_id, whatsapp_marketing: false, source: "whatsapp_opt_out", revoked_at: new Date().toISOString(), updated_at: new Date().toISOString() }, { onConflict: "client_id" }); if (error) throw error; return true; }
