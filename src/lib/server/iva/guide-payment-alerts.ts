import "server-only";
import {createHash} from "node:crypto";
import {createSupabaseAdmin} from "@/lib/server/supabase-admin";
import {encryptAssistantContent,decryptAssistantContent} from "@/lib/server/assistant-crypto";
import {cleanParam} from "@/lib/server/nivi-templates/catalog";

const recipients=["5531972479895","5531998793939"] as const;
const table="nivi_guide_payment_alerts_test";
const hash=(x:string)=>createHash("sha256").update(x).digest("hex");
const normalize=(x:string)=>{const d=x.replace(/\D/g,"");return /^55\d{10}$/.test(d)?d.slice(0,4)+"9"+d.slice(4):d;};
const money=(c:number)=>(c/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
type Alert={kind:"trail"|"recurring";id:string;client:string;description:string;quantity:string;baseCents:number;chargedCents:number;method:string;paidAt:string;installments?:number};
function fields(p:Alert){return [p.client.slice(0,100),new Date(p.paidAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}),(p.kind==="trail"?"Compra de trilha: ":"Pagamento de boleto: ")+p.description.slice(0,150),p.quantity,money(p.chargedCents),p.method,p.installments&&p.installments>1?p.installments+"x":"À vista"];}
const GUIDE_TEMPLATE="nivi_guia_pagamento_confirmado";
function guideFields(p:Alert){return ["Guia",cleanParam((p.kind==="trail"?"":"Boleto: ")+p.description,200)||"Mais Trilha"];}
function message(p:Alert){const a=fields(p);return ["✅ *"+(p.kind==="trail"?"Compra de trilha confirmada":"Pagamento de boleto confirmado")+"*","👤 Cliente: "+a[0],"📅 Data/hora: "+a[1],"🎒 "+a[2],"Quantidade: "+a[3],"💰 Valor da venda/parcela: "+money(p.baseCents),"💳 Total pago: "+a[4],"Forma: "+a[5]+" · "+a[6],"Nivi — Mais Trilha Menos Estresse"].join("\n");}
export async function enqueueGuidePaymentAlert(p:Alert){
 if(!p.id||!p.client||!Number.isSafeInteger(p.baseCents)||!Number.isSafeInteger(p.chargedCents)||p.baseCents<0||p.chargedCents<p.baseCents)throw Error("invalid guide payment");
 const db=createSupabaseAdmin();
 const rows=recipients.map(phone=>({event_key:hash(p.kind+":"+p.id+":"+phone),recipient_key:hash(phone),ciphertext:encryptAssistantContent(JSON.stringify({phone,p})),state:"pending"}));
 if(rows.some(r=>!r.ciphertext))throw Error("guide payment encryption");
 const {error}=await db.from(table).upsert(rows,{onConflict:"event_key",ignoreDuplicates:true});if(error)throw error;
 await Promise.allSettled(recipients.map(phone=>drainGuidePaymentAlerts(phone)));
}
export async function drainGuidePaymentAlerts(phone?:string){
 if(process.env.NIVI_META_INBOX_ENABLED!=="true")return;
 const targets=phone?recipients.filter(x=>x===normalize(phone)):recipients;
 const db=createSupabaseAdmin(),version=process.env.NIVI_META_GRAPH_VERSION||"v27.0",id=process.env.NIVI_META_PHONE_NUMBER_ID,token=process.env.NIVI_META_ACCESS_TOKEN;
 if(!id||!token||!/^\d+$/.test(id)||!/^v\d{1,2}\.\d+$/.test(version))return;
 for(const target of targets){
  const {data:inbound,error:ie}=await db.from("nivi_meta_inbox_test").select("ciphertext").eq("sender_key",hash(target)).gte("received_at",new Date(Date.now()-86400000).toISOString()).order("received_at",{ascending:false}).limit(1).maybeSingle();
  if(ie)throw ie;
  let windowOpen=false;
  if(inbound){try{const m=JSON.parse(decryptAssistantContent(inbound.ciphertext)) as {from?:string;timestamp?:number};windowOpen=!!m.from&&normalize(m.from)===target&&typeof m.timestamp==="number"&&m.timestamp>Date.now()-86400000;}catch{}}
  // Sem modelo próprio configurado, usa o aprovado nivi_guia_pagamento_confirmado (2 campos).
  const template=process.env.NIVI_META_GUIDE_SALE_TEMPLATE?.trim()||(process.env.NIVI_TEMPLATES_ENABLED==="true"?GUIDE_TEMPLATE:undefined);
  if(!windowOpen&&(!template||! /^[a-z0-9_]+$/.test(template)))continue;
  const {data:rows,error:re}=await db.from(table).select("event_key,ciphertext").eq("recipient_key",hash(target)).eq("state","pending").order("created_at").limit(5);if(re)throw re;
  for(const row of rows||[]){
   const {data:claim,error:ce}=await db.from(table).update({state:"processing"}).eq("event_key",row.event_key).eq("state","pending").select("event_key").maybeSingle();if(ce)throw ce;if(!claim)continue;
   let state="uncertain",providerId:string|null=null;
   try{
    const {phone,p}=JSON.parse(decryptAssistantContent(row.ciphertext)) as {phone:string;p:Alert};if(phone!==target)throw Error("recipient mismatch");
    const body=windowOpen?{type:"text",text:{preview_url:false,body:message(p)}}:{type:"template",template:{name:template,language:{code:"pt_BR"},components:[{type:"body",parameters:(template===GUIDE_TEMPLATE?guideFields(p):fields(p)).map(text=>({type:"text",text}))}]}};
    const r=await fetch("https://graph.facebook.com/"+version+"/"+id+"/messages",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({messaging_product:"whatsapp",recipient_type:"individual",to:target,...body}),signal:AbortSignal.timeout(10000),redirect:"error"});
    const j=await r.json().catch(()=>null);
    providerId=j?.messages?.[0]?.id||null;state=r.ok&&providerId?"accepted":r.ok||r.status>=500||r.status===429?"uncertain":"rejected";
   }catch{}
   const {error}=await db.from(table).update({state,provider_message_id:providerId,processed_at:new Date().toISOString()}).eq("event_key",row.event_key).eq("state","processing");if(error)throw error;
  }
 }
}
export async function notifyRecurringGuidePayment(orderId:string,manual=false){
 const db=createSupabaseAdmin();
 const {data:o,error}=manual?await db.from("nivi_recurring_installments_test").select("id,plan_id,amount_cents,paid_at,number,status,manual_method").eq("id",orderId).eq("status","paid").maybeSingle():await db.from("nivi_recurring_orders_test").select("id,plan_id,amount_cents,paid_at,paid_amount_cents,capture_method,installments,state").eq("id",orderId).eq("state","paid").maybeSingle();
 if(error)throw error;if(!o?.paid_at)return;
 const {data:p,error:pe}=await db.from("nivi_recurring_plans_test").select("title,client_id,installment_count").eq("id",o.plan_id).maybeSingle();if(pe||!p)throw Error("plan not found");
 const {data:c,error:ce}=await db.from("clients").select("full_name").eq("id",p.client_id).maybeSingle();if(ce||!c)throw Error("client not found");
 const {data:items,error:ie}=await db.from("nivi_recurring_installments_test").select("number").eq(manual?"id":"order_id",orderId).eq("status","paid").order("number");if(ie||!items?.length)throw Error("installments not found");
 const row=o as typeof o & {paid_amount_cents?:number;capture_method?:string;installments?:number};
 await enqueueGuidePaymentAlert({kind:"recurring",id:(manual?"manual:":"")+orderId,client:c.full_name,description:p.title+" · "+items.map(i=>i.number+"/"+p.installment_count).join(", "),quantity:items.length+" parcela(s)",baseCents:Number(o.amount_cents),chargedCents:Number(row.paid_amount_cents??o.amount_cents),method:manual?((o as {manual_method?:string}).manual_method==="credit_card"?"Cartão":(o as {manual_method?:string}).manual_method==="other"?"Outro":"Pix")+" (baixa manual)":row.capture_method==="pix"?"Pix":"Cartão",installments:row.installments,paidAt:o.paid_at});
}
