import {describe,it,expect} from "vitest";
import {customerMenuText,isCustomerGreeting,resolveCustomerAction,customerActionText,normalizeCustomerText,isSensitiveCustomerInput,customerOptions} from "../../src/lib/server/iva/customer-entry";
import {shouldUsePrivateTrailSupervisor,matchMentionedAgendaTitle} from "../../src/lib/server/iva/private-supervisor";
describe("recepção do cliente / menu WhatsApp",()=>{
 it.each(["oi","olá","boa tarde","bom dia","boa noite","e aí","eae","opa","oie","salve","oi tudo bem?","menu","ajuda"])("saudação %s",t=>expect(isCustomerGreeting(t)).toBe(true));
 it("personaliza o primeiro nome e oferece opções",()=>{const s=customerMenuText("Maria Silva");expect(s).toContain("Oi, Maria!");expect(s).toContain("Escolha um botão");expect(s).not.toContain("1. Consultar trilhas");expect(customerMenuText("")).toContain("Oi!");});
 it.each(customerOptions)("botão e número equivalentes: $title",o=>{expect(resolveCustomerAction(o.id,false)).toBe(o.action);expect(resolveCustomerAction(String(customerOptions.indexOf(o)+1),true)).toBe(o.action);expect(resolveCustomerAction(String(customerOptions.indexOf(o)+1),false)).toBeUndefined();expect(resolveCustomerAction(o.title,false)).toBe(o.action);});
 it.each(["qro fla com um guiia","quero falar com um guia","me chama um atendente","quero conversar com a equipe","atendente"])("encaminha texto livre %s",t=>expect(resolveCustomerAction(t,false)).toBe("guide"));
 it.each(["qto custa","qual o vlr","qro comprar Caparaó","quais trilas tem","qro uma trila com caxoeira","quais os pontos de embarque","qual valor Caparaó"])("roteia linguagem informal %s",t=>expect(shouldUsePrivateTrailSupervisor(t,false)).toBe(true));
 it("não interpreta números fora de menu ou código como botão",()=>{expect(resolveCustomerAction("123456",true)).toBeUndefined();expect(resolveCustomerAction("2",false)).toBeUndefined();expect(isSensitiveCustomerInput("123456")).toBe(true);});
 it("comandos administrativos separados",()=>{for(const t of ["IVa acesso admin","senha admin 1234","relatório financeiro","lista da van"])expect(isSensitiveCustomerInput(t)).toBe(true);expect(shouldUsePrivateTrailSupervisor("quais trilhas tem",true)).toBe(false);});
 it("texto e botão levam ao mesmo pedido público",()=>{expect(customerActionText(resolveCustomerAction("iva_menu_trails",false)!)).toBe(customerActionText(resolveCustomerAction("consultar trilhas",false)!));expect(shouldUsePrivateTrailSupervisor(customerActionText("prices"),false)).toBe(true);});
 it("Caparaó tem precedência sobre destino anterior",()=>{const a=[{title:"Caparaó"},{title:"Réveillon Cavernas do Peruaçu"}];expect(matchMentionedAgendaTitle("qro comprar Caparao",a)?.title).toBe("Caparaó");expect(matchMentionedAgendaTitle("Caparaó ou Réveillon Cavernas do Peruaçu",a)).toBeUndefined();});
});

 describe("perguntas naturais de catálogo",()=>{it.each(["Oi Nivi quais são as próximas trilhas","Quais são as próximas aventuras?","Nivi, quais viagens vocês têm?","Quais são os próximos passeios?","Boa tarde, próximas trilhas"] )("roteia %s",t=>expect(shouldUsePrivateTrailSupervisor(t,false)).toBe(true));});
