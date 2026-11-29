import { normalizeMessageContent, type WAMessage } from "@whiskeysockets/baileys";

export function isIvaAuthMessage(text: unknown): boolean {
 if(typeof text!=="string")return false;
 const bare=text.trim().normalize("NFD").replace(/\p{Diacritic}/gu,"").replace(/^\/?(?:iva|ia|assistente)[\s,.:;-]+/i,"");
 return /^\d{8}$/.test(bare) || /^(?:codigo admin|senha admin|autorizar admin|senha)\s+/i.test(bare)
   || /^(?:acesso admin|autenticar admin|login admin|autorizar admin)(?:\s+(?:campanhas|descontos))?$/i.test(bare)
   || /^(?:sair admin|encerrar acesso admin|logout admin)$/i.test(bare);
}
export function isIvaAuthWhatsAppMessage(message:WAMessage){
 const content=normalizeMessageContent(message.message);
 return isIvaAuthMessage(content?.conversation||content?.extendedTextMessage?.text);
}

export const IVA_AUTH_REDACTED = "[IVa authentication hidden]";

export function redactIvaAuthText(sessionId: string, text: string): string {
 return sessionId === "MaisTrilhas2023" && isIvaAuthMessage(text) ? IVA_AUTH_REDACTED : text;
}

// Create a separate sanitized log object; never change the actual signed webhook payload.
export function redactIvaAuthLog(sessionId: string, value: unknown): unknown {
 if(sessionId !== "MaisTrilhas2023") return value;
 if(typeof value === "string") return redactIvaAuthText(sessionId, value);
 if(Array.isArray(value)) return value.map(item=>redactIvaAuthLog(sessionId,item));
 if(value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,redactIvaAuthLog(sessionId,item)]));
 return value;
}