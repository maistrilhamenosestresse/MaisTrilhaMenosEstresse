import {describe,it,expect} from "vitest";
import {createHmac} from "node:crypto";
import {buildPixOrder,buildOrderStatus,verifyMetaSignature,matchesSettledPix} from "./whatsapp-contract";
const ref="mt-test-001";
const items=[{id:"agenda-1",name:"Reserva de teste",unitCents:15000,quantity:2}];
const pix={reference:ref,amountCents:30000,code:"000201TEST_FIXTURE_NOT_A_REAL_PIX",merchantName:"Teste",key:"teste@example.invalid",keyType:"EMAIL" as const,expiresAt:"2030-01-01T00:00:00Z"};
const now=Date.parse("2026-11-29T12:00:00Z");
describe("Nivi Commerce - contrato Cloud API",()=>{
 it("gera pedido BRL em centavos com quantidade e referencia",()=>{
  const p=buildPixOrder("5531999999999",ref,items,pix,now);
  expect(p.interactive.type).toBe("order_details");
  expect(p.interactive.action.parameters.total_amount).toEqual({value:30000,offset:100});
  expect(p.interactive.action.parameters.order.items[0].quantity).toBe(2);
  expect(p.interactive.action.parameters.reference_id).toBe(ref);
 });
 it("rejeita valor divergente, cobranca expirada, referencia errada e numero estrangeiro",()=>{
  expect(()=>buildPixOrder("5531999999999",ref,items,{...pix,amountCents:1},now)).toThrow();
  expect(()=>buildPixOrder("5531999999999",ref,items,{...pix,expiresAt:"2020-01-01"},now)).toThrow();
  expect(()=>buildPixOrder("5531999999999",ref,items,{...pix,reference:"outro-pedido"},now)).toThrow();
  expect(()=>buildPixOrder("14155550100",ref,items,pix,now)).toThrow();
 });
 it("verifica assinatura do corpo original",()=>{
  const raw='{"object":"whatsapp_business_account"}';
  const sig="sha256="+createHmac("sha256","fixture").update(raw).digest("hex");
  expect(verifyMetaSignature(raw,sig,"fixture")).toBe(true);
  expect(verifyMetaSignature(raw+" ",sig,"fixture")).toBe(false);
  expect(verifyMetaSignature(raw,"sha256=00","fixture")).toBe(false);
 });
 it("nao aceita pagamento pendente, insuficiente ou de outro pedido",()=>{
  const expected={reference:ref,amountCents:30000};
  const payment={...expected,currency:"BRL",status:"settled",transactionId:"test-transaction"};
  expect(matchesSettledPix(expected,payment)).toBe(true);
  expect(matchesSettledPix(expected,{...payment,status:"pending"})).toBe(false);
  expect(matchesSettledPix(expected,{...payment,amountCents:29999})).toBe(false);
  expect(matchesSettledPix(expected,{...payment,reference:"outro-pedido"})).toBe(false);
  expect(buildOrderStatus("5531999999999",ref,"completed").interactive.action.parameters.order.status).toBe("completed");
 });
});
