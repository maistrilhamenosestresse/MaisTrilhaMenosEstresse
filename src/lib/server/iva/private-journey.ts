import "server-only";
import { resolveMemoryIdentity } from "./memory";
import { selectIvaAgent, runIvaAgent, type IvaConversationContext } from "./supervisor";
import { sendIvaEventText } from "./outbound";
import { sendAdventureCard } from "./adventure-card";
import { sendWhatsAppCustomerQuickReplies } from "@/lib/whatsapp";
import { createIvaCheckoutLink } from "./sale-attribution";

export type PrivateJourneyInput = {
  deliveryKey: string;
  actorJid: string;
  text: string;
  conversationId?: string | null;
  queued: boolean;
  siteUrl: string;
  context?: Record<string, unknown>;
};

export type PrivateJourneyResult =
  | { handled: false; reason: "identity_not_verified" | "agent_not_available" }
  | { handled: true; agent: ReturnType<typeof selectIvaAgent>; queued: boolean; text: string; context?: IvaConversationContext };

/**
 * Runs the consent-aware private journey as one auditable unit. The caller is
 * responsible for deciding whether the message belongs to this flow. No data
 * supplied by a model can choose the identity used by database tools.
 */
export async function runPrivateIvaJourney(input: PrivateJourneyInput): Promise<PrivateJourneyResult> {
  const pendingAction = typeof input.context?.pendingAction === "string" ? input.context.pendingAction : undefined;
  const hasActiveTrail = typeof input.context?.activeTrailId === "string";
  const commercialContinuation = hasActiveTrail && /\b(quanto|valor|pre[cç]o|somos|pessoas?|vagas?|comprar|reservar|pagar|link|essa|mesma|esposa|esposo|mulher|marido|companheir[oa]|onde|dist[aâ]ncia|embarque|encontro|inclus[oa]s?|inclu[ií]d[oa]s?|transporte|alimenta[cç][aã]o|detalhes?)\b/i.test(input.text);
  const selected = selectIvaAgent(input.text);
  const agent = pendingAction === "post_sale_details" ? "pos_venda" : ["crm","pos_venda","fidelizacao","memoria","resultados","moderacao"].includes(selected) ? selected : commercialContinuation || ["choose_trail", "trail_details", "checkout", "participant_count"].includes(pendingAction || "") ? "vendas" : selected;
  // A WhatsApp contact does not need an account to read the public catalog.
  // Personal records remain scoped to a verified client identity.
  const identity = await resolveMemoryIdentity(input.actorJid);
  const result = await runIvaAgent({
    agent,
    actorJid: input.actorJid,
    text: input.text,
    verified: Boolean(identity),
    siteUrl: input.siteUrl,
    activeTrailId: typeof input.context?.activeTrailId === "string" ? input.context.activeTrailId : undefined,
    activeTrailTitle: typeof input.context?.activeTrailTitle === "string" ? input.context.activeTrailTitle : undefined,
    pendingAction,
    participantCount: typeof input.context?.participantCount === "number" ? input.context.participantCount : undefined,
    statedPreference: typeof input.context?.statedPreference === "string" ? input.context.statedPreference : undefined,
    offeredAgendaIds: Array.isArray(input.context?.offeredAgendaIds) ? input.context.offeredAgendaIds.filter((value): value is string => typeof value === "string") : undefined,
    offeredAgendaTitles: Array.isArray(input.context?.offeredAgendaTitles) ? input.context.offeredAgendaTitles.filter((value): value is string => typeof value === "string") : undefined,
  });
  if (result.status !== "ok" && result.status !== "needs_identity") return { handled: false, reason: "agent_not_available" };
  if (result.status === "ok" && !result.source) return { handled: false, reason: "agent_not_available" };
  let reply = result.status === "needs_identity"
    ? "Para proteger seus dados, preciso que seu WhatsApp esteja vinculado ao cadastro no site oficial. Posso ajudar com a agenda, valores e o link de compra sem cadastro."
    : result.text;
  const selectedId=result.context?.activeTrailId;
  const showCard=!input.queued&&result.status==="ok"&&agent==="vendas"&&selectedId&&selectedId!==input.context?.activeTrailId&&result.context?.pendingAction==="trail_details"&&!/\b(valor|preço|quanto|inclus|embarque|comprar|reservar)\b/i.test(input.text);
  const cardSent=showCard?await sendAdventureCard(input.actorJid,selectedId).catch(()=>false):false;
  const checkoutLink = selectedId && result.context?.pendingAction==="checkout" && result.status==="ok" && /https:\/\/[a-z0-9.-]+\/agenda\/[a-z0-9-]+/i.test(reply) ? reply.match(/https:\/\/[a-z0-9.-]+\/agenda\/[a-z0-9-]+/i)?.[0] : undefined;
  const trackedLink=process.env.IVA_SALES_PUBLIC_LINKS_ENABLED==="true"&&checkoutLink&&selectedId&&checkoutLink.endsWith("/agenda/"+selectedId)&&identity&&input.conversationId
   ?await createIvaCheckoutLink({url:checkoutLink,agendaId:selectedId,clientId:identity.clientId,jid:input.actorJid,conversationId:input.conversationId,deliveryKey:input.deliveryKey}).catch(()=>null):null;
  if(trackedLink&&checkoutLink)reply=reply.replace(checkoutLink,trackedLink);
  const checkoutSent = !input.queued && checkoutLink && selectedId && checkoutLink.endsWith("/agenda/"+selectedId) ? await sendWhatsAppCustomerQuickReplies(input.actorJid,reply,{title:"Nivi • Reservas",buttons:[{type:"cta_url",displayText:"🛒 Finalizar minha reserva",url:trackedLink||checkoutLink},{type:"quick_reply",displayText:"👥 Calcular para mais pessoas",id:"iva_trip_price:"+selectedId},{type:"quick_reply",displayText:"🙋 Falar com um guia",id:"iva_menu_guide"}]}).catch(()=>false):false;
  const sent = cardSent || checkoutSent || await sendIvaEventText({
    key: `wa:${input.deliveryKey}:private-supervisor`,
    target: input.actorJid,
    text: reply,
    conversationId: input.conversationId,
    queued: input.queued,
  });
  if (!sent) throw new Error("Falha na entrega da resposta comercial");
  return { handled: true, agent, queued: input.queued, text: reply, context: result.context };
}
