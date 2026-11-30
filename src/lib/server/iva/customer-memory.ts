import "server-only";
import {createSupabaseAdmin} from "@/lib/server/supabase-admin";
import {normalizeCustomerText} from "./customer-entry";
import {todayBR} from "@/lib/server/public-seo-agendas";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const memoryWindow=7*86400000;
export function firstName(value:string){
 return value.trim().split(/\s+/)[0]?.replace(/[^\p{L}\p{M}'’-]/gu,"").slice(0,32)||"";
}
export function isSocialGreeting(text:string){
 const t=normalizeCustomerText(text).replace(/[^\p{L}\s]/gu," ").replace(/\s+/g," ").trim();
 return /^(?:voltei|estou de volta|to de volta|de volta)[.!? ]*$/.test(t)||/^(?:(?:oi+|ola+|opa+|e ai|eae|oie+|iae|salve|fala|bom dia|boa tarde|boa noite)(?:\s+(?:nivi|iva|ia|voltei|de volta|estou de volta|to de volta|cheguei|tudo bem|como vai|beleza|blz|joia|td bem|bom dia|boa tarde|boa noite))*)$/.test(t);
}
export function safeCommercialMemory(ctx:Record<string,unknown>){
 const out:Record<string,unknown>={};
 if(ctx.customerGreeted===true)out.customerGreeted=true;
 if(typeof ctx.activeTrailId==="string"&&uuid.test(ctx.activeTrailId))out.activeTrailId=ctx.activeTrailId;
 if(typeof ctx.pendingAction==="string"&&["choose_trail","trail_details","meta_quantity","participant_count","quote_count","quote_ready","choose_purchase_trail","resume_offer"].includes(ctx.pendingAction))out.pendingAction=ctx.pendingAction;
 if(typeof ctx.lastPurchaseAt==="number"&&Date.now()-ctx.lastPurchaseAt<memoryWindow&&typeof ctx.lastPurchaseTrailId==="string"&&uuid.test(ctx.lastPurchaseTrailId))out.lastPurchaseTrailId=ctx.lastPurchaseTrailId;
 if(typeof ctx.lastPurchaseAt==="number"&&Date.now()-ctx.lastPurchaseAt<memoryWindow)out.lastPurchaseAt=ctx.lastPurchaseAt;
 if(typeof ctx.participantCount==="number"&&Number.isSafeInteger(ctx.participantCount)&&ctx.participantCount>=1&&ctx.participantCount<=20)out.participantCount=ctx.participantCount;
 if(Array.isArray(ctx.offeredAgendaIds))out.offeredAgendaIds=ctx.offeredAgendaIds.filter((x):x is string=>typeof x==="string"&&uuid.test(x)).slice(0,10);
 if(typeof ctx.salesProfile==="string"&&["beginner","challenge","short","moderate"].includes(ctx.salesProfile))out.salesProfile=ctx.salesProfile;
 return out;
}
export async function previousCommercialMemory(channel:string,actor:string,currentId:string){
 const {data,error}=await createSupabaseAdmin().from("whatsapp_conversations").select("context,last_message_at,close_reason").eq("channel",channel).eq("participant_jid",actor).neq("id",currentId).gte("last_message_at",new Date(Date.now()-memoryWindow).toISOString()).order("last_message_at",{ascending:false}).limit(1).maybeSingle();
 if(error||!data||data.close_reason==="cliente_encerrou")return {};
 return safeCommercialMemory((data.context||{}) as Record<string,unknown>);
}
export async function recognizeContact(from:string){
 try{
  const normalize=(v:string)=>{let n=String(v||"").replace(/\D/g,"");if(n.length===10||n.length===11)n="55"+n;if(/^55\d{10}$/.test(n))n=n.slice(0,4)+"9"+n.slice(4);return n;};
  const db=createSupabaseAdmin();
  const {data,error}=await db.rpc("find_client_by_phone_suffix",{p_phone:normalize(from)});
  if(error||!Array.isArray(data)||data.length!==1)return null;
  const {data:c,error:ce}=await db.from("clients").select("phone,full_name").eq("id",data[0].id).maybeSingle();
  if(ce||!c||normalize(c.phone)!==normalize(from))return null;
  // Recognize the contact but do not disclose purchase history or account existence.
  return {firstName:firstName(String(c.full_name||""))};
 }catch{return null;}
}
export async function lastVerifiedPastAdventure(clientId:string){
 // A paid reservation is not proof of attendance; ask how it went rather
 // than stating that the participant attended.
 const {data,error}=await createSupabaseAdmin().from("reservas").select("agendas!inner(title,date)").eq("client_id",clientId).eq("status_pagamento","pago").lt("agendas.date",todayBR()).order("date",{referencedTable:"agendas",ascending:false}).limit(50);
 if(error)return null;
 const rows=(data||[]).flatMap(r=>Array.isArray(r.agendas)?r.agendas:[r.agendas]).filter(a=>a&&typeof a.title==="string"&&typeof a.date==="string"&&a.date<todayBR()&&!/^(?:teste|test|demo|homologa)/i.test(a.title.trim()));
 rows.sort((a,b)=>String(b.date).localeCompare(String(a.date)));
 return rows[0]?.title?.slice(0,120)||null;
}
export function conversationalGreeting(input:{name:string;returning:boolean;known:boolean;lastTrail?:string|null;activeTrail?:string|null;pending?:unknown}){
 const hello="Oi"+(input.name?", "+input.name:"")+"!";
 if(input.returning&&input.activeTrail){
  if(["meta_quantity","quote_count","participant_count"].includes(String(input.pending)))return hello+" Que bom que voltou! 🧡 Estávamos falando de "+input.activeTrail+". Quantas pessoas vão nessa aventura?";
  return hello+" Que bom que voltou! 🧡 Quer continuar falando de "+input.activeTrail+" ou prefere outra aventura?";
 }
 if(input.lastTrail)return hello+" Que bom falar com você novamente! 🧡 Como foi a aventura de "+input.lastTrail+"? Em que posso te ajudar hoje?";
 if(input.returning||input.known)return hello+" Que bom falar com você! 🧡 Em que posso te ajudar hoje?";
 return hello+" Tudo bem? Sou a Nivi, do Mais Trilha. 🧡 Em que posso te ajudar hoje?";
}
