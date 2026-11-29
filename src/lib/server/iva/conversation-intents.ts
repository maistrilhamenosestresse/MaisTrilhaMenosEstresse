import {normalizeCustomerText} from "./customer-entry";
export function quantityIntent(text:string):{kind:"valid";count:number}|{kind:"ambiguous";choices:number[]}|null{
 const q=normalizeCustomerText(text).replace(/[!?]+$/,"").trim().replace(/^(?:para|somos|seremos|quero|vai ser|vai ser para)\s+/,"");
 const ambiguous=/^(\d{1,2})\s*(?:[.,/;+-]|ou|e)\s*(\d{1,2})(?:\s+(?:pessoas?|participantes?|vagas?))?$/.exec(q);
 if(ambiguous)return {kind:"ambiguous",choices:[Number(ambiguous[1]),Number(ambiguous[2])]};
 const words:Record<string,number>={uma:1,um:1,duas:2,dois:2,tres:3,quatro:4,cinco:5,seis:6,sete:7,oito:8,nove:9,dez:10};
 if(/^(?:so eu|apenas eu|somente eu|eu sozinho|eu sozinha)$/.test(q))return {kind:"valid",count:1};
 if(/^(?:eu e mais (?:um|uma)|eu e (?:meu|minha) (?:marido|esposa|namorado|namorada|amigo|amiga))$/.test(q))return {kind:"valid",count:2};
 const m=/^(?:meta_qty:)?(\d{1,3}|uma|um|duas|dois|tres|quatro|cinco|seis|sete|oito|nove|dez)(?:\s+(?:pessoas?|participantes?|vagas?))?\.?$/.exec(q);
 if(m)return {kind:"valid",count:words[m[1]]??Number(m[1])};
 return null;
}
export function asksPreviousPurchase(text:string){
 const q=normalizeCustomerText(text);
 return /\b(?:qual|que|nome|lembra)\b.*\b(?:trilha|aventura|viagem|passeio|reserva)\b.*\b(?:comprando|reservando|pagando|comprar|reservar|pagar|escolhido|escolhi|escolhendo|estava vendo|tava vendo)\b/.test(q)
 ||/\b(?:qual era mesmo|qual era a que eu|onde paramos|onde a gente parou|o que estavamos vendo|o que eu estava comprando)\b/.test(q);
}
export function wantsPurchase(text:string){
 const q=normalizeCustomerText(text);
 return !/\b(?:nao|sem|desistir|cancelar)\b/.test(q)&&(/\b(?:quero|gostaria de|vou|vamos|posso|preciso)\s+(?:reservar|comprar|garantir|pagar|finalizar)|^(?:reservar(?: vaga)?|comprar|garantir vaga|reserva|pagar|finalizar reserva)(?:[.!?])?$/.test(q)||/^(?:me manda|me envie|manda|envia|pode mandar|pode enviar)\s+(?:o )?link(?: de (?:compra|pagamento))?[.!?]*$/.test(q));
}
export function affirmative(text:string){return /^(?:sim|quero|vamos|continuar|quero continuar|pode ser|pode|manda|vamos continuar|isso|isso mesmo|sim por favor)[.!? ]*$/.test(normalizeCustomerText(text));}
export function wantsQuote(text:string){return /^(?:calcular(?: (?:o )?valor)?|calcular para mais pessoas|quanto fica para (?:mais )?pessoas|quanto fica para nos|qual o total)[.!? ]*$/.test(normalizeCustomerText(text));}
