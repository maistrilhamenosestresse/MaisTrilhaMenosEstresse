import "server-only";
import { agendaAvailability, findAgendaById, findAgendaCandidates, listUpcomingAgendas, type IvaAgenda } from "@/lib/server/iva/tools/agendas";
import { listIvaMemories } from "./memory";
import { listOwnInterests, recordInboundInterest } from "./commercial";
import { commercialPerformanceSnapshot, ownLoyaltySnapshot, ownPostSaleReservations, ownPurchaseJourneySnapshot, ownReferralCode } from "./commercial-agent-data";
import { describePurchaseJourney } from "./purchase-journey";
import { matchExactAgendaTitle, matchMentionedAgendaTitle } from "./private-supervisor";
import { normalizeCustomerText, isPublicCatalogQuestion } from "./customer-entry";
import {discoverAgendas,fuzzyTitleCandidates} from "./agenda-discovery";

export type IvaAgentName = "atendimento" | "vendas" | "crm" | "pos_venda" | "fidelizacao" | "memoria" | "moderacao" | "instagram" | "design" | "video" | "voz" | "resultados";
export type IvaToolPermission = "public_read" | "private_read" | "draft_write" | "external_write";
export type IvaConversationContext = { activeTrailId?: string; activeTrailTitle?: string; pendingAction?: string; participantCount?: number; statedPreference?: string; lastIntent?: string; lastQuestion?: string; offeredAgendaIds?: string[]; offeredAgendaTitles?: string[] };
export type IvaAdminToolResult = { text: string; source: string; context?: IvaConversationContext };
export type IvaAgentRequest = { agent: IvaAgentName; actorJid: string; text: string; groupJid?: string; verified: boolean; adminAuthorized?: boolean; approvedExternalAction?: boolean; siteUrl?: string; adminToolProvider?: (input: { actorJid: string; text: string }) => Promise<IvaAdminToolResult> } & IvaConversationContext;
export type IvaAgentResult = { status: "ok" | "needs_identity" | "needs_approval" | "not_available"; text: string; source?: string; context?: IvaConversationContext };

const agentPermissions: Record<IvaAgentName, IvaToolPermission> = {
  atendimento: "public_read", vendas: "public_read", crm: "private_read", pos_venda: "private_read", fidelizacao: "private_read", memoria: "private_read", moderacao: "private_read", instagram: "external_write", design: "draft_write", video: "draft_write", voz: "draft_write", resultados: "private_read",
};
const normalized = (value: string) => value.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{Diacritic}/gu, "");
const conversational = normalizeCustomerText;
const responseVariant = (actorJid: string, size: number) => [...actorJid].reduce((sum, char) => sum + char.charCodeAt(0), 0) % size;
function officialExcerpt(description: string | null | undefined, query: string) {
  if (!description?.trim()) return null;
  const parts = description.split(/(?<=[.!?])\s+|\n+/).map((part) => part.trim()).filter(Boolean);
  const transportTerms = /\b(transporte|van|onibus|ônibus|embarque|saida|saída|incluso|incluido|incluído)\b/i;
  const relevant = /\b(transporte|como (?:a gente|nos) (?:vai|vamos))\b/.test(query) ? parts.filter((part) => transportTerms.test(part)) : parts;
  return (relevant.length ? relevant : parts).slice(0, 2).join(" ").slice(0, 500);
}

function participantCountFromText(text: string, previous?: number) {
  const value = normalized(text);
  const numeric = /\b(\d{1,2})\s*(?:pessoas?|vagas?|adultos?|passageiros?|pax)\b/.exec(value)?.[1] || /\b(?:somos\s+|(?:para|pra|quero|preciso de)\s+)(\d{1,2})(?:\s+(?:pessoas|vagas?))?\b/.exec(value)?.[1];
  if(numeric && Number(numeric)<1)return undefined;
  if (numeric) return Number(numeric);
  const words: Record<string, number> = { uma: 1, um: 1, duas: 2, dois: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10 };
  const written = /\b(uma|um|duas|dois|tres|quatro|cinco|seis|sete|oito|nove|dez)\s+(?:pessoas?|vagas?|adultos?|passageiros?)\b/.exec(value)?.[1] || /\bsomos\s+(uma|um|duas|dois|tres|quatro|cinco|seis|sete|oito|nove|dez)\b/.exec(value)?.[1]
    || /\b(?:para|pra|quero|preciso de)\s+(uma|um|duas|dois|tres|quatro|cinco|seis|sete|oito|nove|dez)\s+(?:pessoas|vagas?)\b/.exec(value)?.[1];
  if (written) return words[written];
  if (/\b(?:nos dois|eu e (?:minha esposa|meu esposo|minha mulher|meu marido|meu companheiro|minha companheira))\b/.test(value)) return 2;
  if (/\b(?:minha esposa|meu esposo|minha mulher|meu marido|meu companheiro|minha companheira) tambem\b/.test(value)) return Math.max(2, (previous || 1) + 1);
  return previous;
}

export function authorizeIvaAgent(request: IvaAgentRequest) {
  const permission = agentPermissions[request.agent];
  if (["moderacao", "resultados"].includes(request.agent) && !request.adminAuthorized) return "needs_identity" as const;
  if (permission === "external_write" && !request.approvedExternalAction) return "needs_approval" as const;
  if (permission === "private_read" && (request.groupJid || !request.verified)) return "needs_identity" as const;
  return "ok" as const;
}

export function selectIvaAgent(text: string): IvaAgentName {
  const value = normalized(text);
  if (/\b(receita|conversao|funil|resultado comercial|vendas no periodo)\b/.test(value)) return "resultados";
  if (/\b(pos venda|avaliacao|como foi|depois da trilha|minhas reservas|compras anteriores|historico de compras)\b/.test(value)) return "pos_venda";
  if (/\b(memoria|preferencias|lembra de mim|excluir (?:meus )?dados)\b/.test(value)) return "memoria";
  if (/\b(pontos? de (?:embarque|encontro)|onde embarco)\b/.test(value)) return "vendas";
  if (/\b(pontos|xp|nivel|fidelidade|indicacao|meu link|beneficio)\b/.test(value)) return "fidelizacao";
  if (/\b(interesse|funil|crm|acompanhamento)\b/.test(value)) return "crm";
  if (/\b(comprar|reservar|agendar|preco|valor|vaga|trilha|agenda|cachoeira)\b/.test(value)) return "vendas";
  return "atendimento";
}

function matchesPreference(agenda: IvaAgenda, text: string) {
  const query = normalized(text);
  const searchable = normalized([agenda.title, agenda.description, agenda.difficulty, agenda.meeting_point].filter(Boolean).join(" "));
  const desired = ["cachoeira", "leve", "moderada", "familia", "crianca", "montanha", "aventura"].filter((word) => query.includes(word));
  return !desired.length || desired.some((word) => searchable.includes(word));
}

async function formatAgendaOffer(agenda: IvaAgenda) {
  const availability = await agendaAvailability(agenda.id, agenda.max_capacity);
  const date = new Date(`${agenda.date}T12:00:00`).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const price = agenda.price == null ? "valor a confirmar" : Number(agenda.price).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const seats = availability.available == null ? "vagas a confirmar" : availability.available === 0 ? "ESGOTADO — 0 vagas" : `${availability.available} vaga${availability.available === 1 ? "" : "s"}`;
  return `*${agenda.title}* — ${date}\n${price} · ${seats}`;
}

export async function runIvaAgent(request: IvaAgentRequest): Promise<IvaAgentResult> {
  const authorization = authorizeIvaAgent(request);
  if (authorization !== "ok") return { status: authorization, text: authorization === "needs_identity" ? "Essa consulta exige identidade verificada no privado." : "Essa ação exige aprovação humana antes de continuar." };
  if (request.adminAuthorized && request.adminToolProvider) {
    const result = await request.adminToolProvider({ actorJid: request.actorJid, text: request.text });
    return { status: "ok", text: result.text, source: result.source, context: result.context };
  }

  if (request.agent === "vendas" || request.agent === "atendimento") {
    const query = conversational(request.text);
    const broadDiscovery = isPublicCatalogQuestion(request.text) || /\b(quais trilhas|agenda|disponiveis|proxima trilha|fim de semana|sair da rotina|me ajuda (?:a )?escolher|recomenda|indica|quero (?:fazer )?(?:uma )?trilha|trilha com|cachoeira|duas pessoas)\b/.test(query);
    const asksPrice = /\b(quanto custa|quanto fica|quanto da|qual o valor|valor|preco)\b/.test(query);
    const asksPurchase = /\b(reservar (?:a |minha |uma )?vaga|garantir (?:a |minha )?vaga|finalizar (?:a |minha )?reserva|como (?:faco|faz|posso) (?:para|pra) (?:comprar|reservar|agendar)|como (?:compro|reservo|agendo)|quero (?:comprar|reservar|pagar|agendar)|me manda (?:o )?link|manda (?:o )?link|pode (?:me )?(?:enviar|mandar) (?:o )?link)\b/.test(query) || (request.pendingAction === "trail_details" && /^(sim|pode|manda|quero|por favor)[.! ]*$/.test(query));
    const asksBoarding = /\b(pontos? de (?:embarque|encontro)|onde (?:embarco|encontro)|local de embarque)\b/.test(query);
    const asksIncluded = /\b(o que (?:esta |vem )?inclus[oa]|inclus[oa]s?|incluid[oa]s?|o que inclui|cafe da manha)\b/.test(query);
    const asksOfficialDetails = asksBoarding || asksIncluded || /\b(onde fica|localizacao|distancia|quantos km|alimentacao|transporte|como (?:a gente|nos) (?:vai|vamos)|informacao oficial|caracteristicas|detalhes|dificuldade|duracao)\b/.test(query);
    const asksCheckoutRetry = /\b(deu erro|checkout (?:falhou|nao abriu|nao funciona)|nao consegui (?:comprar|pagar|finalizar)|retomar|continuar (?:a )?compra)\b/.test(query);
    const asksCancelPurchase = /\b(cancelar|cancela|desistir|desisti)\b.*\b(compra|checkout|reserva|pagamento)\b|\bnao quero mais\b/.test(query);
    const asksPurchaseStatus = /\b(como esta (?:minha )?compra|acompanhar (?:minha )?compra|qual (?:o )?status|ja paguei|paguei|pagamento foi confirmado)\b/.test(query);
    if (asksPurchaseStatus && (!request.verified || request.groupJid)) return { status: "needs_identity", text: "A confirmação de pagamento exige cadastro vinculado ao WhatsApp." };
    const awaitingCount=request.pendingAction==="participant_count";
    const bareCount=awaitingCount && /^\s*[1-9]\d?[.!? ]*$/.test(query)?Number(query.replace(/\D/g,"")):undefined;
    const parsedParticipantCount = bareCount ?? participantCountFromText(query);
    const asksCountPrompt=/\bcalcular para mais pessoas\b/.test(query);
    const asksSeats = /\b(tem vagas?|ha vagas?|quantas vagas|ainda tem vaga|disponibilidade)\b/.test(query);
    const explicitCatalog = isPublicCatalogQuestion(request.text) || /\b(quais trilhas|lista de trilhas|trilhas disponiveis|quais viagens|quais passeios|quais aventuras|trilhas (?:tem|voces tem))\b/.test(query);
    const upcomingOffers = await listUpcomingAgendas(20);
    const exactNamed = matchExactAgendaTitle(request.text,upcomingOffers);
    const discovery=discoverAgendas(request.text,upcomingOffers,request.activeTrailId);
    if(discovery?.nearest){
      const available=await Promise.all(discovery.candidates.map(async a=>({a,v:await agendaAvailability(a.id,a.max_capacity)})));
      const first=available.find(x=>x.v.available!=null&&x.v.available>0);
      if(!first)return {status:"ok",source:"agendas+reservas",text:"Não encontrei uma próxima saída com vagas confirmadas. Quer ver as opções da agenda?",context:{pendingAction:"choose_trail",activeTrailId:"",activeTrailTitle:""}};
      return {status:"ok",source:"agendas+reservas",text:"A próxima aventura com vagas confirmadas é esta 🧡\n\n"+await formatAgendaOffer(first.a)+"\n\nQuer saber o que está incluso?",context:{activeTrailId:first.a.id,activeTrailTitle:first.a.title,pendingAction:"trail_details"}};
    }
    const fuzzy= !explicitCatalog&&!discovery&&!broadDiscovery ? fuzzyTitleCandidates(request.text,upcomingOffers):[];
    const namedAgenda = discovery ? undefined : exactNamed || (!explicitCatalog ? matchMentionedAgendaTitle(request.text,upcomingOffers) : undefined) || (fuzzy.length===1?fuzzy[0]:undefined);
    const choices=discovery?.candidates || (!namedAgenda&&fuzzy.length>1?fuzzy:undefined);
    if(choices && (choices.length!==1 || discovery?.missingMetric)){
      const context:IvaConversationContext={activeTrailId:"",activeTrailTitle:"",pendingAction:"choose_trail",offeredAgendaIds:choices.slice(0,5).map(a=>a.id),offeredAgendaTitles:choices.slice(0,5).map(a=>a.title)};
      if(!choices.length)return {status:"ok",source:"agendas",text:`Não encontrei uma aventura com ${discovery?.label||"esse perfil"} confirmada na agenda. Quer que eu procure outra opção?`,context};
      const offers=await Promise.all(choices.slice(0,5).map(formatAgendaOffer));
      return {status:"ok",source:"agendas+reservas",text:`${discovery?.missingMetric?"Ainda não tenho dados suficientes para comparar com segurança. Posso te mostrar estas opções e confirmar a dificuldade ou distância com a equipe:":"Encontrei estas opções"+(discovery?" para "+discovery.label:"")+"."}\n\n${offers.join("\n\n")}\n\nQual delas você quer conhecer melhor?`,context};
    }
    const resolvedNamed=choices?.[0]||namedAgenda;
    if (asksPrice && !resolvedNamed && !request.activeTrailId && !request.activeTrailTitle && request.pendingAction !== "choose_trail" && !/\bproxima trilha\b/.test(query) && /^(?:qual (?:o )?(?:valor|preco)|quanto custa|quanto fica|quanto da|valor|preco)[?! .]*$/.test(query)) return {status:"ok",source:"agendas",text:"Qual aventura você quer consultar? Posso mostrar as próximas trilhas com valores.",context:{pendingAction:"choose_trail"}};
    if (asksPrice && !resolvedNamed && request.pendingAction === "choose_trail" && !request.activeTrailId && !request.activeTrailTitle) {
      return { status: "ok", source: "conversation_context", text: "Claro. Para calcular o total certinho, qual das trilhas que mostrei você escolheu? Pode mandar só o nome.", context: { pendingAction: "choose_trail" } };
    }
    const offered = (request.offeredAgendaIds || []).flatMap(id => upcomingOffers.filter(agenda => agenda.id === id));
    const ordinal = /\b(?:a |essa )?primeira\b/.test(query) ? 0 : /\b(?:a |essa )?segunda\b/.test(query) ? 1 : /\b(?:a |essa )?terceira\b/.test(query) ? 2 : /\b(?:a |essa )?quarta\b/.test(query) ? 3 : undefined;
    const implicitFirst = offered.length === 1 && /\b(gostei dessa|pode ser essa|quero essa)\b/.test(query) ? 0 : undefined;
    const selectedFromOffer = resolvedNamed || (request.pendingAction === "choose_trail" ? (
      (ordinal ?? implicitFirst) != null ? offered[(ordinal ?? implicitFirst)!] : offered
        .map((agenda) => {
          const title = normalized(agenda.title);
          const distinctive = title.split(/\s+/).filter((word) => word.length > 3 && !["cachoeira", "trilha", "serra"].includes(word));
          const score = query.includes(title) ? 100 : distinctive.filter((word) => query.includes(word)).length;
          return { agenda, score };
        })
        .sort((a, b) => b.score - a.score)[0]?.score
        ? offered.map((agenda) => ({ agenda, title: normalized(agenda.title), score: normalized(agenda.title).split(/\s+/).filter((word) => word.length > 3 && query.includes(word)).length + (query.includes(normalized(agenda.title)) ? 100 : 0) })).sort((a, b) => b.score - a.score)[0]?.agenda
        : undefined
    ) : undefined);
    if (request.pendingAction === "choose_trail" && offered.length > 1 && !selectedFromOffer && (asksPurchase || asksOfficialDetails || /\b(gostei dessa|pode ser essa|quero essa)\b/.test(query))) return { status: "ok", source: "conversation_context", text: "Qual das trilhas você escolheu? Envie o nome ou a posição na lista.", context: { pendingAction: "choose_trail" } };
    const explicitNext = /\b(proxima trilha|proximo passeio|proxima aventura)\b/.test(query);
    const contextualFollowUp = !explicitNext && !explicitCatalog && (Boolean(selectedFromOffer) || asksCountPrompt || asksSeats || parsedParticipantCount != null || asksPrice || asksPurchase || asksOfficialDetails || asksCheckoutRetry || asksCancelPurchase || asksPurchaseStatus || /\b(sim|essa|essa mesmo|nos dois|somos (?:\d+|uma|um|duas|dois|tres|quatro|cinco|seis|sete|oito|nove|dez)|(?:esposa|esposo|mulher|marido|companheir[oa]) tambem|quero (?:duas|2) vagas?|quero reservar|quero agendar|gostei|pode ser|me manda (?:o )?link|como pago)\b/.test(query));
    const activeAgenda = selectedFromOffer || (contextualFollowUp && request.activeTrailId ? upcomingOffers.find(a=>a.id===request.activeTrailId) || await findAgendaById(request.activeTrailId) : null);
    if (asksPurchase && !activeAgenda && !request.activeTrailTitle && !namedAgenda && /^(?:reservar (?:a |minha |uma )?vaga|garantir (?:a |minha )?vaga|finalizar (?:a |minha )?reserva)[.!? ]*$/.test(query)) return {status:"ok",source:"conversation_context",text:"Qual aventura você quer reservar? Envie o nome para eu conferir as vagas e o link correto.",context:{pendingAction:"choose_trail"}};
    const activeTitleMatches = contextualFollowUp && !activeAgenda && request.activeTrailTitle
      ? await findAgendaCandidates(request.activeTrailTitle, false) : [];
    let agendas = explicitNext ? upcomingOffers.slice(0,1) : activeAgenda ? [activeAgenda] : activeTitleMatches.length ? activeTitleMatches : broadDiscovery || explicitCatalog ? upcomingOffers.filter((agenda) => matchesPreference(agenda, request.text)) : await findAgendaCandidates(request.text, false);
    if (!agendas.length && request.verified && !request.groupJid && process.env.IVA_MEMORY_ENABLED === "true") {
      const preferences = await listIvaMemories(request.actorJid, "preference").catch((error: unknown) => {
        if (error instanceof Error && error.message.includes("Consentimento de memória ausente")) return [];
        throw error;
      });
      const remembered = preferences.find((item) => ["destino", "trilha_favorita", "regiao", "estilo", "ambiente", "dificuldade"].includes(item.key));
      if (remembered && /^[\p{L}\s,-]{3,120}$/u.test(remembered.value)) {
        const upcoming = await listUpcomingAgendas(12);
        agendas = upcoming.filter((agenda) => matchesPreference(agenda, remembered.value));
        if (!agendas.length) agendas = await findAgendaCandidates(remembered.value, false);
      }
    }
    if (!agendas.length) return { status: "ok", text: "Não encontrei uma experiência publicada que combine com esses critérios. Você prefere cachoeira, montanha, passeio leve ou uma data específica?", source: "agendas" };

    const wantsList = (explicitCatalog || /\b(quais|mostre|lista|disponiveis|agenda|me ajuda (?:a )?escolher|recomenda|indica|sair da rotina|trilha com|cachoeira|duas pessoas)\b/.test(query)) && !explicitNext && !activeAgenda && !activeTitleMatches.length;
    if (wantsList) {
      const offers = await Promise.all(agendas.slice(0, 5).map(formatAgendaOffer));
      const participantCount = participantCountFromText(query);
      const statedPreference = /\bcachoeira\b/.test(query) ? "cachoeira" : /\bleve\b/.test(query) ? "leve" : undefined;
      const offeredAgendaIds = agendas.slice(0, 5).map((agenda) => agenda.id);
      const offeredAgendaTitles = agendas.slice(0, 5).map((agenda) => agenda.title);
      return { status: "ok", source: "agendas+reservas", text: `Encontrei estas opções na agenda:\n\n${offers.join("\n\n")}\n\nOs valores e as vagas vieram do sistema agora. Qual delas combina mais com você?`, context: agendas.length === 1 ? { activeTrailId: agendas[0].id, activeTrailTitle: agendas[0].title, pendingAction: "choose_trail", participantCount, statedPreference, lastIntent: "trail_recommendation", lastQuestion: "choose_trail", offeredAgendaIds, offeredAgendaTitles } : { activeTrailId:"",activeTrailTitle:"",pendingAction: "choose_trail", participantCount, statedPreference, lastIntent: "trail_recommendation", lastQuestion: "choose_trail", offeredAgendaIds, offeredAgendaTitles } };
    }

    const agenda = agendas[0];
    const availability = await agendaAvailability(agenda.id, agenda.max_capacity);
    const price = agenda.price == null ? "a confirmar" : Number(agenda.price).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
    const seats = availability.available == null ? "a confirmar" : String(availability.available);
    const requestedSeatCount = bareCount ?? participantCountFromText(query, request.participantCount);
    const requestedSeats = requestedSeatCount ? String(requestedSeatCount) : undefined;
    const wantsReservation = !asksPurchaseStatus && !asksCancelPurchase && (asksPurchase || asksCheckoutRetry || /\b(reservar|agendar|comprar|pagar|quero (?:duas|2) vagas?)\b/.test(query));
    let nextStep = "";
    const canOfferCheckout = availability.available != null && availability.available > 0 && (!requestedSeatCount || requestedSeatCount <= availability.available) && agenda.price != null;
    if ((asksPurchase || asksCheckoutRetry || /\b(reservar|agendar|comprar|pagar)\b/.test(query)) && !asksPurchaseStatus && !asksCancelPurchase && !canOfferCheckout) return { status: "ok", source: "agendas+reservas", text: availability.available === 0 ? "Essa trilha está esgotada no sistema. Posso verificar outra data ou aventura?" : "Não consigo confirmar valor ou vagas suficientes para esse pedido. Posso consultar outra opção?", context: { activeTrailId: agenda.id, activeTrailTitle: agenda.title, pendingAction: "trail_details", participantCount: requestedSeatCount } };
    if (request.agent === "vendas" && request.verified && !request.groupJid && wantsReservation && process.env.IVA_COMMERCIAL_AGENTS_ENABLED === "true") {
      await recordInboundInterest(request.actorJid, agenda.id, false).catch((error: unknown) => {
        console.error("[Nivi supervisor] interesse comercial não registrado; atendimento preservado", error instanceof Error ? error.message : "erro desconhecido");
        return null;
      });
    }
    if (request.agent === "vendas" && !request.groupJid && wantsReservation) {
      const site = request.siteUrl && /^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(request.siteUrl.replace(/\/$/, "")) ? request.siteUrl.replace(/\/$/, "") : "https://www.maistrilhasmenosestresse.com";
      nextStep = `\nContinue pelo link oficial: ${site}/agenda/${encodeURIComponent(agenda.id)}. O site orienta cadastro, termos/contrato, seguro e checkout. A reserva e o pagamento só são confirmados após o evento oficial do provedor.`;
    }
    const seatWarning = requestedSeats && availability.available != null && Number(requestedSeats) > availability.available ? ` No momento, o sistema mostra menos de ${requestedSeats} vagas disponíveis.` : "";
    const total = requestedSeats && agenda.price != null
      ? ` Para ${requestedSeats} pessoa${Number(requestedSeats) === 1 ? "" : "s"}, o total é ${(Number(agenda.price) * Number(requestedSeats)).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}.`
      : "";
    const selectionTemplates = [
      `Boa escolha! Você selecionou *${agenda.title}*. `,
      `Certo — Você selecionou *${agenda.title}*. `,
      `Perfeito, Você selecionou *${agenda.title}*. `,
      `Combinado: Você selecionou *${agenda.title}*. `,
    ];
    const selectedReply = selectedFromOffer ? selectionTemplates[responseVariant(request.actorJid, selectionTemplates.length)] : "";
    let officialDetails = "";
    if (asksOfficialDetails) {
      const facts: string[] = [];
      if (asksBoarding) facts.push(agenda.meeting_point ? `Pontos de embarque de *${agenda.title}*:\n${agenda.meeting_point.replace(/^[ \t]*⏰[\uFE0F \t]*$/gm,"⏰ Horário a confirmar")}` : "Os pontos de embarque ainda não estão cadastrados e precisam ser confirmados pela equipe.");
      if (/\b(onde fica|localizacao)\b/.test(query)) facts.push(agenda.meeting_point ? `Ponto/local cadastrado: ${agenda.meeting_point}.` : "A localização ainda não está cadastrada e precisa ser confirmada pela equipe.");
      if (asksIncluded) {
        const lines=(agenda.description||"").split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
        const heading=lines.findIndex(s=>/^(?:[^\p{L}]*)(?:o que (?:esta )?inclus[oa]|inclus[oa]s?|o que inclui)\s*[:* ]*$/u.test(normalized(s)));
        const section=heading>=0?lines.slice(heading+1).filter((_,i,a)=>i<(a.findIndex(s=>/^(?:[^\p{L}]*)(?:nao inclus[oa]s?|o que nao (?:esta )?inclus[oa]|exclusoes|valor|data|embarque|o que levar|observacoes)\b/u.test(normalized(s)))<0?a.length:a.findIndex(s=>/^(?:[^\p{L}]*)(?:nao inclus[oa]s?|o que nao (?:esta )?inclus[oa]|exclusoes|valor|data|embarque|o que levar|observacoes)\b/u.test(normalized(s))))):[];
        const explicit=lines.filter(s=>{const t=normalized(s);return !/\b(nao|sem|opcional|a parte|extra)\b/.test(t)&&(/\b(inclus[oa]s?|incluid[oa]s?)\b/.test(t)||/^[^\p{L}]*(transporte ida e volta|guias? credenciad[oa]s?)\b/u.test(t));});
        const items=[...new Set([...section,...explicit])].slice(0,12);
        const itineraryStart=lines.findIndex(s=>/^(?:[^\p{L}]*)(?:o roteiro da sua aventura|roteiro da aventura|roteiro)\s*[:* ]*$/u.test(normalized(s)));
        const itinerary=itineraryStart>=0?lines.slice(itineraryStart+1).slice(0,lines.slice(itineraryStart+1).findIndex(s=>/^[^\p{L}]*(?:investimento|valor|atencao|observacoes|condicoes)\b/u.test(normalized(s)))<0?12:lines.slice(itineraryStart+1).findIndex(s=>/^[^\p{L}]*(?:investimento|valor|atencao|observacoes|condicoes)\b/u.test(normalized(s)))).slice(0,12):[];
        facts.push(items.length?`Itens informados na descrição oficial:\n${items.join("\n")}`:"O cadastro não especifica os itens inclusos. A equipe precisa confirmar.");
        if(itinerary.length)facts.push(`\n\nO roteiro também descreve:\n${itinerary.join("\n")}\nConfirme com a equipe se algum desses itens tem cobrança adicional.`);
      }
      if (/\b(distancia|quantos km)\b/.test(query)) facts.push(agenda.distance_km != null && Number(agenda.distance_km) > 0 ? `Distância cadastrada: ${agenda.distance_km} km.` : "A distância ainda não está cadastrada e precisa ser confirmada.");
      if (/\bdificuldade\b/.test(query)) facts.push(agenda.difficulty ? `Dificuldade cadastrada: ${agenda.difficulty}.` : "A dificuldade ainda não está cadastrada.");
      if (/\bduracao\b/.test(query)) facts.push(agenda.duration_hours != null ? `Duração cadastrada: ${agenda.duration_hours} horas.` : "A duração ainda não está cadastrada.");
      if (/\b(alimentacao|transporte|como (?:a gente|nos) (?:vai|vamos)|informacao oficial|caracteristicas|detalhes)\b/.test(query)) {
        const excerpt = officialExcerpt(agenda.description, query);
        const transportQuestion = /\b(transporte|como (?:a gente|nos) (?:vai|vamos))\b/.test(query) && !/\b(onde fica|localizacao|distancia|quantos km|alimentacao|caracteristicas|detalhes)\b/.test(query);
        facts.push(excerpt ? `${transportQuestion ? "Informação cadastrada" : "Descrição oficial"}: ${excerpt}` : "Esse detalhe não aparece na descrição oficial e precisa ser confirmado pela equipe.");
      }
      officialDetails = facts.length ? ` ${facts.join(" ")}` : "";
    }
    const participantCount = requestedSeats ? Number(requestedSeats) : request.participantCount;
    const baseContext: IvaConversationContext = { activeTrailId: agenda.id, activeTrailTitle: agenda.title, pendingAction: wantsReservation ? "checkout" : "trail_details", participantCount, statedPreference: request.statedPreference, lastIntent: wantsReservation ? "reservation" : "trail_selection", lastQuestion: undefined, offeredAgendaIds: request.offeredAgendaIds, offeredAgendaTitles: request.offeredAgendaTitles };
    if (asksPurchaseStatus) {
      const snapshot = await ownPurchaseJourneySnapshot(request.actorJid, agenda.id);
      const status = describePurchaseJourney(snapshot);
      return { status: "ok", source: "clients+contracts+reservas+payments", text: `${status.text}${status.stage === "paid" ? " Quer que eu mostre os detalhes da reserva?" : ""}`, context: { ...baseContext, pendingAction: status.stage, lastIntent: "purchase_status" } };
    }
    if (asksCancelPurchase) {
      return { status: "ok", source: "conversation_context", text: `Tudo bem, parei por aqui. Nenhuma compra ou pagamento foi confirmado por esta conversa. Se mudar de ideia, ainda lembro que você estava vendo *${agenda.title}*.`, context: { ...baseContext, pendingAction: "trail_details", lastIntent: "purchase_cancelled" } };
    }
    if (asksPurchase || asksCheckoutRetry) {
      const lead = asksCheckoutRetry ? "Sem problema — vamos retomar de onde parou." : `Perfeito! Mantive *${agenda.title}*${participantCount ? ` para ${participantCount} pessoa${participantCount === 1 ? "" : "s"}` : ""}.`;
      return { status: "ok", source: "agendas+reservas", text: `${lead}${nextStep}`, context: { ...baseContext, pendingAction: "checkout", lastIntent: asksCheckoutRetry ? "checkout_retry" : "reservation" } };
    }
    if(asksCountPrompt) return {status:"ok",source:"agendas+reservas",text:`Claro! 🧡 Quantas pessoas vão viajar para *${agenda.title}*? O valor individual é ${price}. Envie a quantidade para eu calcular o total e conferir as vagas.`,context:{...baseContext,pendingAction:"participant_count",lastQuestion:"participant_count"}};
    if (asksPrice || parsedParticipantCount != null) {
      const answer = agenda.price == null
        ? `O valor de *${agenda.title}* ainda precisa ser confirmado no sistema.`
        : participantCount
          ? `Para ${participantCount} pessoa${participantCount === 1 ? "" : "s"} em *${agenda.title}*, fica ${total.replace(/^ Para \d+ pessoas?, o total é /, "").trim()}`
          : `O valor atual de *${agenda.title}* é ${price} por pessoa.`;
      return { status: "ok", source: "agendas+reservas", text: `${answer}${seatWarning}${officialDetails ? "\n\n"+officialDetails.trim() : ""}\n\n${canOfferCheckout?"Quer que eu te envie o link de compra?":availability.available===0?"Essa aventura está esgotada. Posso consultar outra opção?":"Preciso confirmar disponibilidade antes de oferecer a compra."}`, context: baseContext };
    }
    if (asksOfficialDetails) {
      const detailTemplates = ["Pelo cadastro, ", "Na descrição oficial, ", "O que está registrado é: ", "Conferi a agenda: "];
      const prefix = detailTemplates[responseVariant(request.actorJid, detailTemplates.length)];
      const heading = asksBoarding ? "" : `Sobre *${agenda.title}*:\n\n`;
      return { status: "ok", source: "agendas+reservas", text: `${heading}${prefix}${officialDetails.trim().replace(/^Informação cadastrada:\s*/i, "")}${/\b(transporte|como (?:a gente|nos) (?:vai|vamos))\b/.test(query) ? "" : "\n\nQuer consultar outro detalhe?"}`, context: baseContext };
    }
    if (asksSeats || (discovery?.label==="Réveillon" && !asksOfficialDetails && !asksPurchase && !asksPrice)) return {status:"ok",source:"agendas+reservas",text:availability.available===0?`*${agenda.title}* está esgotada no sistema. Posso consultar outra aventura?`:availability.available==null?`As vagas de *${agenda.title}* precisam ser confirmadas pela equipe.`:`*${agenda.title}* tem ${availability.available} vaga(s) disponíveis. Valor: ${price} por pessoa.`,context:baseContext};
    if (exactNamed) {
      const site = request.siteUrl && /^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(request.siteUrl.replace(/\/$/, "")) ? request.siteUrl.replace(/\/$/, "") : "https://www.maistrilhasmenosestresse.com";
      const status = availability.available===0?"Esgotado no sistema":availability.available==null?"Vagas a confirmar":`${availability.available} vaga(s) disponíveis`;
      return {status:"ok",source:"agendas+reservas",text:`*${agenda.title}* — ${new Date(agenda.date+"T12:00:00").toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"})}\nValor: ${price} por pessoa\n${status}\n\n${agenda.meeting_point ? "Embarque:\n"+agenda.meeting_point+"\n\n":""}Detalhes da aventura: ${site}/agenda/${encodeURIComponent(agenda.id)}\n\n${canOfferCheckout?"Quer reservar ou consultar o que está incluso?":"Posso verificar outras opções disponíveis."}`,context:baseContext};
    }
    if (selectedFromOffer && availability.available===0) return {status:"ok",source:"agendas+reservas",text:`*${agenda.title}* está esgotada no sistema. Posso consultar outra aventura?`,context:baseContext};
    if (selectedFromOffer) {
      const followUps = participantCount
        ? ["Quer que eu calcule o total?", "Posso calcular o valor para vocês.", "Quer conferir o total agora?", "Posso te passar o total e o link quando quiser."]
        : ["Quer saber o valor ou algum detalhe?", "Posso conferir preço, transporte ou compra.", "O que você quer saber sobre ela?", "Quer ver o valor ou receber o link?"];
      return { status: "ok", source: "conversation_context+agendas", text: `${selectedReply.trim()} ${followUps[responseVariant(request.actorJid, followUps.length)]}`, context: baseContext };
    }
    return { status: "ok", source: "agendas+reservas", text: `${selectedReply || `*${agenda.title}* — `}${new Date(`${agenda.date}T12:00:00`).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}. O valor atual é ${price} por pessoa e há ${seats} vagas disponíveis.${total} A compra só é confirmada pelo checkout oficial. Quer ver os detalhes ou receber o link de compra?`, context: baseContext };
  }

  if (request.agent === "memoria") {
    const memories = await listIvaMemories(request.actorJid, "preference");
    return { status: "ok", source: "iva_memories", text: memories.length ? `Estas são as preferências que você autorizou:\n${memories.map((memory) => `• ${memory.key}: ${memory.value}`).join("\n")}\n\nPara apagar tudo, diga *Nivi, apague todas as minhas memórias*.` : "Ainda não há preferências autorizadas registradas. Para ativar, diga *Nivi, quero ativar minha memória*." };
  }
  if (request.agent === "crm") {
    const leads = await listOwnInterests(request.actorJid);
    return { status: "ok", source: "iva_commercial_leads", text: leads.length ? `Você tem ${leads.length} interesse(s) registrados. Nenhuma reserva é confirmada por esta consulta.` : "Ainda não há interesse em trilhas registrado no seu cadastro." };
  }
  if (request.agent === "pos_venda") {
    const reservations = await ownPostSaleReservations(request.actorJid);
    const wantsDetails = request.pendingAction === "post_sale_details" || /\b(detalh|pode mandar|sim pode|mostre)\b/.test(normalized(request.text));
    if (reservations.length && wantsDetails) {
      const details = reservations.map((reservation: any, index: number) => {
        const agenda = Array.isArray(reservation.agendas) ? reservation.agendas[0] : reservation.agendas;
        const date = agenda?.date ? new Date(`${agenda.date}T12:00:00`).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "data não informada";
        return `${index + 1}. *${agenda?.title || "Trilha"}* — ${date} — pagamento confirmado`;
      }).join("\n");
      return { status: "ok", source: "reservas", text: `Estas são as suas reservas confirmadas:\n\n${details}\n\nSe precisar de informações de embarque de alguma delas, diga o nome da trilha.`, context: { pendingAction: "post_sale_complete", lastIntent: "post_sale_details" } };
    }
    return { status: "ok", source: "reservas", text: reservations.length ? `Encontrei ${reservations.length} reserva(s) com pagamento registrado no sistema. Quer que eu detalhe agora?` : "Não encontrei reservas pagas no seu cadastro.", context: reservations.length ? { pendingAction: "post_sale_details", lastIntent: "post_sale", lastQuestion: "send_reservation_details" } : undefined };
  }
  if (request.agent === "fidelizacao") {
    const loyalty = await ownLoyaltySnapshot(request.actorJid);
    const referral = loyalty && process.env.IVA_COMMERCIAL_AGENTS_ENABLED === "true" ? await ownReferralCode(request.actorJid) : null;
    return { status: "ok", source: "clients", text: loyalty ? `Você tem ${loyalty.points} pontos e ${loyalty.xp} XP registrados. Benefícios dependem das regras vigentes no site.${referral ? ` Seu código de indicação é ${referral}.` : ""}` : "Não encontrei o saldo de fidelidade no seu cadastro." };
  }
  if (request.agent === "resultados") {
    const snapshot = await commercialPerformanceSnapshot();
    const revenue = snapshot.confirmedRevenue.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
    const funnel = Object.entries(snapshot.leadStages).map(([stage, count]) => `${stage}: ${count}`).join(", ") || "sem interesses registrados";
    return { status: "ok", source: "reservas+iva_commercial_leads", text: `Receita confirmada: ${revenue}. Reservas pagas: ${snapshot.paidReservations}. Funil: ${funnel}. ${snapshot.caveat}` };
  }
  return { status: "not_available", text: "Este agente ainda não possui ferramenta operacional autorizada." };
}
