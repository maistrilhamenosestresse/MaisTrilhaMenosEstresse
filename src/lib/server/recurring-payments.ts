import "server-only";
import { checkoutMaintenanceEnabled, CHECKOUT_MAINTENANCE_MESSAGE } from "@/lib/checkout-maintenance";

import {createSupabaseAdmin} from "@/lib/server/supabase-admin";
import {createInfinitePayLink,checkInfinitePayPayment} from "@/lib/server/infinitepay";
import {notifyRecurringGuidePayment,enqueueGuidePaymentAlert} from "@/lib/server/iva/guide-payment-alerts";
import {defaultSaleOptions} from "@/lib/infinitepay-sale-options";
export const plansTable="nivi_recurring_plans_test",installmentsTable="nivi_recurring_installments_test",ordersTable="nivi_recurring_orders_test";
export const testBase="https://www.maistrilhasmenosestresse.com";
export const uuid=(x:unknown):x is string=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
export const currency=(n:number)=>(n/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export const today=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo"}).format(new Date());
export const dueLabel=(date:string)=>date.split("-").reverse().join("/");
export function providerLink(value:unknown){
 try{const u=new URL(String(value));return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&(u.hostname==="infinitepay.io"||u.hostname.endsWith(".infinitepay.io")||u.hostname==="infinitepay.com.br"||u.hostname.endsWith(".infinitepay.com.br"))?u.toString():null;}catch{return null;}
}
export async function listPlans(clientId?:string){
 let q=createSupabaseAdmin().from(plansTable).select("id,client_id,title,total_cents,installment_count,first_due,mode,reminders,responsible_guide,created_at,nivi_recurring_installments_test(id,number,due_date,amount_cents,status,order_id,manual_link,manual_receipt,manual_method,paid_at,nivi_recurring_reminders_test(state,notice_day,kind,source),nivi_recurring_orders_test(amount_cents,duplicate_payments,state,cancel_requested_at,checkout_url,capture_method,paid_at,transaction_nsu,paid_amount_cents,installments))").is("archived_at",null).order("created_at",{ascending:false}).limit(100);
 if(clientId)q=q.eq("client_id",clientId);
 const {data,error}=await q;if(error)throw Error("recurring_lookup");return (data||[]).map(p=>({...p,nivi_recurring_installments_test:[...(p.nivi_recurring_installments_test||[])].filter(i=>i.status!=="cancelled").map(i=>{const {nivi_recurring_reminders_test:history,...rest}=i;return {...rest,last_reminder:[...(history||[])].sort((a,b)=>b.notice_day.localeCompare(a.notice_day))[0]||null};}).sort((a,b)=>a.number-b.number)}));
}
export async function createRecurringCharge(clientId:string,planId:string,ids:string[]){
 if(checkoutMaintenanceEnabled())throw Error(CHECKOUT_MAINTENANCE_MESSAGE);
 const db=createSupabaseAdmin();const {data:p,error}=await db.from(plansTable).select("id,title,mode").eq("id",planId).eq("client_id",clientId).maybeSingle();
 if(error||!p)throw Error("Plano não encontrado.");
 if(p.mode==="pix_manual"){
  if(ids.length!==1)throw Error("Para quitar várias parcelas Pix exclusivas, fale com a equipe.");
  const {data:i,error:ie}=await db.from(installmentsTable).select("manual_link,status").eq("id",ids[0]).eq("plan_id",planId).maybeSingle();
  if(ie||!i||i.status!=="open"||!providerLink(i.manual_link))throw Error("A equipe ainda precisa disponibilizar o link Pix desta parcela.");
  return {url:providerLink(i.manual_link)!,manual:true};
 }
 if(!process.env.INFINITEPAY_API_KEY?.trim())throw Error("Checkout automático não configurado.");
 const {data:order,error:oe}=await db.rpc("nivi_claim_recurring_test",{p_client:clientId,p_plan:planId,p_ids:ids});
 if(oe||!order?.id)throw Error("Há uma cobrança em andamento ou a seleção não está mais disponível. Consulte as parcelas individualmente.");
 if(!order.created){
  if(order.state==="pending"&&providerLink(order.url)){
   const {data:existing,error:ee}=await db.from(ordersTable).select("cancel_requested_at,state").eq("id",order.id).eq("client_id",clientId).maybeSingle();
   if(ee||!existing||existing.state!=="pending")throw Error("A cobrança mudou. Consulte suas parcelas.");
   if(existing.cancel_requested_at)throw Error("Cancelamento solicitado. Retome a mesma cobrança pelo menu ou fale com a equipe.");
   return {url:providerLink(order.url)!,manual:false};
  }
  throw Error("Cobrança em processamento ou pendente de conciliação. Fale com a equipe para evitar pagamento duplicado.");
 }
 try{
  const link=await createInfinitePayLink({orderNsu:order.id,redirectUrl:testBase+"/pagamentos/retorno",webhookUrl:testBase+"/api/webhooks/nivi-recurring",items:[{quantity:1,price:order.amount,description:p.title+" — "+ids.length+" parcela(s)"}],saleOptions:{...defaultSaleOptions,assured_installments:0,pix_enabled:true,valid_minutes:30}});
  const {error:ue}=await db.from(ordersTable).update({state:"pending",checkout_url:link.url}).eq("id",order.id).eq("state","creating");if(ue)throw Error("update failed");
  return {url:link.url,manual:false};
 }catch{
  await db.from(ordersTable).update({state:"uncertain"}).eq("id",order.id).eq("state","creating");
  throw Error("Não foi possível confirmar a criação da cobrança. A equipe deve conciliar antes de gerar outra.");
 }
}
export async function setRecurringCancellation(orderId:string,cancel:boolean,identity:{clientId?:string;actorId?:string}){
 if(!uuid(orderId)||(!identity.clientId&&!identity.actorId))throw Error("Cobrança inválida.");
 const {error}=await createSupabaseAdmin().rpc("nivi_recurring_cancel_request_test",{p_order:orderId,p_client:identity.clientId||null,p_actor:identity.actorId||null,p_cancel:cancel});
 if(error)throw Error("Só é possível alterar uma cobrança pendente vinculada ao cadastro.");
}
export async function retryRecurringCharge(orderId:string,identity:{clientId?:string;actorId?:string}){
 if(checkoutMaintenanceEnabled())throw Error(CHECKOUT_MAINTENANCE_MESSAGE);
 if(!uuid(orderId)||(!identity.clientId&&!identity.actorId))throw Error("Cobrança inválida.");
 if(!process.env.INFINITEPAY_API_KEY?.trim())throw Error("Checkout automático não configurado.");
 const db=createSupabaseAdmin();
 const {data:a,error}=await db.rpc("nivi_retry_recurring_test",{p_order:orderId,p_client:identity.clientId||null,p_actor:identity.actorId||null});
 if(error||!a?.id)throw Error("Cobrança indisponível, já paga ou limite de novas tentativas atingido. Consulte o painel.");
 let url:string;
 try{
  const result=await createInfinitePayLink({orderNsu:a.id,redirectUrl:testBase+"/pagamentos/retorno",webhookUrl:testBase+"/api/webhooks/nivi-recurring",items:[{quantity:1,price:a.amount,description:a.title+" — "+a.count+" parcela(s)"}],saleOptions:{...defaultSaleOptions,assured_installments:0,pix_enabled:true,valid_minutes:30}});
  url=providerLink(result.url)||"";
  if(!url)throw Error("invalid link");
 }catch{
  await db.rpc("nivi_finish_recurring_retry_test",{p_attempt:a.id,p_url:null});
  throw Error("Não foi possível confirmar a nova tentativa. Consulte suas parcelas antes de tentar novamente.");
 }
 const {data:active,error:fe}=await db.rpc("nivi_finish_recurring_retry_test",{p_attempt:a.id,p_url:url});
 if(fe||!active)throw Error("O pagamento mudou enquanto o link era gerado. Consulte as parcelas novamente.");
 return {url};
}
export async function verifyRecurringPayment(input:{order:string;transaction:string;slug:string}){
 const db=createSupabaseAdmin();
 const {data:attempt,error:ae}=await db.from("nivi_recurring_attempts_test").select("order_id").eq("id",input.order).maybeSingle();
 if(ae)throw Error("attempt_lookup");
 const canonical=attempt?.order_id||input.order;
 const {data:o,error}=await db.from(ordersTable).select("id,state,transaction_nsu,amount_cents,plan_id,client_id").eq("id",canonical).maybeSingle();
 if(error||!o)throw Error("order_missing");
 if(o.state==="paid"&&o.transaction_nsu===input.transaction){try{await notifyRecurringGuidePayment(canonical);}catch{console.warn("[Nivi] Aviso de boleto não registrado");}return true;}
 const v=await checkInfinitePayPayment({orderNsu:input.order,transactionNsu:input.transaction,slug:input.slug});
 if(!v.success||!v.paid)return false;
 if(v.amount!==o.amount_cents||v.paid_amount<v.amount)throw Error("amount_mismatch");
 const {data:outcome,error:fe}=await db.rpc("nivi_finalize_recurring_attempt_test",{p_order:canonical,p_attempt:input.order,p_tx:input.transaction,p_slug:input.slug,p_method:v.capture_method,p_amount:v.amount,p_paid:v.paid_amount,p_installments:v.installments});
 if(fe)throw Error("finalize_failed");
 try{
  if(outcome==="duplicate_payment"){
   const {data:p}=await db.from(plansTable).select("title").eq("id",o.plan_id).maybeSingle();
   const {data:c}=await db.from("clients").select("full_name").eq("id",o.client_id).maybeSingle();
   if(p&&c)await enqueueGuidePaymentAlert({kind:"recurring",id:"duplicate:"+input.transaction,client:c.full_name,description:"ATENÇÃO: PAGAMENTO DUPLICADO — "+p.title+" — verificar estorno na InfinitePay",quantity:"1 recebimento adicional",baseCents:v.amount,chargedCents:v.paid_amount,method:v.capture_method==="pix"?"Pix":"Cartão",installments:v.installments,paidAt:new Date().toISOString()});
  }else await notifyRecurringGuidePayment(canonical);
 }catch{console.warn("[Nivi] Aviso de boleto não registrado");}
 return true;
}
