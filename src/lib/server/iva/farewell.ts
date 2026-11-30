import { normalizeCustomerText } from "./customer-entry";
export function isNiviFarewell(text:string){
 const t=normalizeCustomerText(text).replace(/[.!?,;]+/g," ").replace(/\s+/g," ").trim();
 return /^(?:tchau(?:zinho)?|ate logo|ate mais|ate a proxima|ate breve|encerrar(?: o atendimento)?|finalizar(?: o atendimento)?|sair|meta_end_service|nao preciso mais(?: de ajuda)?|nao quero mais atendimento|nao precisa mais(?: de ajuda)?|por enquanto e so|era so isso|so isso|obrigad[oa] (?:tchau|ate mais|era so isso)|valeu (?:tchau|ate mais|era so isso))$/.test(t);
}
export function isNiviNoMoreHelp(text:string){
 const t=normalizeCustomerText(text).replace(/[.!?,;]+/g," ").replace(/\s+/g," ").trim();
 return /^(?:nao(?: obrigad[oa]| valeu| precisa| preciso)?|nada mais|nada|tudo certo|tudo bem|era so isso|so isso|obrigad[oa]|valeu|meta_end_service)$/.test(t);
}
export function niviFarewellText(siteUrl:string,google?:string){
 let review="";try{const u=new URL(google||"");if(u.protocol==="https:"&&!u.username&&!u.password&&["g.page","maps.app.goo.gl","www.google.com","google.com","search.google.com"].includes(u.hostname))review=u.toString();}catch{}
 return "Obrigada pela conversa! 🧡 Vou encerrar nosso atendimento por aqui. Se precisar de mim novamente, é só chamar.\n\nSe puder, conte como foi sua experiência com a Nivi. Sua avaliação ajuda muito o Mais Trilha!\n\nAvalie no nosso site: "+siteUrl+(review?"\n\nAvalie também no Google: "+review:"")+"\n\nAté a próxima aventura!";
}
