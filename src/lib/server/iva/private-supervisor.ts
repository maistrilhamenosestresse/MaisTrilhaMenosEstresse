import { normalizeCustomerText, isPublicCatalogQuestion } from "./customer-entry";
import {hasDiscoverySelector} from "./agenda-discovery";
export const normalizeAgendaTitle = (text: string) => text.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{Diacritic}/gu,"").replace(/^\s*(?:nivi|iva|ia)[,.:;\s]+/i,"").replace(/[^\p{L}\p{N}]+/gu," ").trim();
export function matchExactAgendaTitle<T extends {title:string}>(text:string, agendas:T[]):T|undefined {
  const query=normalizeAgendaTitle(text);
  if(!query || query.length>180) return undefined;
  const matches=agendas.filter(a=>normalizeAgendaTitle(a.title)===query);
  return matches.length===1?matches[0]:undefined;
}
export function matchMentionedAgendaTitle<T extends {title:string}>(text:string, agendas:T[]):T|undefined {
  const query=" "+normalizeAgendaTitle(text)+" ";
  const matches=agendas.filter(a=>{const title=normalizeAgendaTitle(a.title);return title.length>=4&&query.includes(" "+title+" ");});
  if(matches.length===1)return matches[0];
  const sorted=matches.sort((a,b)=>normalizeAgendaTitle(b.title).length-normalizeAgendaTitle(a.title).length);
  if(sorted.length>1&&sorted.slice(1).every(a=>(" "+normalizeAgendaTitle(sorted[0].title)+" ").includes(" "+normalizeAgendaTitle(a.title)+" "))&&normalizeAgendaTitle(sorted[0].title)!==normalizeAgendaTitle(sorted[1].title))return sorted[0];
  return undefined;
}
export function matchShortAgendaTitle<T extends {title:string}>(text:string,agendas:T[]):T|undefined {
 const exact=matchExactAgendaTitle(text,agendas);if(exact)return exact;
 const q=normalizeAgendaTitle(text);if(q.length<4||q.length>80||q.split(" ").length>4||/\b(qual|quanto|quero|comprar|reservar|valor|vaga|preco|incluso|embarque|meu|minha|tem|como|onde)\b/.test(q))return undefined;
 const matches=agendas.filter(a=>(" "+normalizeAgendaTitle(a.title)+" ").includes(" "+q+" "));
 return matches.length===1?matches[0]:undefined;
}
export function shouldUsePrivateTrailSupervisor(text: string, isGroup: boolean, context?: Record<string, unknown>) {
  if (isGroup) return false;
  if (isPublicCatalogQuestion(text) && !/\b(?:admin|relatorio|financeiro|passageiros|minhas|meus)\b/.test(normalizeCustomerText(text))) return true;
  if(hasDiscoverySelector(text) && !/\b(admin|relatorio|financeiro|passageiros)\b/.test(normalizeCustomerText(text)))return true;
  const value = normalizeCustomerText(text);
  if(context?.pendingAction==="participant_count" && /^[1-9]\d?[.!? ]*$/.test(value))return true;
  if(/\bcalcular para mais pessoas\b|\b(?:\d{1,2}|uma|um|duas|dois|tres|quatro|cinco|seis|sete|oito|nove|dez)\s*(?:pessoas?|vagas?|adultos?|passageiros?|pax)\b/.test(value))return true;
  if (["choose_trail", "trail_details", "checkout"].includes(String(context?.pendingAction || "")) && /^(?:sim|pode|manda|quero|por favor|a primeira|a segunda|a terceira|a quarta|a quinta)[.! ]*$/.test(value.trim())) return true;
  if (Array.isArray(context?.offeredAgendaTitles) && context.offeredAgendaTitles.some(title => typeof title === "string" && value.includes(title.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{Diacritic}/gu, "")))) return true;
  return /\b(proxima trilha|proximas trilhas|proximo passeio|quero agendar|como agendo|como agendar|recomende|recomenda|indique|indica|sugira|sugere|me ajuda a escolher|sair da rotina|fim de semana|quais trilhas|quais viagens|quais passeios|quais aventuras|trilhas (?:estao )?disponiveis|trilhas (?:tem|voces tem)|agenda|cachoeiras?|quero (?:fazer |uma |alguma )?trilha|trilha com|duas (?:pessoas|vagas)|(?:para|pra) (?:\d+|uma|um|duas|dois|tres|quatro|cinco|seis|sete|oito|nove|dez) (?:pessoas|vagas?)|somos (?:\d+|uma|um|duas|dois|tres|quatro|cinco|seis|sete|oito|nove|dez)|(?:esposa|esposo|mulher|marido|companheir[oa]) tambem|quanto custa|quanto fica|quanto da|qual (?:o )?valor|qual (?:o )?preco|valor|preco|tem vagas?|ha vagas?|quantas vagas|para nos dois|gostei|pode ser essa|essa primeira|essa segunda|essa terceira|quero a |quero conhecer|me fale sobre|conte sobre|como (?:faco|faz|posso) (?:para|pra) (?:comprar|reservar)|como (?:compro|reservo)|como pago|me manda (?:o )?link|manda (?:o )?link|reservar (?:a |minha |uma )?vaga|garantir (?:a |minha )?vaga|finalizar (?:a |minha )?reserva|quero (?:comprar|reservar|pagar)|deu erro|checkout (?:falhou|nao abriu|nao funciona)|nao consegui (?:comprar|pagar|finalizar)|retomar|continuar (?:a )?compra|cancelar.*(?:compra|checkout|reserva|pagamento)|nao quero mais|como esta (?:minha )?compra|acompanhar (?:minha )?compra|qual (?:o )?status|ja paguei|paguei|pagamento foi confirmado|onde fica|localizacao|distancia|quantos km|pontos? de (?:embarque|encontro)|onde (?:embarco|encontro)|o que (?:esta |vem )?inclus[oa]|inclus[oa]s?|incluid[oa]s?|cafe da manha|dificuldade|duracao|alimentacao|transporte|como (?:a gente|nos) (?:vai|vamos)|informacao oficial|caracteristicas|detalhes|compras anteriores|minhas reservas|historico de compras|meu xp|meu nivel|link de indicacao|qual trilha (?:combina|voce recomenda)|sim pode|pode me mandar)\b/.test(value)
    && !/\b(relatorio|passageiros|lista da van|financeiro|abrir grupo|fechar grupo)\b/.test(value);
}
