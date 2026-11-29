import {describe,it,expect} from "vitest";
import {quantityIntent,asksPreviousPurchase,wantsPurchase,affirmative,wantsQuote} from "./conversation-intents";
import {isSocialGreeting,safeCommercialMemory} from "./customer-memory";
describe("Nivi: ambiguidades do atendimento",()=>{
 it.each(["Oi voltei","Oi, voltei!","Voltei","Olá, estou de volta","Oi Nivi, cheguei"])("retoma %s",text=>expect(isSocialGreeting(text)).toBe(true));
 it.each(["1.2","1,2","1 ou 2","1/2","1 e 2"])("esclarece %s",text=>expect(quantityIntent(text)).toEqual({kind:"ambiguous",choices:[1,2]}));
 it.each([["2 pessoas",2],["duas pessoas",2],["só eu",1],["eu e minha esposa",2],["somos 3",3]] as const)("entende %s",(text,count)=>expect(quantityIntent(text)).toEqual({kind:"valid",count}));
 it("diferencia consulta de compra",()=>{expect(asksPreviousPurchase("Qual era a trilha que estava comprando")).toBe(true);expect(wantsPurchase("Quero pagar")).toBe(true);expect(wantsPurchase("Não quero pagar")).toBe(false);expect(wantsQuote("Calcular valor")).toBe(true);expect(affirmative("Pode mandar")).toBe(false);});
 it("não recupera dados de autenticação",()=>{const id="12345678-1234-1234-1234-123456789abc";const ctx=safeCommercialMemory({lastPurchaseTrailId:id,lastPurchaseAt:Date.now(),pendingAction:"resume_offer",otpHash:"fake",verifiedUntil:Date.now()+60000});expect(ctx.lastPurchaseTrailId).toBe(id);expect(ctx.otpHash).toBeUndefined();expect(ctx.verifiedUntil).toBeUndefined();});
});
