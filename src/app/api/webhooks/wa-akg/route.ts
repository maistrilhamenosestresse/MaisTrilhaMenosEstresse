import { NextResponse } from "next/server";
import { confirmCorridaGroupJoin } from "@/lib/server/corrida";
import { corridaScoreInput } from "@/lib/server/corrida-group-event";
import { claimWaDelivery, verifyWaWebhookSignature, waDeliveryKey } from "@/lib/server/iva/webhook-guard";
import { enqueueIvaJob, enqueueIvaOutbox } from "@/lib/server/iva/queue";
import { handleAdminEmailCommand, parseAdminEmailCommand } from "@/lib/server/iva/admin-email-auth";
import { sendIvaEventText } from "@/lib/server/iva/outbound";
import { matchMentionedAgendaTitle, matchShortAgendaTitle, shouldUsePrivateTrailSupervisor } from "@/lib/server/iva/private-supervisor";
import { customerMenuText, isCustomerGreeting, resolveCustomerAction, customerActionText, isSensitiveCustomerInput } from "@/lib/server/iva/customer-entry";
import { inferPublicCustomerIntent } from "@/lib/server/iva/customer-intent-ai";
import { adventureAction, sendAdventureCard } from "@/lib/server/iva/adventure-card";
import { findAgendaById } from "@/lib/server/iva/tools/agendas";
import { listUpcomingAgendas } from "@/lib/server/iva/tools/agendas";
import { runPrivateIvaJourney } from "@/lib/server/iva/private-journey";
import { isIvaQueueEnabled, isTrustedQueueWorker } from "@/lib/server/iva/queue-routing";
import { handleConversationMemoryFallback, handleIvaMemoryDialogue } from "@/lib/server/iva/memory-dialogue";
import { buildOperationsReport, getAssistantSettings, recordOperationalEvent } from "@/lib/server/ai-operations";
import { answerBot, isIvaAdminAuthenticated } from "@/lib/server/whatsapp-bot";
import { campaignAuthorizationFailure, controlPrivateCampaign, parseCampaignControl, parsePrivateCampaignCommand, preparePrivateCampaign, resolvePrivateCampaignTurn, revokePrivateCampaignConsent, type CampaignDraftContext } from "@/lib/server/iva/private-campaigns";
import { awardDailyWhatsAppEngagement } from "@/lib/server/loyalty";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
import { closeWhatsAppConversation, conversationEvaluationUrl, openWhatsAppConversation, recordWhatsAppConversationMessage, updateWhatsAppConversationContext } from "@/lib/server/whatsapp-conversations";
import { transcribeWhatsAppAudio } from "@/lib/server/voice";
import { synthesizeIvaSpeech } from "@/lib/server/iva/chatterbox-voice";
import { findWhatsAppGroupsByName, getWhatsAppGroupAnnouncement, getWhatsAppGroupInfo, sendWhatsAppAudio, sendWhatsAppCustomerQuickReplies, sendWhatsAppMenu, sendWhatsAppPresence, sendWhatsAppText, setWhatsAppGroupAnnouncement } from "@/lib/whatsapp";
import { moderateVisionResult, moderateWhatsAppText } from "@/lib/server/whatsapp-moderation";
import { analyzeWhatsAppMedia } from "@/lib/server/whatsapp-vision";
import { isAdminMentionOrOperationalQuestion, isDirectIvaCall, shouldQueueAdminQuestion } from "@/lib/server/whatsapp-group-routing";
import { enqueueAdminQuestion, resolvePendingQuestionsFromHumanMessage } from "@/lib/server/whatsapp-pending-questions";
import { maybeSendIvaSticker } from "@/lib/server/whatsapp-stickers";
import { IVA_OWNER_JID, canIvaAdmin, matchesConfiguredAdminPhone, resolveIvaAdminIdentity } from "@/lib/server/iva/admin-identity";
import { handleIncomingGroupSticker } from "@/lib/server/iva/group-stickers";
import { redactIvaSecret } from "@/lib/server/iva/redaction";
import { mentionsIvaAdmin } from "@/lib/server/iva/library";
import { ivaCorrelationId, traceIvaRuntime } from "@/lib/server/iva/runtime-trace";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const manualGroupOpenUntil = new Map<string, number>();

function textOf(data: Record<string, any>) { return String(data.content || data.text || data.message?.conversation || data.message?.extendedTextMessage?.text || "").trim(); }
function digits(value: string) { return value.replace(/\D/g, ""); }
function moderationSeverityLabel(severity: number) {
  return severity >= 4 ? "crítica" : severity === 3 ? "alta" : severity === 2 ? "moderada" : "leve";
}
function moderationMatchLabel(matches: string[]) {
  const mediaLabels: Record<string, string> = {
    adult_nudity: "nudez ou conteudo sexual", sexual_content: "conteudo sexual",
    graphic_violence: "violencia grafica", weapons: "arma ou ameaca visual",
    drugs: "conteudo relacionado a drogas", hate_symbols: "simbolo de odio",
    self_harm: "possivel autoagressao", harassment: "possivel assedio visual",
  };
  const visible = [...new Set(matches)]
    .filter((match) => !/^L\d{6}$/i.test(match))
    .map((match) => mediaLabels[match] || match.trim())
    .filter(Boolean)
    .slice(0, 5);
  if (!visible.length) return "comportamento sinalizado para revisão";
  const joined = visible.map((match) => `“${match}”`).join(", ");
  return visible.some((match) => /matar|morrer|kill|murder/i.test(match)) ? `ameaça de morte — ${joined}` : joined;
}
function moderationPublicNotice(matches: string[], locked: boolean, critical: boolean, escalated: boolean, manualOpen: boolean) {
  const categories = new Set(matches);
  const normalizedMatches = matches.join(" ").toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{Diacritic}/gu, "");
  if (categories.has("adult_nudity") || categories.has("sexual_content")) {
    return locked
      ? "⚠️ Uma mídia com possível conteúdo sexual foi sinalizada. O grupo foi temporariamente restrito para revisão da administração. Não compartilhe conteúdo íntimo ou sexual aqui."
      : "⚠️ Uma mídia com possível conteúdo sexual foi sinalizada para revisão da administração. Não compartilhe conteúdo íntimo ou sexual no grupo.";
  }
  if (categories.has("graphic_violence") || categories.has("weapons")) {
    return locked
      ? "🚨 Uma mídia com possível violência grave foi identificada. O grupo foi temporariamente restrito enquanto a administração analisa o caso."
      : "🚨 Uma mídia com possível violência grave foi sinalizada. A administração foi acionada com urgência.";
  }
  if (categories.has("hate_symbols")) return "⚠️ Foi identificado possível conteúdo de ódio ou discriminação. A administração foi avisada para revisar a ocorrência.";
  if (/racis|discrimin|xenofob|homofob|nazis/.test(normalizedMatches)) return locked
    ? "⚠️ Uma possível manifestação discriminatória foi sinalizada. O grupo foi temporariamente restrito para revisão da administração."
    : "⚠️ Uma possível manifestação discriminatória foi sinalizada. A administração foi avisada para revisar o contexto.";
  if (/assedi|persegu|importuna/.test(normalizedMatches)) return locked
    ? "⚠️ Um possível assédio foi sinalizado. O grupo foi temporariamente restrito para revisão da administração."
    : "⚠️ Um possível assédio foi sinalizado. A administração foi avisada para revisar o contexto.";
  if (categories.has("drugs")) return "⚠️ Uma mídia incompatível com as regras do grupo foi sinalizada para revisão da administração.";
  if (critical) return locked ? "🚨 Foi identificada uma possível ameaça grave. O grupo foi temporariamente restrito aos administradores enquanto a situação é analisada." : "🚨 Foi identificada uma possível ameaça ou intimidação. A administração foi acionada com urgência.";
  if (escalated && !manualOpen) return locked ? "⚠️ O comportamento inadequado foi repetido. O grupo foi temporariamente restrito aos administradores para análise." : "⚠️ As ofensas foram repetidas. A administração foi acionada e essa discussão deve ser encerrada.";
  return "⚠️ Pessoal, vamos manter o respeito por aqui. A administração foi avisada para acompanhar a situação.";
}
function phoneVariants(value: string) {
  const normalized = digits(value);
  if (!normalized) return [];
  const variants = [normalized];
  if (normalized.startsWith("55") && normalized.length === 12) variants.push(`${normalized.slice(0, 4)}9${normalized.slice(4)}`);
  if (normalized.startsWith("55") && normalized.length === 13 && normalized[4] === "9") variants.push(`${normalized.slice(0, 4)}${normalized.slice(5)}`);
  return [...new Set(variants)];
}
function jidOf(value: unknown) {
  if (typeof value === "string") return value;
  if (value && typeof value === "object") {
    const source = value as { id?: unknown; jid?: unknown; phoneNumber?: unknown };
    if (typeof source.phoneNumber === "string") return source.phoneNumber;
    if (typeof source.id === "string") return source.id;
    if (typeof source.jid === "string") return source.jid;
  }
  return "";
}
function mentionedJidsOf(data: Record<string, any>) {
  const candidates = [
    data.mentionedJid,
    data.mentions,
    data.message?.extendedTextMessage?.contextInfo?.mentionedJid,
    data.message?.imageMessage?.contextInfo?.mentionedJid,
    data.message?.videoMessage?.contextInfo?.mentionedJid,
  ];
  return candidates.flatMap((value) => Array.isArray(value) ? value : []).map(jidOf).filter(Boolean);
}
function quotedMessageIdOf(data: Record<string, any>) {
  return String(
    data.quotedMessageId || data.contextInfo?.stanzaId ||
    data.message?.extendedTextMessage?.contextInfo?.stanzaId ||
    data.message?.imageMessage?.contextInfo?.stanzaId || "",
  );
}
async function recentModerationCount(groupJid: string, actorId: string) {
  try {
    const { count } = await createSupabaseAdmin()
      .from("ai_operational_events")
      .select("id", { count: "exact", head: true })
      .eq("source", "whatsapp")
      .eq("event_type", "moderation.flagged")
      .eq("group_jid", groupJid)
      .eq("actor_id", actorId)
      .gte("occurred_at", new Date(Date.now() - 24 * 60 * 60_000).toISOString());
    return Number(count || 0);
  } catch { return 1; }
}

export async function POST(request: Request) {
  const requestStartedAt = performance.now();
  const raw = await request.text();
  if (!verifyWaWebhookSignature(raw, request.headers.get("x-webhook-signature"), process.env.WA_AKG_WEBHOOK_SECRET)) return NextResponse.json({ error: "Assinatura inválida" }, { status: 401 });
  let payload: Record<string, any>; try { payload = JSON.parse(raw); } catch { return NextResponse.json({ error: "JSON inválido" }, { status: 400 }); }
  const event = String(payload.event || "unknown"); const data = (payload.data || {}) as Record<string, any>;
  const monitorOnly = process.env.CORRIDA_MONITOR_ONLY === "true";
  // Corrida scoring is independent of Nivi reply mode and uses an idempotent RPC.
  // Execute before delivery claim so a temporary DB failure can be retried.
  if (event === "message.received") {
    const allowed = (process.env.CORRIDA_GROUP_JIDS || "").split(",").map(x => x.trim()).filter(Boolean);
    const score = corridaScoreInput(payload,allowed,process.env.WA_AKG_SESSION_ID);
    if(score){
      const {group,actor,phone,messageId}=score;
      try {
        const {error} = await createSupabaseAdmin().rpc("corrida_award_message",{p_phone_e164:phone,p_group_jid:group,p_message_id:messageId});
        if (error) throw error;
        if (monitorOnly) await recordOperationalEvent({source:"whatsapp",event_type:"message.received",external_id:messageId,actor_id:actor,actor_name:String(data.pushName||data.senderName||""),group_jid:group,metadata:{monitoringOnly:true}});
      } catch { return NextResponse.json({error:"Monitoramento indisponível"},{status:503}); }
    }
    if (monitorOnly) return NextResponse.json({ok:true,mode:"silent_monitor"});
    // Authentication is handled before the queue, memory, AI and operational logs.
    const authChat=String(data.from || data.key?.remoteJid || "").replace(/:\d+(?=@)/,"");
    const authCommand = parseAdminEmailCommand(textOf(data),authChat===IVA_OWNER_JID);
    if (authCommand) {
      if (data.key?.fromMe !== false || data.fromMe === true || payload.sessionId !== process.env.WA_AKG_SESSION_ID) return NextResponse.json({ok:true,ignored:"auth_source"});
      const chat = String(data.from || data.key?.remoteJid || "").replace(/:\d+(?=@)/,"");
      if (chat.endsWith("@g.us") || !chat.endsWith("@s.whatsapp.net")) return NextResponse.json({ok:true,ignored:"auth_channel"});
      const key = waDeliveryKey(event,data);
      if (!key) return NextResponse.json({ok:false},{status:400});
      try { if (await claimWaDelivery(key) === "replay") return NextResponse.json({ok:true,ignored:"replay"}); }
      catch { return NextResponse.json({ok:false},{status:503}); }
      const authReply = await handleAdminEmailCommand(chat,textOf(data),false);
      if (authReply && !await sendWhatsAppText(chat,authReply)) return NextResponse.json({ok:false},{status:503});
      return NextResponse.json({ok:true,mode:"admin_email_auth"});
    }
  }
  if (event === "group.participant") {
    if(!process.env.WA_AKG_SESSION_ID||payload.sessionId!==process.env.WA_AKG_SESSION_ID)return NextResponse.json({ok:true,ignored:"group_session"});
    try {
      const result = await confirmCorridaGroupJoin(event, data);
      return NextResponse.json({ ok: true, ...result });
    } catch {
      return NextResponse.json({ error: "Falha ao registrar entrada no grupo" }, { status: 503 });
    }
  }
  if (event === "message.status" && isIvaQueueEnabled()) {
    const messageId = typeof data.keyId === "string" ? data.keyId : "";
    const status = String(data.status || "").toUpperCase();
    const mapped = status === "DELIVERED" ? "delivered" : status === "READ" ? "read" : null;
    if (messageId && mapped) {
      try {
        await createSupabaseAdmin().rpc("iva_reconcile_outbox_receipt", { p_provider_message_id: messageId, p_status: mapped });
      } catch { return NextResponse.json({ error: "Reconciliação indisponível" }, { status: 503 }); }
    }
    return NextResponse.json({ ok: true });
  }
  if (event === "message.received") {
    const deliveryKey = waDeliveryKey(event, data);
    if (!deliveryKey) return NextResponse.json({ error: "Identificador de entrega ausente" }, { status: 400 });
    const worker = isTrustedQueueWorker(request.headers.get("x-iva-queue-worker"));
    if (isIvaQueueEnabled() && !worker) {
      try {
        const result = await enqueueIvaJob({ key: `wa:${deliveryKey}`, kind: "inbound_message", payload: { event: payload.event, data: payload.data, sessionId: payload.sessionId } });
        return NextResponse.json({ ok: true, queued: result.inserted }, { status: 202 });
      } catch {
        return NextResponse.json({ error: "Fila indisponível" }, { status: 503 });
      }
    }
    if (!worker) {
      try {
        if (await claimWaDelivery(deliveryKey) === "replay") return NextResponse.json({ ok: true, ignored: "replay" });
      } catch {
        return NextResponse.json({ error: "Registro de entrega indisponível" }, { status: 503 });
      }
    }
  }
  const externalId = String(data.key?.id || data.id || `${payload.timestamp || Date.now()}:${event}`);
  const correlationId = ivaCorrelationId(waDeliveryKey(event, data) || externalId);
  const trace = (handler: string, result: "started" | "handled" | "ignored" | "blocked" | "failed", errorCode?: string) =>
    traceIvaRuntime({ correlationId, handler, result, startedAt: requestStartedAt, errorCode });
  trace("ingress", "started");
  const queueText = (target: string, text: string, effect: string, conversationId?: string | null) => sendIvaEventText({
    key: `wa:${waDeliveryKey(event, data)}:${effect}`, target, text, conversationId,
    queued: isTrustedQueueWorker(request.headers.get("x-iva-queue-worker")),
  });
  const groupJid = String(data.from || data.key?.remoteJid || "");
  const isGroup = groupJid.endsWith("@g.us");
  // In private conversations WA-AKG exposes the phone-normalized sender in
  // `from`, while `sender` may be a WhatsApp LID that cannot match a client.
  const privateSender = String(data.key?.remoteJidAlt || data.remoteJidAlt || groupJid);
  // WA-AKG supplies senderPhoneJid for groups. Prefer it over a participant
  // object/LID so configured administrators keep their authorization.
  const actorId = (isGroup
    ? (String(data.senderPhoneJid || data.participantPhoneJid || "") || jidOf(data.sender) || jidOf(data.key?.participant))
    : privateSender).replace(/:\d+(?=@)/, "");
  const actorName = String(data.pushName || data.senderName || ""); let content = textOf(data);
  const settings = await getAssistantSettings();
  if (!settings.enabled) return NextResponse.json({ ok: true, ignored: "disabled" });
  // Development-only monitor mode: never reply, moderate, award loyalty or send stickers.
  if (monitorOnly) {
    if (event === "message.received" && isGroup && settings.monitoring_enabled && actorId && data.key?.fromMe !== true) {
      await recordOperationalEvent({ source: "whatsapp", event_type: "message.received", external_id: externalId, actor_id: actorId, actor_name: actorName, group_jid: groupJid, metadata: { monitoringOnly: true } });
      return NextResponse.json({ ok: true, mode: "monitor_only" });
    }
    return NextResponse.json({ ok: true, mode: "monitor_only", ignored: true });
  }
  if (event === "message.received") {
    const isAudioInput = String(data.type || data.messageType || "").toUpperCase() === "AUDIO" || Boolean(data.message?.audioMessage || data.audioMessage);
    if (isAudioInput) {
      const transcript = typeof data.fileUrl === "string" ? await transcribeWhatsAppAudio(data.fileUrl) : null;
      if (transcript) content = [content, transcript].filter(Boolean).join(". ");
      else {
        await recordOperationalEvent({ source: "whatsapp", event_type: "audio.transcription_failed", external_id: externalId, actor_id: actorId, actor_name: actorName, group_jid: isGroup ? groupJid : undefined, metadata: { hasMediaUrl: Boolean(data.fileUrl) } });
        if (!isGroup) await queueText(actorId, "Recebi seu áudio, mas não consegui ouvi-lo agora. Pode reenviar ou escrever a mensagem?", "audio-failed");
      }
    }
    // O grupo configurado continua sendo o grupo principal dos relatórios,
    // mas a Nivi monitora todos os grupos dos quais a sessão recebe eventos.
    if (settings.monitoring_enabled && isGroup) {
      await recordOperationalEvent({ source: "whatsapp", event_type: event, external_id: externalId, actor_id: actorId, actor_name: actorName, group_jid: groupJid, content: redactIvaSecret(content).slice(0, 4000), metadata: { messageType: data.type || null } });
      const supabase = createSupabaseAdmin(); const { data: current } = await supabase.from("ai_group_participants").select("message_count,reaction_count").eq("group_jid", groupJid).eq("participant_jid", actorId).maybeSingle();
      await supabase.from("ai_group_participants").upsert({ group_jid: groupJid, participant_jid: actorId, display_name: actorName || null, last_seen_at: new Date().toISOString(), message_count: Number(current?.message_count || 0) + 1, reaction_count: Number(current?.reaction_count || 0), last_message_excerpt: null });
      if (content) await awardDailyWhatsAppEngagement(actorId);
    }
    const prefix = settings.command_prefix || "IA"; const isCommand = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[,,:\\s]`, "i").test(content);
    const isPrivateChat = !groupJid.endsWith("@g.us");
    let shouldReply = Boolean(content) && (isCommand || isPrivateChat);
    const shouldTrackConversation = shouldReply || (isGroup && settings.monitoring_enabled);
    const conversation = shouldTrackConversation ? await openWhatsAppConversation({ channel: groupJid, participantJid: actorId, participantName: actorName, groupJid: isGroup ? groupJid : undefined }) : null;
    if (conversation?.id && content) await recordWhatsAppConversationMessage(conversation.id, "inbound", redactIvaSecret(content), String(data.type || "text"));
    const configuredAdmins = [settings.admin_phone || "", process.env.WHATSAPP_ADMIN_NUMBER || "", process.env.WHATSAPP_ADMIN_NUMBERS || ""]
      .flatMap((value) => value.split(/[,;\s]+/))
      .flatMap(phoneVariants);
    const adminIdentity = await resolveIvaAdminIdentity(actorId, configuredAdmins);
    // Configuration is the emergency/local fallback when Supabase is slow or
    // a provider gives a LID-only participant. It uses normalized variants and
    // never trusts a display name.
    const configuredAdminMatch = matchesConfiguredAdminPhone(actorId, configuredAdmins);
    const authorized = Boolean(adminIdentity);
    const roleIdentity = adminIdentity;
    void configuredAdminMatch;
    if (isGroup && String(data.type || data.messageType || "").toUpperCase() === "STICKER") {
      const stickerPolicy = await handleIncomingGroupSticker({
        groupJid, senderJid: actorId, externalMessageId: externalId,
        isVerifiedAdmin: authorized, fromMe: data.key?.fromMe === true || data.fromMe === true,
      });
      return NextResponse.json({ ok: true, mode: "group_sticker", stickerPolicy });
    }
    const adminOnlyGroupRequest = authorized && isGroup && /\b(senha|relat[oó]rio|report|lista|passageiros|seguro|financeir[oa]|lucro|preju[ií]zo|abrir|abra|abre|desbloquear|liberar|libere|libera|reabrir|reabra|fechar|feche|fecha|bloquear|bloqueie|restringir|restrinja)\b/i.test(content);
    if (adminOnlyGroupRequest) {
      await queueText(actorId, "Para proteger os dados e comandos administrativos, me envie esse pedido no privado. Depois de confirmar o código enviado ao seu e-mail, continuo por lá.", "admin-private");
      return NextResponse.json({ ok: true, mode: "admin_private_only" });
    }
    if (!isGroup && /^(parar|cancelar ofertas|nao quero ofertas|não quero ofertas)$/i.test(content.trim())) {
      try { await revokePrivateCampaignConsent(actorId); await queueText(actorId, "Pronto. Cancelei as ofertas comerciais individuais neste WhatsApp. Mensagens necessárias sobre reservas existentes continuam separadas.", "campaign-opt-out"); }
      catch { await queueText(actorId, "Não consegui localizar um consentimento vinculado a este WhatsApp. Nenhuma nova campanha será iniciada por esta conversa.", "campaign-opt-out-missing"); }
      return NextResponse.json({ ok: true, mode: "campaign_opt_out" });
    }
    // Public reception is separate from administrative and identity commands.
    if (!isGroup && shouldReply && !isSensitiveCustomerInput(content) && !/^(IMAGE|VIDEO|STICKER)$/.test(String(data.type||data.messageType||"").toUpperCase()) && !data.message?.imageMessage) {
      const entryContext=(conversation?.context as Record<string,unknown>|null)||{};
      const menuActive=typeof entryContext.customerMenuUntil==="number"&&entryContext.customerMenuUntil>Date.now()&&!entryContext.activeMenu;
      const tripAction=adventureAction(content);
      if(tripAction){
        const agenda=await findAgendaById(tripAction.id);
        if(!agenda){await queueText(actorId,"Essa aventura não está mais disponível. Digite menu para consultar outras opções.","trip-unavailable");return NextResponse.json({ok:true});}
        content=tripAction.text+" "+agenda.title;
      }
      const greeting=isCustomerGreeting(content);
      const action=resolveCustomerAction(content,menuActive);
      const directAdventure=!greeting&&!action&&!tripAction?matchShortAgendaTitle(content,await listUpcomingAgendas(20).catch(()=>[])):undefined;
      const exactAdventure=Boolean(directAdventure);
      if(exactAdventure&&directAdventure){
        const sent=await sendAdventureCard(actorId,directAdventure.id).catch(()=>false);
        if(!sent){
          const fallback=await sendAdventureCard(actorId,directAdventure.id,true).catch(()=>false);
          if(!fallback)return NextResponse.json({ok:false,error:"adventure_delivery_failed"},{status:503});
        }
        {
          await updateWhatsAppConversationContext(conversation?.id,{...entryContext,customerGreeted:true,customerMenuUntil:0,activeTrailId:directAdventure.id,activeTrailTitle:directAdventure.title,pendingAction:"trail_details"});
          await recordWhatsAppConversationMessage(conversation?.id,"outbound","Cartão da aventura: "+directAdventure.title);
          return NextResponse.json({ok:true,mode:"adventure_card"});
        }
      }
      if(greeting||(!entryContext.customerGreeted&&!action&&!directAdventure&&!tripAction&&!/^iva_menu_/.test(content.trim()))){
        const welcome=customerMenuText(actorName);
        if(!await sendWhatsAppMenu(actorId,welcome,true))return NextResponse.json({ok:false,error:"menu_delivery_failed"},{status:503});
        await recordWhatsAppConversationMessage(conversation?.id,"outbound",welcome);
        await updateWhatsAppConversationContext(conversation?.id,{customerGreeted:true,customerMenuUntil:Date.now()+300000,activeMenu:null});
        if(greeting)return NextResponse.json({ok:true,mode:"customer_menu"});
      }
      if(action==="guide"){
        const reply="Claro! 🧡 Com qual dos nossos guias você prefere conversar?";
        const buttons=[{type:"cta_url" as const,displayText:"🌿 Guia Nívea",url:"https://wa.me/5531998793939"},{type:"cta_url" as const,displayText:"🥾 Guia Wellington",url:"https://wa.me/5531972479895"}];
        const sent=await sendWhatsAppCustomerQuickReplies(actorId,reply,{title:"Equipe Mais Trilha",buttons});
        if(!sent&&!await queueText(actorId,reply+"\n\nNívea: "+buttons[0].url+"\nWellington: "+buttons[1].url,"guide-reply",conversation?.id))return NextResponse.json({ok:false,error:"delivery_failed"},{status:503});
        await updateWhatsAppConversationContext(conversation?.id,{...entryContext,customerGreeted:true,customerMenuUntil:0,pendingHumanSupport:true});
        return NextResponse.json({ok:true,mode:"customer_guide"});
      }
      if(action){
        content=customerActionText(action);
        await updateWhatsAppConversationContext(conversation?.id,{customerGreeted:true,customerMenuUntil:0});
      } else if(!greeting) {
        if(menuActive)await updateWhatsAppConversationContext(conversation?.id,{customerMenuUntil:0});
      }
    }
    const campaignControl = !isGroup ? parseCampaignControl(content) : null;
    if (campaignControl) {
      if (roleIdentity?.role !== "owner" || !adminIdentity?.id || !(await isIvaAdminAuthenticated(actorId, "campaigns"))) { await queueText(actorId, "Este comando exige autorização temporária. Envie Nivi acesso admin campanhas no privado.", "campaign-control-auth"); return NextResponse.json({ ok: true, mode: "campaign_auth_required" }); }
      try { const result = await controlPrivateCampaign(campaignControl); await queueText(actorId, `Campanha ${result.id}\nGrupo: ${result.source_group_name}\nStatus: ${result.status}\nNenhuma mensagem foi enviada por este comando.`, "campaign-control"); return NextResponse.json({ ok: true, mode: "campaign_control" }); } catch { await queueText(actorId, "Não encontrei a campanha ou essa alteração não é permitida.", "campaign-control-error"); return NextResponse.json({ ok: false }, { status: 422 }); }
    }
    let campaignContent = content;
    if (!isGroup) {
      const previousCampaign = ((conversation?.context as Record<string, unknown> | null) || {}) as CampaignDraftContext;
      const draft = await resolvePrivateCampaignTurn(content, previousCampaign);
      if (draft.handled) {
        trace("campaign_intent", draft.errorCode ? "failed" : "handled", draft.errorCode);
        if (roleIdentity?.role !== "owner" || !adminIdentity?.id || !(await isIvaAdminAuthenticated(actorId, "campaigns"))) {
          await queueText(actorId, "Reconheci o pedido de campanha, mas esta identidade precisa de uma sessão válida com permissão de campanhas.", "campaign-draft-auth");
          return NextResponse.json({ ok: true, mode: "campaign_auth_required" });
        }
        if (draft.context) await updateWhatsAppConversationContext(conversation?.id, { ...draft.context, updatedAt: new Date().toISOString() });
        if (!draft.ready) {
          await queueText(actorId, draft.response || "Preciso de mais uma informação para preparar a campanha.", "campaign-draft");
          return NextResponse.json({ ok: true, mode: draft.errorCode || "campaign_draft" });
        }
        campaignContent = draft.canonicalCommand || content;
      }
    }
    const campaignCommand = !isGroup ? parsePrivateCampaignCommand(campaignContent) : null;
    const campaignRequest = Boolean(campaignCommand);
    if (campaignRequest) {
      const campaignAuthorized = await isIvaAdminAuthenticated(actorId, "campaigns");
      const discountAuthorized = !campaignCommand?.discountPercent || await isIvaAdminAuthenticated(actorId, "discounts");
      const authorizationFailure = campaignAuthorizationFailure(campaignCommand!, {
        owner: roleIdentity?.role === "owner",
        verifiedAdminIdentity: Boolean(adminIdentity?.id),
        campaigns: campaignAuthorized,
        discounts: discountAuthorized,
      });
      if (authorizationFailure === "campaigns") {
        trace("campaign_authorization", "blocked", "authorization_required");
        await queueText(actorId, "Esta campanha exige identidade administrativa cadastrada. Envie Nivi acesso admin campanhas no privado.", "campaign-auth");
        return NextResponse.json({ ok: true, mode: "campaign_auth_required" });
      }
      if (authorizationFailure === "discounts") {
        trace("campaign_discount", "blocked", "discount_permission_required");
        await queueText(actorId, "A prévia foi bloqueada porque o desconto exige autorização específica. Envie Nivi acesso admin descontos no privado. Nenhuma mensagem foi enviada.", "campaign-discount-auth");
        return NextResponse.json({ ok: true, mode: "campaign_discount_auth_required" });
      }
      try {
        const preview = await preparePrivateCampaign(campaignContent, actorId);
        await queueText(actorId, `Prévia criada, sem disparos.\n\nGrupo: *${preview.groupName}*\nParticipantes encontrados: ${preview.participants}\nElegíveis com consentimento comercial: ${preview.eligible}\nNão elegíveis ou não resolvidos: ${preview.unresolved}\nStatus: ${preview.status}${preview.limitations.length ? `\n\nPendências:\n• ${preview.limitations.join("\n• ")}` : ""}\n\nA campanha continuará desativada até homologação e autorização explícita.`, "campaign-preview");
        await updateWhatsAppConversationContext(conversation?.id, { pendingCampaignIntent: false, campaignId: preview.campaignId, updatedAt: new Date().toISOString() });
        trace("campaign_preview", "handled");
        return NextResponse.json({ ok: true, mode: "campaign_preview", campaignId: preview.campaignId });
      } catch (error) {
        trace("campaign_preview", "failed", "preview_failed");
        const message = error instanceof Error ? error.message : "Falha ao preparar campanha";
        await queueText(actorId, `Não ativei a campanha: ${message}. Nenhuma mensagem foi enviada.`, "campaign-preview-error");
        return NextResponse.json({ ok: false, mode: "campaign_preview_failed" }, { status: 422 });
      }
    }
    const stopDuty=canIvaAdmin(roleIdentity,"operations")&&!isGroup&&/^(?:nivi|iva|assistente)?[ ,.:]*(?:encerrar plant[aã]o|finalizar plant[aã]o|voltei|iva_duty_stop)[.! ]*$/i.test(content.trim());
    if(stopDuty){
      if(!await isIvaAdminAuthenticated(actorId,"operations")){await sendWhatsAppText(actorId,"Autentique-se com Nivi acesso admin e repita o comando.");return NextResponse.json({ok:true});}
      const {error}=await createSupabaseAdmin().from("ai_assistant_settings").update({admin_offline:false,admin_offline_until:null}).eq("id",true);
      await sendWhatsAppText(actorId,error?"Não consegui encerrar o plantão.":"Plantão encerrado. Você voltou a receber os alertas operacionais.");
      return NextResponse.json({ok:!error},{status:error?503:200});
    }
    const offlineRequest = canIvaAdmin(roleIdentity, "operations") && !isGroup && /\b(assistente|assistant)\b/i.test(content) && /\b(off|offline|ausente|sair|descansar)\b/i.test(content);
    if (offlineRequest) {
      if (!(await isIvaAdminAuthenticated(actorId, "operations"))) {
        await queueText(actorId, await handleAdminEmailCommand(actorId,"Nivi acesso admin",false) || "Solicite Nivi acesso admin no privado.", "offline-auth");
        return NextResponse.json({ ok: true, mode: "admin_auth_required" });
      }
      const {error}=await createSupabaseAdmin().from("ai_assistant_settings").update({ admin_offline: true, admin_offline_until: new Date(Date.now() + 12 * 60 * 60_000).toISOString() }).eq("id", true);
      if(error){await sendWhatsAppText(actorId,"Não consegui ativar o plantão.");return NextResponse.json({ok:false},{status:503});}
      const dutyMessage="Plantão de monitoramento ativado por 12 horas. Os alertas operacionais serão encaminhados à Nívea quando o contato de plantão estiver validado.";
      if(!await sendWhatsAppCustomerQuickReplies(actorId,dutyMessage,{title:"Nivi • Plantão",buttons:[{type:"quick_reply",displayText:"Encerrar plantão",id:"iva_duty_stop"}]}))await sendWhatsAppText(actorId,dutyMessage+"\nPara encerrar, envie Nivi, encerrar plantão.");
      return NextResponse.json({ ok: true, mode: "admin_offline" });
    }
    const pendingAdminAction = canIvaAdmin(roleIdentity, "operations") && !isGroup ? String((conversation?.context as Record<string, unknown> | null)?.pendingAdminGroupAction || "") : "";
    const openGroupVerb = /\b(abrir|abra|abre|desbloquear|desbloqueia|liberar|libere|libera|reabrir|reabra|reabre)\b/i;
    const closeGroupVerb = /\b(fechar|feche|fecha|bloquear|bloqueie|bloqueia|restringir|restrinja|restringe)\b/i;
    // In a group, an authenticated admin may simply say “Nivi, libera”. In a
    // private chat, the group name is enough; the word “grupo” is optional.
    const wantsOpenGroup = (openGroupVerb.test(content) && (isGroup || /\bgrupo\b/i.test(content) || authorized)) || pendingAdminAction === "open";
    const wantsCloseGroup = (closeGroupVerb.test(content) && (isGroup || /\bgrupo\b/i.test(content) || authorized)) || pendingAdminAction === "close";
    if (canIvaAdmin(roleIdentity, "operations") && !isGroup && (wantsOpenGroup || wantsCloseGroup)) {
      if (!(await isIvaAdminAuthenticated(actorId, "operations"))) {
        await sendWhatsAppText(actorId, await handleAdminEmailCommand(actorId,"Nivi acesso admin",false) || "Solicite Nivi acesso admin no privado.");
        return NextResponse.json({ ok: true, mode: "admin_auth_required" });
      }
      let targetGroupJid = isGroup ? groupJid : "";
      let targetGroupName = "este grupo";
      if (!isGroup) {
        const requestedName = content
          .replace(/\b(nivi|iva|assistente|grupo|abrir|abra|abre|desbloquear|desbloqueia|liberar|libere|libera|reabrir|reabra|reabre|fechar|feche|fecha|bloquear|bloqueie|bloqueia|restringir|restrinja|restringe)\b/gi, " ")
          .replace(/\b(o|a|os|as|do|da|de|para|por|favor|pfv|agora)\b/gi, " ")
          .replace(/\b(j[aá]|agora|por favor|pfv|por gentileza)\b/gi, " ")
          .replace(/\s+/g, " ").trim();
        if (!requestedName) {
          await updateWhatsAppConversationContext(conversation?.id, {
            ...((conversation?.context as Record<string, unknown> | null) || {}),
            pendingAdminGroupAction: wantsOpenGroup ? "open" : "close",
            pendingAdminGroupActionAt: new Date().toISOString(),
          });
          await sendWhatsAppText(actorId, wantsOpenGroup
            ? "Qual grupo devo liberar? Envie apenas o nome como aparece no WhatsApp."
            : "Qual grupo devo restringir? Envie apenas o nome como aparece no WhatsApp.");
          return NextResponse.json({ ok: true, mode: "awaiting_group_name" });
        }
        const matches = await findWhatsAppGroupsByName(requestedName);
        if (!matches.length) {
          await sendWhatsAppText(actorId, "Não encontrei esse grupo na sessão do WhatsApp. Me envie o nome como ele aparece no WhatsApp.");
          return NextResponse.json({ ok: true, mode: "group_not_found" });
        }
        if (matches.length > 1) {
          await sendWhatsAppText(actorId, `Encontrei mais de um grupo parecido:\n\n${matches.map((group, index) => `${index + 1}. ${group.subject}`).join("\n")}\n\nEnvie o nome completo do grupo.`);
          return NextResponse.json({ ok: true, mode: "group_ambiguous" });
        }
        targetGroupJid = matches[0].jid;
        targetGroupName = matches[0].subject;
        if (pendingAdminAction) await updateWhatsAppConversationContext(conversation?.id, {
          ...((conversation?.context as Record<string, unknown> | null) || {}),
          pendingAdminGroupAction: null,
          pendingAdminGroupActionAt: null,
        });
      } else {
        targetGroupName = (await getWhatsAppGroupInfo(groupJid))?.subject || "este grupo";
      }
      const currentAnnouncement = await getWhatsAppGroupAnnouncement(targetGroupJid);
      if (wantsCloseGroup) {
        if (currentAnnouncement === true) {
          await sendWhatsAppText(actorId, `O grupo *${targetGroupName}* já está restrito aos administradores.`);
          return NextResponse.json({ ok: true, mode: "group_already_closed", announce: true });
        }
        const locked = await setWhatsAppGroupAnnouncement(targetGroupJid, true);
        if (locked) await sendWhatsAppText(targetGroupJid, "O grupo foi temporariamente restrito pela administração. Assim que a situação for revisada, a conversa será liberada novamente.");
        if (!isGroup || !locked) await sendWhatsAppText(actorId, locked ? `Pronto, ${targetGroupName} foi fechado temporariamente.` : `Não consegui fechar ${targetGroupName}. Verifique se a assistente continua como administradora.`);
        return NextResponse.json({ ok: true, mode: locked ? "group_locked" : "group_lock_failed", locked });
      }
      if (currentAnnouncement === false) {
        await sendWhatsAppText(actorId, `O grupo *${targetGroupName}* já está aberto para todos. Vou continuar monitorando a conversa. 🌿`);
        manualGroupOpenUntil.set(targetGroupJid, Date.now() + 60 * 60_000);
        return NextResponse.json({ ok: true, mode: "group_already_open", announce: false });
      }
      const unlocked = await setWhatsAppGroupAnnouncement(targetGroupJid, false);
      await sendWhatsAppText(unlocked ? targetGroupJid : actorId, unlocked ? "Grupo reaberto após análise da administração. Vamos manter o respeito: novas ofensas, ameaças ou ataques pessoais poderão causar nova restrição e encaminhamento aos administradores." : `Não consegui liberar ${targetGroupName}; verifique se a assistente continua administradora.`);
      if (unlocked && !isGroup) await sendWhatsAppText(actorId, `Pronto, o grupo *${targetGroupName}* foi reaberto.`);
      if (unlocked) manualGroupOpenUntil.set(targetGroupJid, Date.now() + 60 * 60_000);
      return NextResponse.json({ ok: true, mode: unlocked ? "group_unlocked" : "group_unlock_failed", unlocked, announce: unlocked ? false : currentAnnouncement });
    }
    if (authorized && isGroup && settings.admin_offline && content) {
      await createSupabaseAdmin().from("ai_assistant_settings").update({ admin_offline: false, admin_offline_until: null }).eq("id", true);
      await sendWhatsAppText(groupJid, "Que bom que você voltou! O modo de plantão foi encerrado.");
    }
    const textModeration = isGroup && settings.monitoring_enabled && settings.moderation_enabled !== false && content
      ? moderateWhatsAppText(content, settings.moderation_words)
      : { flagged: false, severity: 0, matched: [] as string[], confidence: 0, needsHumanReview: false, imminentRisk: false, autoRestrictRecommended: false };
    const imageUrl = typeof data.fileUrl === "string" ? data.fileUrl : typeof data.mediaUrl === "string" ? data.mediaUrl : typeof data.url === "string" ? data.url : "";
    const isImageInput = String(data.type || data.messageType || "").toUpperCase() === "IMAGE" || Boolean(data.message?.imageMessage || data.imageMessage);
    const isVideoInput = String(data.type || data.messageType || "").toUpperCase() === "VIDEO" || Boolean(data.message?.videoMessage || data.videoMessage);
    const mediaInput = isImageInput || isVideoInput;
    const vision = mediaInput && imageUrl
      ? await analyzeWhatsAppMedia({ fileUrl: imageUrl, mimeType: data.mimetype || data.mimeType, type: isVideoInput ? "VIDEO" : "IMAGE", question: content || undefined })
      : null;
    if (mediaInput && isGroup && settings.monitoring_enabled && (!vision || vision.safety.status === "unavailable")) {
      await recordOperationalEvent({ source: "whatsapp", event_type: "media.analysis_unavailable", external_id: externalId, actor_id: actorId, actor_name: actorName, group_jid: groupJid, metadata: { mediaType: isVideoInput ? "video" : "image", hasMediaUrl: Boolean(imageUrl) } });
    }
    if (vision && vision.safety.status === "safe") {
      if (vision) content = "[Imagem recebida: " + vision.description + (vision.extractedText ? " | Texto visível: " + vision.extractedText : "") + "]" + (content ? " " + content : " O que você gostaria de saber sobre esta imagem?");
    }
    if (mediaInput && !isGroup) shouldReply = true;
    const mediaModeration = isGroup && settings.monitoring_enabled && settings.moderation_enabled !== false ? moderateVisionResult(vision) : moderateVisionResult(null);
    const moderation = {
      flagged: textModeration.flagged || mediaModeration.flagged,
      severity: Math.max(textModeration.severity, mediaModeration.severity),
      confidence: Math.max(textModeration.confidence, mediaModeration.confidence),
      matched: [...new Set([...textModeration.matched, ...mediaModeration.matched])],
      needsHumanReview: textModeration.needsHumanReview || mediaModeration.needsHumanReview,
      imminentRisk: textModeration.imminentRisk || mediaModeration.imminentRisk,
      // Nunca transforme apenas a gravidade atribuída por IA em punição.
      // Texto exige risco iminente corroborado; mídia exige a política
      // opt-in e alta confiança definidas pelos classificadores abaixo.
      autoRestrictRecommended: textModeration.autoRestrictRecommended || mediaModeration.autoRestrictRecommended,
    };
    if (moderation.flagged) {
      await recordOperationalEvent({ source: "whatsapp", event_type: "moderation.flagged", external_id: externalId, actor_id: actorId, actor_name: actorName, group_jid: groupJid, content, metadata: { matched: moderation.matched, severity: moderation.severity, confidence: moderation.confidence } });
      const incidentCount = await recentModerationCount(groupJid, actorId);
      const escalated = incidentCount >= 3;
      const critical = moderation.severity >= 3;
      const manualOpen = (manualGroupOpenUntil.get(groupJid) || 0) > Date.now();
      if (!manualOpen) manualGroupOpenUntil.delete(groupJid);
      const locked = !manualOpen && moderation.autoRestrictRecommended && process.env.WHATSAPP_AUTO_LOCK_ON_MODERATION === "true"
        ? await setWhatsAppGroupAnnouncement(groupJid, true)
        : false;
      const groupInfo = await getWhatsAppGroupInfo(groupJid);
      const groupName = groupInfo?.subject || "Grupo monitorado";
      const legacyPublicNotice = critical
        ? (locked ? "🚨 Foi identificada uma possível ameaça grave. O grupo foi temporariamente restrito aos administradores enquanto a situação é analisada." : "🚨 Foi identificada uma possível ameaça ou intimidação. A administração foi acionada com urgência.")
        : escalated && !manualOpen
          ? (locked ? "⚠️ O comportamento inadequado foi repetido. O grupo foi temporariamente restrito aos administradores para análise." : "⚠️ As ofensas foram repetidas. A administração foi acionada e essa discussão deve ser encerrada.")
        : moderation.severity >= 2
          ? "⚠️ Pessoal, vamos encerrar os ataques pessoais e manter o respeito. A administração foi avisada para acompanhar a situação."
          : "Pessoal, vamos manter o respeito por aqui. 🌿";
      void legacyPublicNotice;
      const publicNotice = moderationPublicNotice(moderation.matched, locked, critical, escalated, manualOpen);
      await sendWhatsAppText(groupJid, publicNotice);
      const adminTargets = (await resolveIvaAdminIdentity(IVA_OWNER_JID)) ? [IVA_OWNER_JID] : [];
      const actionLabel = locked
        ? "Grupo temporariamente fechado para mensagens dos participantes."
        : critical || escalated
          ? "Alerta urgente e registro enviados aos administradores. O grupo permaneceu aberto."
          : "Orientação enviada ao grupo e ocorrência registrada.";
      const report = `🚨 *ALERTA DE MODERAÇÃO*\n\n📍 *Grupo:* ${groupName}\n👤 *Participante:* ${actorName || actorId}\n⚠️ *Gravidade:* nível ${moderation.severity} — ${moderationSeverityLabel(moderation.severity)}\n🕐 *Ocorrências nas últimas 24 horas:* ${incidentCount}\n🎯 *Confiança da análise:* ${(moderation.confidence * 100).toFixed(0)}%\n🔎 *Identificado:* ${moderationMatchLabel(moderation.matched)}\n\n🛡️ *Ação aplicada*\n${actionLabel}\n\nConsulte o histórico no painel administrativo antes de tomar qualquer medida com o participante.`;
      const deliveries = await Promise.all(adminTargets.map(async (target) => ({ target, sent: await sendWhatsAppText(target, report) })));
      if (deliveries.length && deliveries.some((delivery) => !delivery.sent)) {
        await recordOperationalEvent({ source: "whatsapp", event_type: "moderation.admin_notification_failed", external_id: `${externalId}:admin-alert`, actor_id: actorId, actor_name: actorName, group_jid: groupJid, metadata: { targets: deliveries.filter((delivery) => !delivery.sent).map((delivery) => delivery.target), incidentCount } });
      }
    }
    const adminOffline = Boolean(settings.admin_offline) && (!settings.admin_offline_until || new Date(settings.admin_offline_until).getTime() > Date.now());
    const directAssistantCall = isDirectIvaCall(content);
    if (isGroup && content && !directAssistantCall) {
      try {
        await resolvePendingQuestionsFromHumanMessage({
          groupJid, actorJid: actorId, externalMessageId: externalId, text: content,
          quotedMessageId: quotedMessageIdOf(data) || undefined, isAdmin: authorized,
        });
      } catch (error) { console.error("[Nivi] Falha ao reavaliar resposta humana", error); }
    }
    const mentionedJids = mentionedJidsOf(data);
    const mentionedConfiguredAdmin = mentionedJids.some((jid) => matchesConfiguredAdminPhone(jid, configuredAdmins));
    const adminNeedsHelp = isAdminMentionOrOperationalQuestion({ content, mentionedConfiguredAdmin });
    const explicitlyCallsAnotherAdmin = mentionedConfiguredAdmin || mentionsIvaAdmin(content);
    if (shouldQueueAdminQuestion({
      isGroup,
      adminNeedsHelp,
      directAssistantCall,
      actorIsAdmin: authorized,
      explicitlyCallsAnotherAdmin,
      adminOffline,
      moderationFlagged: moderation.flagged,
    })) {
      try {
        const dueAt = await enqueueAdminQuestion({
          groupJid,
          participantJid: actorId,
          participantName: actorName,
          externalMessageId: externalId,
          question: content,
          assistantGuidance: [settings.personality_prompt, settings.training_notes].filter(Boolean).join("\n\n"),
        });
        return NextResponse.json({ ok: true, mode: "waiting_for_admin", dueAt });
      } catch (error) {
        console.error("[Nivi] Falha ao registrar pergunta pendente; respondendo sem espera", error);
        shouldReply = true;
      }
    }
    if (
      isGroup &&
      !moderation.flagged &&
      (directAssistantCall ||
        ((adminNeedsHelp && adminOffline) ||
          (!authorized && adminOffline && /\b(admin|administrador|responsavel|responsável)\b/i.test(content))))
    ) {
      shouldReply = true;
    }
    const isReportCommand = /\b(relat[oó]rio|report)\b/i.test(content);
    let memoryReply: string | null = null;
    let memoryContext: Record<string, unknown> | null = null;
    if (!isGroup && shouldReply && process.env.IVA_MEMORY_ENABLED === "true") {
      try {
        memoryReply = await handleIvaMemoryDialogue(actorId, content);
      } catch (error) {
        const code = typeof error === "object" && error && "code" in error ? String((error as { code?: unknown }).code || "") : "";
        if (["PGRST202", "PGRST205", "42P01"].includes(code)) {
          const fallback = handleConversationMemoryFallback(content, (conversation?.context as Record<string, unknown> | null) || {});
          memoryReply = fallback?.text || "A memória está temporariamente indisponível, mas o restante do atendimento continua funcionando.";
          memoryContext = fallback?.context || null;
          console.warn("[Nivi memory] usando contexto da conversa; schema dedicado indisponível", code);
        } else {
          console.error("[Nivi memory] falha no atendimento", error instanceof Error ? error.message : "erro desconhecido");
          memoryReply = "Não consegui acessar sua memória agora. Nenhuma preferência foi alterada; tente novamente em instantes.";
        }
      }
    }
    if (memoryReply) {
      const queued = isTrustedQueueWorker(request.headers.get("x-iva-queue-worker"));
      if (queued) await enqueueIvaOutbox({ key: `wa:${waDeliveryKey(event, data)}:memory`, channel: "whatsapp", target: actorId,
        payload: { type: "text", text: memoryReply, conversationId: conversation?.id || null } });
      else if (!await sendWhatsAppText(actorId, memoryReply)) return NextResponse.json({ ok: false, error: "delivery_failed" }, { status: 503 });
      if (!queued) await recordWhatsAppConversationMessage(conversation?.id, "outbound", memoryReply);
      if (memoryContext) await updateWhatsAppConversationContext(conversation?.id, { ...memoryContext, lastUserMessage: redactIvaSecret(content).slice(0, 500), lastAssistantResponse: memoryReply.slice(0, 1000), lastAgent: "memoria", updatedAt: new Date().toISOString() });
      trace("memory", "handled");
      return NextResponse.json({ ok: true, mode: "memory", queued });
    }
    const trailContext = (conversation?.context as Record<string, unknown> | null) || undefined;
    const adminReportOrList=authorized&&!isGroup&&(/\b(relat[oó]rio|lista da van|lista do seguro|lista de passageiros|quem vai|links? de afiliados|lucro|preju[ií]zo)\b/i.test(content)||Boolean(trailContext?.pendingAdminList));
    const trailSupervisorEnabled = process.env.IVA_PRIVATE_SUPERVISOR_ENABLED === "true" && shouldReply && !isGroup&&!adminReportOrList;
    const routedTrail = trailSupervisorEnabled && shouldUsePrivateTrailSupervisor(content,isGroup,trailContext);
    const exactTrail = trailSupervisorEnabled && !routedTrail && !isCommand && /^[\p{L}\p{N}\s.,()–—-]{3,180}$/u.test(content)
      ? matchMentionedAgendaTitle(content,await listUpcomingAgendas(20).catch(()=>[])) : undefined;
    const semanticTrail = trailSupervisorEnabled && !routedTrail && !exactTrail && !isCommand && !isSensitiveCustomerInput(content) && !mediaInput
      ? await inferPublicCustomerIntent(content,await listUpcomingAgendas(20).catch(()=>[]),typeof trailContext?.activeTrailId==="string"?trailContext.activeTrailId:undefined) : null;
    if (trailSupervisorEnabled && (routedTrail || exactTrail || semanticTrail)) {
      const queued = isTrustedQueueWorker(request.headers.get("x-iva-queue-worker"));
      let journey;
      try {
        journey = await runPrivateIvaJourney({ deliveryKey: waDeliveryKey(event, data)!, actorJid: actorId, text: semanticTrail?.text || content,
          conversationId: conversation?.id || null, queued, siteUrl: process.env.NEXT_PUBLIC_SITE_URL || "https://www.maistrilhasmenosestresse.com",
          context: exactTrail ? {...trailContext,activeTrailId:"",activeTrailTitle:"",pendingAction:"choose_trail",offeredAgendaIds:[exactTrail.id],offeredAgendaTitles:[exactTrail.title]} : trailContext });
      } catch (error) {
        trace("private_supervisor", "failed", "supervisor_error");
        console.error("[Nivi supervisor] falha controlada", error instanceof Error ? error.message : "erro desconhecido");
        const fallbackText = "Tive uma instabilidade ao consultar o sistema. Não concluí nenhuma reserva nem cobrança. Pode tentar novamente em instantes?";
        if (!await sendWhatsAppText(actorId, fallbackText)) return NextResponse.json({ ok: false, error: "delivery_failed" }, { status: 503 });
        await recordWhatsAppConversationMessage(conversation?.id, "outbound", fallbackText);
        return NextResponse.json({ ok: true, mode: "private_supervisor_fallback" });
      }
      if (journey.handled) {
        if (!queued) await recordWhatsAppConversationMessage(conversation?.id, "outbound", journey.text);
        await updateWhatsAppConversationContext(conversation?.id, {
          ...(journey.context || {}),
          lastUserMessage: redactIvaSecret(content).slice(0, 500),
          lastAssistantResponse: journey.text.slice(0, 1000),
          lastAgent: journey.agent,
          updatedAt: new Date().toISOString(),
        });
        await createSupabaseAdmin().from("ai_assistant_actions").insert({
          requested_by: actorId,
          channel: groupJid,
          command: redactIvaSecret(content).slice(0, 1000),
          action_type: "iva_supervisor",
          status: "completed",
          result_summary: `[agent=${journey.agent}] ${journey.text}`.slice(0, 500),
          completed_at: new Date().toISOString(),
        });
        trace(`private_supervisor:${journey.agent}`, "handled");
        return NextResponse.json({ ok: true, mode: "private_trail", queued });
      }
    }
    if (isCommand && canIvaAdmin(roleIdentity, "finance") && !isGroup && isReportCommand && /\b(relat[oó]rio (?:operacional|do grupo|de modera[cç][aã]o))\b/i.test(content)) {
      if (!(await isIvaAdminAuthenticated(actorId, "finance"))) {
        await sendWhatsAppText(actorId, await handleAdminEmailCommand(actorId,"Nivi acesso admin",false) || "Solicite Nivi acesso admin no privado.");
        return NextResponse.json({ ok: true, mode: "admin_auth_required" });
      }
      const start = /semana|semanal/i.test(content) ? new Date(Date.now() - 7 * 86400000) : new Date(new Date().setHours(0, 0, 0, 0));
      const report = await buildOperationsReport(start, new Date(), settings.monitored_group_jid);
      const reportSent = await sendWhatsAppText(actorId, report.summary.slice(0, 4000));
      if (!reportSent) return NextResponse.json({ ok: false, error: "report_delivery_failed" }, { status: 503 });
      await createSupabaseAdmin().from("ai_assistant_actions").insert({ requested_by: actorId, channel: groupJid, command: content.slice(0, 1000), action_type: "report", status: "completed", result_summary: report.summary.slice(0, 500), completed_at: new Date().toISOString() });
    } else if (shouldReply) {
      const response = await answerBot({
        actorId,
        actorName,
        channel: groupJid,
        text: content,
        isAdmin: authorized && !isGroup,
        adminIdentityVerified: Boolean(adminIdentity?.id),
        adminRole: roleIdentity?.role,
        siteUrl: process.env.NEXT_PUBLIC_SITE_URL || "https://maistrilhasmenosestresse.com",
        assistantGuidance: [settings.personality_prompt, settings.training_notes].filter(Boolean).join("\n\n"),
        memory: (conversation?.context as Record<string, unknown> | null) || undefined,
      });
      const target = response.private ? actorId : groupJid;
      const unsafePrivateMedia = !isGroup && Boolean(vision && vision.safety.status !== "safe");
      let responseText = unsafePrivateMedia
        ? "Recebi a imagem, mas nao consigo descrever ou analisar conteudo sensivel. Se houver risco, abuso ou falta de consentimento, procure apoio local e fale com nossa equipe por um canal seguro."
        : response.text;
      if (response.close) {
        const token = await closeWhatsAppConversation(conversation?.id, "encerrado_pelo_cliente");
        if (token) responseText += `\n\nSe puder, avalie este atendimento: ${conversationEvaluationUrl(token, process.env.NEXT_PUBLIC_SITE_URL || "https://maistrilhasmenosestresse.com")}`;
      }
      const voiceIntentText = content.normalize("NFD").replace(/\p{Diacritic}/gu, "");
      // Every voice note is transcribed. Private replies use voice; group
      // replies use it only when the group voice option is explicitly enabled.
      const wantsVoice = (isAudioInput && (!isGroup || process.env.WHATSAPP_GROUP_AUDIO_REPLY === "true")) || /\b(audio|voz)\b/i.test(voiceIntentText);
      const audio = process.env.WHATSAPP_VOICE_ENABLED === "true" && wantsVoice ? await synthesizeIvaSpeech(responseText) : null;
      const delay = isTrustedQueueWorker(request.headers.get("x-iva-queue-worker")) ? 0 : Math.min(800, Math.max(0, Number(process.env.WHATSAPP_TYPING_DELAY_MS || 400)));
      if (!audio && !isTrustedQueueWorker(request.headers.get("x-iva-queue-worker"))) void sendWhatsAppPresence(target, "composing");
      if (delay && !audio) await new Promise((resolve) => setTimeout(resolve, delay));
      let sentAudio = false;
      if (audio) sentAudio = await sendWhatsAppAudio(target, audio);
      const queuedReply = !sentAudio && !response.menu && isTrustedQueueWorker(request.headers.get("x-iva-queue-worker"));
      const sent = sentAudio || (response.menu ? await sendWhatsAppMenu(target, responseText) : queuedReply
        ? Boolean(await enqueueIvaOutbox({ key: `wa:${waDeliveryKey(event, data)}:reply`, channel: "whatsapp", target,
          payload: { type: "text", text: responseText, conversationId: conversation?.id || null } }))
        : await sendWhatsAppText(target, responseText));
      if (!sent) {
        await recordOperationalEvent({ source: "whatsapp", event_type: "bot.delivery_failed", external_id: externalId, actor_id: actorId, actor_name: actorName, group_jid: isGroup ? groupJid : undefined, metadata: { attemptedAudio: Boolean(audio) } });
        return NextResponse.json({ ok: false, error: "delivery_failed" }, { status: 503 });
      }
      // Figurinhas de baixo risco podem acompanhar respostas pessoais ou no
      // grupo; a seleção já bloqueia moderação, finanças e comandos admin.
      if (!sentAudio && !response.menu && !queuedReply) await maybeSendIvaSticker(target, content, responseText);
      if (!sentAudio && !queuedReply) void sendWhatsAppPresence(target, "paused");
      if (!queuedReply) await recordWhatsAppConversationMessage(conversation?.id, "outbound", responseText, sentAudio ? "audio" : "text");
      const mentionedTrail = responseText.match(/(?:pr[oó]xima trilha é|trilha é)\s+([^\n*]+)/i)?.[1]?.trim();
      const responseMemory = response.memory || {};
      await updateWhatsAppConversationContext(conversation?.id, {
        ...responseMemory,
        lastUserMessage: redactIvaSecret(content).slice(0, 500),
        lastAssistantResponse: responseText.slice(0, 1000),
        lastMediaType: isAudioInput ? "audio" : isImageInput ? "image" : String(data.type || "text").toLowerCase(),
        ...(isAudioInput ? { lastTranscript: redactIvaSecret(content).slice(0, 1000) } : {}),
        ...(isImageInput ? { lastImageDescription: content.replace(/^\[Imagem recebida:\s*/, "").slice(0, 1000) } : {}),
        ...(responseMemory.activeTrailTitle || mentionedTrail ? { activeTrailTitle: responseMemory.activeTrailTitle || mentionedTrail } : {}),
        updatedAt: new Date().toISOString(),
      });
      await createSupabaseAdmin().from("ai_assistant_actions").insert({
        requested_by: actorId,
        channel: groupJid,
        command: redactIvaSecret(content).slice(0, 1000),
        action_type: "bot_command",
        status: "completed",
        result_summary: response.text.slice(0, 500),
        completed_at: new Date().toISOString(),
      });
    }
  }
  return NextResponse.json({ ok: true });
}
