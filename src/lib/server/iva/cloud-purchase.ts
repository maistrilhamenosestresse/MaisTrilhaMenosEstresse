import "server-only";
import { checkoutMaintenanceEnabled } from "@/lib/checkout-maintenance";
import { createHash } from "node:crypto";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
import { encryptAssistantContent, decryptAssistantContent } from "@/lib/server/assistant-crypto";
import { updateWhatsAppConversationContext } from "@/lib/server/whatsapp-conversations";
import { buildPaymentLinkOrder, type CommerceItem } from "@/lib/server/iva/commerce/whatsapp-contract";

const table="nivi_meta_purchase_test";
const hash=(s:string)=>createHash("sha256").update(s).digest("hex");
function normalize(value:string){
 let digits=value.replace(/\D/g,"");
 if(digits.length===10||digits.length===11)digits="55"+digits;
 if(/^55\d{10}$/.test(digits))digits=digits.slice(0,4)+"9"+digits.slice(4);
 return digits;
}
export function cloudPurchaseTarget(phone:string){
 const test=process.env.NIVI_META_TEST_RECIPIENT;
 return process.env.NIVI_META_INBOX_ENABLED==="true"&&/^55\d{11}$/.test(normalize(phone))&&(process.env.NIVI_META_PUBLIC_ENABLED==="true"||Boolean(test&&normalize(phone)===normalize(test)));
}
type Purchase={paymentId:string;phone:string;text:string};
export async function enqueueCloudPurchase(p:Purchase){
 if(!cloudPurchaseTarget(p.phone))return false;
 if(!p.paymentId||!p.text.trim())throw new Error("purchase_notification_invalid");
 const ciphertext=encryptAssistantContent(JSON.stringify({phone:normalize(p.phone),text:p.text.slice(0,4096)}));
 if(!ciphertext)throw new Error("purchase_notification_encryption");
 const db=createSupabaseAdmin();
 const {error}=await db.from(table).upsert({event_key:hash("purchase:"+p.paymentId),sender_key:hash(normalize(p.phone)),ciphertext},{onConflict:"event_key",ignoreDuplicates:true});
 if(error)throw new Error("purchase_notification_store");
 await drainCloudPurchases(p.phone);
 return true;
}
export async function drainCloudPurchases(phone:string){
 if(!cloudPurchaseTarget(phone))return;
 const normalized=normalize(phone),db=createSupabaseAdmin(),sender=hash(normalized);
 // Only send within a real, recent inbound service window. Do not turn billing
 // configuration into permission to initiate an unapproved template message.
 const {data:inbound,error:windowError}=await db.from("nivi_meta_inbox_test").select("ciphertext").eq("sender_key",sender).gte("received_at",new Date(Date.now()-86400000).toISOString()).order("received_at",{ascending:false}).limit(1).maybeSingle();
 if(windowError)throw new Error("purchase_window_lookup");
 if(!inbound)return;
 const incoming=JSON.parse(decryptAssistantContent(inbound.ciphertext)) as {from?:string;timestamp?:number};
 if(!incoming.from||normalize(incoming.from)!==normalized||!incoming.timestamp||incoming.timestamp<=Date.now()-86400000)return;
 const {data:pending,error:pendingError}=await db.from(table).select("event_key,ciphertext").eq("sender_key",sender).eq("state","pending").order("created_at").limit(3);
 if(pendingError)throw new Error("purchase_notification_lookup");
 for(const row of pending||[]){
  const {data:claimed,error:claimError}=await db.from(table).update({state:"processing",claimed_at:new Date().toISOString()}).eq("event_key",row.event_key).eq("state","pending").select("event_key").maybeSingle();
  if(claimError)throw new Error("purchase_notification_claim");
  if(!claimed)continue;
  let state="rejected",code:string|null=null,providerId:string|null=null;
  try{
   const payload=JSON.parse(decryptAssistantContent(row.ciphertext)) as {phone:string;text:string};
   if(normalize(payload.phone)!==normalized||!payload.text)throw new Error("recipient_mismatch");
   const version=process.env.NIVI_META_GRAPH_VERSION||"v27.0",id=process.env.NIVI_META_PHONE_NUMBER_ID,token=process.env.NIVI_META_ACCESS_TOKEN;
   if(!/^v\d{1,2}\.\d+$/.test(version)||!id||!/^\d+$/.test(id)||!token)throw new Error("meta_configuration");
   const res=await fetch("https://graph.facebook.com/"+version+"/"+id+"/messages",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({messaging_product:"whatsapp",recipient_type:"individual",to:incoming.from,type:"text",text:{preview_url:false,body:payload.text}}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000)});
   const data=await res.json().catch(()=>null) as {messages?:{id?:string}[];error?:{code?:number}}|null;
   if(res.ok&&data?.messages?.[0]?.id){state="accepted";providerId=data.messages[0].id;}
   else if(res.ok||res.status>=500||res.status===429){state="uncertain";code="meta_"+String(data?.error?.code||res.status);}
   else {state="rejected";code="meta_"+String(data?.error?.code||res.status);}
  }catch{state="uncertain";code="transport_or_processing";}
  const {error}=await db.from(table).update({state,delivery_code:code,provider_message_id:providerId,processed_at:new Date().toISOString()}).eq("event_key",row.event_key).eq("state","processing");
  if(error)throw new Error("purchase_notification_finish");
  if(state==="accepted"){const actor=incoming.from+"@s.whatsapp.net";const {data:conversation}=await db.from("whatsapp_conversations").select("id").eq("channel","meta-test:"+actor).eq("participant_jid",actor).eq("status","open").order("last_message_at",{ascending:false}).limit(1).maybeSingle();if(conversation?.id)await updateWhatsAppConversationContext(conversation.id,{awaitingMoreHelp:true});}
 }
}
export async function updateCloudPurchaseStatus(id:string,status:string,code:string|null){
 const {error}=await createSupabaseAdmin().from(table).update({delivery_status:status,delivery_code:code}).eq("provider_message_id",id);
 if(error)throw new Error("purchase_notification_status");
}
export async function recoverPaidCloudPurchase(checkoutId:string){
 if(!/^[a-f0-9-]{36}$/i.test(checkoutId))throw new Error("checkout_invalid");
 const db=createSupabaseAdmin();
 const {data:c,error}=await db.from("infinitepay_checkouts").select("id,status,reference,transaction_nsu,paid_amount_cents,client_id,capture_method").eq("id",checkoutId).eq("status","paid").maybeSingle();
 if(error||!c?.transaction_nsu||!c.reference?.startsWith("TRILHA:")||!c.client_id||!Number.isSafeInteger(Number(c.paid_amount_cents))||Number(c.paid_amount_cents)<=0)throw new Error("checkout_not_confirmed");
 const {data:buyer,error:be}=await db.from("clients").select("id,phone,full_name").eq("id",c.client_id).maybeSingle();
 if(be||!buyer?.phone||!cloudPurchaseTarget(buyer.phone))throw new Error("buyer_not_authorized");
 const {data:rows,error:re}=await db.from("reservas").select("id,client_id,status_pagamento,agendas(title,date)").eq("checkout_batch_id",c.reference.slice(7));
 if(re||!rows?.length||!rows.some(r=>r.client_id===buyer.id)||rows.some(r=>r.status_pagamento!=="pago"))throw new Error("reservations_not_confirmed");
 const adventures=[...new Set(rows.flatMap(r=>{const a=Array.isArray(r.agendas)?r.agendas[0]:r.agendas;return a?.title?[String(a.title)+" — "+String(a.date).slice(0,10).split("-").reverse().join("/")]:[];}))];
 const money=(Number(c.paid_amount_cents)/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
 const message=["🎉 *Pagamento confirmado!*","Oi, "+String(buyer.full_name||"aventureiro").split(" ")[0]+"! Aqui é a Nivi. 🧡","Sua reserva está confirmada no nosso sistema.",...adventures.map(a=>"🥾 "+a),"🎟️ Vagas: "+rows.length,"💰 Total pago: "+money,"💳 Pagamento: "+(c.capture_method==="pix"?"Pix":"Cartão"),"Obrigada por escolher o Mais Trilha Menos Estresse! Posso te ajudar em mais alguma coisa?"].join("\n\n");
 await enqueueCloudPurchase({paymentId:c.transaction_nsu,phone:buyer.phone,text:message});
 const {data:receipt,error:receiptError}=await db.from(table).select("state,delivery_status,delivery_code").eq("event_key",hash("purchase:"+c.transaction_nsu)).maybeSingle();
 if(receiptError)throw new Error("receipt_lookup");
 return receipt;
}

// Called only after an authenticated site checkout explicitly requests WhatsApp.
// Never creates a second charge, and never sends a pending order outside the service window.
export async function sendCloudCheckoutCard(input:{phone:string;orderNsu:string;clientId:string;items:CommerceItem[]}){
 if(checkoutMaintenanceEnabled()||!cloudPurchaseTarget(input.phone))return "not_eligible";
 const db=createSupabaseAdmin(),sender=hash(normalize(input.phone));
 const {data:c,error}=await db.from("infinitepay_checkouts").select("id,status,client_id,checkout_url,expected_amount_cents").eq("order_nsu",input.orderNsu).eq("client_id",input.clientId).eq("status","pending").maybeSingle();
 if(error||!c?.checkout_url)return "not_eligible";
 const {data:inbound,error:we}=await db.from("nivi_meta_inbox_test").select("ciphertext").eq("sender_key",sender).gte("received_at",new Date(Date.now()-86400000).toISOString()).order("received_at",{ascending:false}).limit(1).maybeSingle();
 if(we||!inbound)return "no_service_window";
 const m=JSON.parse(decryptAssistantContent(inbound.ciphertext)) as {from?:string;timestamp?:number};
 if(!m.from||normalize(m.from)!==normalize(input.phone)||!m.timestamp||m.timestamp<=Date.now()-86400000)return "no_service_window";
 const body=buildPaymentLinkOrder(m.from,input.orderNsu,input.items,c.checkout_url,Number(c.expected_amount_cents));
 const eventKey=hash("order-card:"+input.orderNsu);
 const ciphertext=encryptAssistantContent(JSON.stringify({kind:"order_card",body}));
 if(!ciphertext)return "not_eligible";
 const {data:claim,error:ce}=await db.from(table).upsert({event_key:eventKey,sender_key:sender,ciphertext,state:"processing",claimed_at:new Date().toISOString()},{onConflict:"event_key",ignoreDuplicates:true}).select("event_key").maybeSingle();
 if(ce)throw new Error("order_card_claim");
 if(!claim)return "already_requested";
 let state="uncertain",code:string|null=null,providerId:string|null=null;
 try{
  const version=process.env.NIVI_META_GRAPH_VERSION||"v27.0",id=process.env.NIVI_META_PHONE_NUMBER_ID,token=process.env.NIVI_META_ACCESS_TOKEN;
  if(!token||!id||!/^\d+$/.test(id)||!/^v\d{1,2}\.\d+$/.test(version))throw Error("meta_configuration");
  const send=async(payload:unknown)=>{
   const r=await fetch("https://graph.facebook.com/"+version+"/"+id+"/messages",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(payload),signal:AbortSignal.timeout(12000),cache:"no-store",redirect:"error"});
   const d=await r.json().catch(()=>null) as {messages?:{id?:string}[];error?:{code?:number}}|null;
   return {r,d};
  };
  let {r,d}=await send(body);
  if(!r.ok&&r.status<500&&r.status!==429){
   // A definitive rejection permits a CTA fallback to the SAME provider checkout.
   ({r,d}=await send({messaging_product:"whatsapp",recipient_type:"individual",to:m.from,type:"interactive",interactive:{type:"cta_url",body:{text:"🧾 Sua reserva está pronta para pagamento. Valor base: "+(Number(c.expected_amount_cents)/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})+". Confira as condições na InfinitePay."},action:{name:"cta_url",parameters:{display_text:"Pagar reserva",url:c.checkout_url}}}}));
  }
  if(r.ok&&d?.messages?.[0]?.id){state="accepted";providerId=d.messages[0].id;}
  else{state=r.ok||r.status>=500||r.status===429?"uncertain":"rejected";code="meta_"+String(d?.error?.code||r.status);}
 }catch{code="order_card_transport";}
 const {error:fe}=await db.from(table).update({state,provider_message_id:providerId,delivery_code:code,processed_at:new Date().toISOString()}).eq("event_key",eventKey).eq("state","processing");
 if(fe)throw Error("order_card_finish");
 return state;
}

export async function cloudBookingReceiptPhone(batchId:string,clientId:string):Promise<string|null>{
 if(process.env.NIVI_META_DIRECT_CHECKOUT_ENABLED!=="true"||!batchId||!clientId)return null;
 const {data,error}=await createSupabaseAdmin().from("nivi_meta_booking_receipts_test").select("ciphertext").eq("batch_id",batchId).eq("client_id",clientId).maybeSingle();
 if(error)throw Error("booking_receipt_lookup");
 if(!data)return null;
 const target=JSON.parse(decryptAssistantContent(data.ciphertext)) as {phone:string;clientId:string};
 if(target.clientId!==clientId||!cloudPurchaseTarget(target.phone))throw Error("booking_receipt_invalid");
 return target.phone;
}
