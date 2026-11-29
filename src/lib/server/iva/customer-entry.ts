export type CustomerAction="trails"|"prices"|"guide"|"account";
export const customerOptions=[
 {id:"iva_menu_trails",title:"🥾 Explorar aventuras",description:"Veja as próximas aventuras",action:"trails"},
 {id:"iva_menu_prices",title:"💰 Valores e reservas",description:"Preços e vagas atualizadas",action:"prices"},
 {id:"iva_menu_guide",title:"🙋 Falar com um guia",description:"Atendimento da equipe",action:"guide"},
 {id:"iva_menu_account",title:"Minha conta e reservas",description:"Perfil e reservas",action:"account"},
] as const;
export function normalizeCustomerText(text:string){
 return text.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{Diacritic}/gu,"")
 .replace(/\b(?:qro|kero|keru)\b/g,"quero").replace(/\b(?:qto|qt|qnt|qnto)\b/g,"quanto")
 .replace(/\b(?:vcs|vces|ces)\b/g,"voces").replace(/\b(?:vc|ce)\b/g,"voce")
 .replace(/\b(?:vlr|vlor)\b/g,"valor").replace(/\b(?:precoo|preso)\b/g,"preco")
 .replace(/\b(?:trias|trilas)\b/g,"trilhas").replace(/\b(?:trila|trlia|trihla)\b/g,"trilha")
 .replace(/\b(?:cachuera|caxoeira)\b/g,"cachoeira").replace(/\b(?:agnd|agendarrr)\b/g,"agendar")
 .replace(/\b(?:bora|partiu)\b/g,"quero").replace(/\b(?:pra|pro)\b/g,"para")
 .replace(/\b(?:fla|falarrr)\b/g,"falar").replace(/\b(?:guiia|guiaa)\b/g,"guia")
 .replace(/\b(?:aki)\b/g,"aqui").replace(/\s+/g," ").trim();
}
// Recognize full natural catalog questions before fuzzy destination lookup.
export function isPublicCatalogQuestion(text:string){
 const q=normalizeCustomerText(text)
   .replace(/^(?:(?:oi+|ola+|opa|bom dia|boa tarde|boa noite)[\s,.!?;:-]+)?(?:nivi|iva|ia)[\s,.!?;:-]+/,"")
   .replace(/^(?:oi+|ola+|opa|bom dia|boa tarde|boa noite)[\s,.!?;:-]+/,"")
   .replace(/[?!.,;:]+$/,"").trim();
 return /\b(?:quais|que)\s+(?:(?:sao|serao)\s+)?(?:(?:as|os)\s+)?(?:proxim[oa]s\s+)?(?:trilhas|aventuras|viagens|passeios|expedicoes)\b/.test(q)
   || /\bproxim[oa]s\s+(?:trilhas|aventuras|viagens|passeios|expedicoes)\b/.test(q);
}
export function customerGreeting(name:string){
 const first=name.trim().split(/\s+/)[0]?.replace(/[^\p{L}\p{M}'’-]/gu,"").slice(0,32);
 return `Oi${first?", "+first:""}! Que bom ter você por aqui! 🧡\n\nSou a Nivi, sua companheira de aventuras. Bora encontrar seu próximo destino?`;
}
export function customerMenuText(name:string){
 return customerGreeting(name)+"\n\nEscolha um botão abaixo ou escreva do seu jeito. Para sua conta, digite *meu perfil*.";
}
export function isCustomerGreeting(text:string){
 const t=normalizeCustomerText(text).replace(/[^\p{L}\s]/gu,"").trim();
 return /^(?:(?:oi+|ola+|opa+|e ai|eae|oie+|iae|salve|fala|bom dia|boa tarde|boa noite|boa|menu|ajuda|inicio|opcoes)(?:\s+(?:nivi|iva|ia|tudo bem|beleza|blz|joia|td bem|bom dia|boa tarde|boa noite))*)$/.test(t);
}
export function resolveCustomerAction(text:string,menuActive:boolean):CustomerAction|undefined{
 const raw=text.trim().toLowerCase();
 const native=customerOptions.find(o=>o.id===raw);if(native)return native.action;
 if(menuActive&&/^[1-4]$/.test(raw))return customerOptions[Number(raw)-1].action;
 const t=normalizeCustomerText(text).replace(/^[^\p{L}\p{N}]+/u,"");
 if(t==="explorar aventuras")return "trails";
 if(t==="valores e reservas")return "prices";
 if(/\b(?:falar|fale|conversar|chamar|chama|chame|contato|atendimento)\b.*\b(?:guia|guias|humano|pessoa|equipe|atendente)\b|^(?:guia|guias|atendente|humano)$/.test(t))return "guide";
 if(/^(?:consultar|ver|mostrar|me mostra|quero ver)\s+(?:as\s+)?(?:trilhas|viagens|passeios|aventuras)$|^(?:trilhas|agenda|viagens|passeios)$/.test(t))return "trails";
 if(/^(?:(?:consultar|ver|mostrar|me mostra|quero ver)\s+(?:os\s+)?)?(?:valores|precos)$/.test(t))return "prices";
 if(/^(?:minha conta e reservas|minha conta|meu perfil)$/.test(t))return "account";
 return undefined;
}
// Resolve contact requests before catalog/AI routing, without treating a guide's
// name inside an unrelated adventure question as a request to open a chat.
export function resolveGuideContact(text:string):"nivia"|"wellington"|"menu"|undefined{
 const t=normalizeCustomerText(text).replace(/[^\p{L}\p{N}\s_]/gu," ").replace(/\s+/g," ").trim();
 if(t==="meta_guide_nivia")return "nivia";
 if(t==="meta_guide_wellington")return "wellington";
 const nivia=/\b(?:nivia|nivea)\b/.test(t),wellington=/\bwellington\b/.test(t);
 const bare=/^(?:(?:oi|ola|opa|nivi)\s+)?(?:a\s+|o\s+)?(?:nivia|nivea|wellington)(?:\s+por favor)?$/.test(t);
 const contact=/\b(?:falar|fale|conversar|converse|chamar|chama|chame|contato|telefone|whatsapp|zap|numero|atendimento|transferir|transfere|encaminhar|encaminha|procurar|procuro)\b/.test(t)
   || /\b(?:quero|preciso|gostaria de)\s+(?:da?\s+|do\s+|a\s+|o\s+)?(?:nivia|nivea|wellington)\b/.test(t);
 if((bare||contact)&&(nivia||wellington))return nivia&&wellington?"menu":nivia?"nivia":"wellington";
 if(t==="iva_menu_guide"||/^(?:(?:quero|preciso|gostaria de)\s+)?(?:falar|conversar|contato|atendimento)\s+(?:(?:com|de|do|da)\s+)?(?:(?:um|uma|o|a|os|as)\s+)?(?:guia|guias|atendente|humano|humana|equipe)(?:\s+por favor)?$/.test(t)||/^(?:guia|guias|atendente|humano|humana)$/.test(t))return "menu";
 if(contact&&/\b(?:guia|guias|atendente|humano|humana|equipe)\b/.test(t))return "menu";
 if(nivia&&wellington&&/^(?:nivia|nivea|wellington)\s+(?:ou|e)\s+(?:nivia|nivea|wellington)$/.test(t))return "menu";
 return undefined;
}
export function customerActionText(action:CustomerAction){return {trails:"quais trilhas tem",prices:"quais trilhas tem e quais os valores",guide:"falar com um guia",account:"menu perfil"}[action];}
export function isSensitiveCustomerInput(text:string){
 return /\b(?:admin|senha|codigo|confirmar|financeiro|relatorio|lucro|faturamento|campanha|lista da van|passageiros|abrir grupo|fechar grupo)\b/.test(normalizeCustomerText(text))||/^\d{6,}$/.test(text.trim());
}
