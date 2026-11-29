import { classifyIvaIntent, isIvaInvocation, ivaPolicies, mentionsIvaAdmin, normalizeIvaText } from "./iva/library";

export const foldWhatsAppText = normalizeIvaText;

export function isDirectIvaCall(content: string) {
  return isIvaInvocation(content);
}

export function isAdminMentionOrOperationalQuestion(input: {
  content: string;
  mentionedConfiguredAdmin?: boolean;
}) {
  const text = foldWhatsAppText(input.content);
  const mentionsAdmin = Boolean(input.mentionedConfiguredAdmin) || mentionsIvaAdmin(text);
  const asksSomething = /\?|\b(qual|quais|quanto|quantos|como|onde|quando|quem|pode|podem|preciso|gostaria|queria|ajuda|socorro|responde|responder|chama|manda|envia|informa)\b/i.test(text);
  const intent = classifyIvaIntent(text);
  const operationalSubject = intent.confidence >= 0.45 && ["trilhas", "preparacao", "logistica", "comercial", "reservas", "pagamentos", "historico", "beneficios", "midia", "admin"].includes(intent.category);

  return (mentionsAdmin && asksSomething) || (operationalSubject && asksSomething);
}

export function adminGracePeriodMs() {
  const configured = Number(process.env.WHATSAPP_ADMIN_GRACE_MS || Number(ivaPolicies.admin_wait_seconds) * 1000);
  if (!Number.isFinite(configured)) return 300_000;
  return Math.min(15 * 60_000, Math.max(60_000, configured));
}

export function shouldQueueAdminQuestion(input: {
  isGroup: boolean;
  adminNeedsHelp: boolean;
  directAssistantCall: boolean;
  actorIsAdmin: boolean;
  explicitlyCallsAnotherAdmin: boolean;
  adminOffline: boolean;
  moderationFlagged: boolean;
}) {
  return input.isGroup && input.adminNeedsHelp && !input.directAssistantCall
    && (!input.actorIsAdmin || input.explicitlyCallsAnotherAdmin)
    && !input.adminOffline && !input.moderationFlagged;
}
