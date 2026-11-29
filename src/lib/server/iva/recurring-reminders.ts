import "server-only";
import {createSupabaseAdmin} from "@/lib/server/supabase-admin";
import {currency,dueLabel,today,installmentsTable,plansTable,uuid} from "@/lib/server/recurring-payments";
const table="nivi_recurring_reminders_test";
const clean=(x:unknown,max:number)=>String(x||"").replace(/[\r\n\t]+/g," ").replace(/ +/g," ").trim().slice(0,max);
export function reminderKind(due:string,day:string){return due<day?"overdue":"upcoming";}
export async function sendRecurringReminder(id:string,actorId?:string){
 if(!uuid(id))throw Error("Parcela inválida.");
 const db=createSupabaseAdmin();
 const {data:i,error:ie}=await db.from(installmentsTable).select("id,plan_id,number,due_date,amount_cents,status").eq("id",id).maybeSingle();
 if(ie)throw ie;
 if(!i||i.status!=="open")throw Error("A parcela não está em aberto.");
 const {data:p,error:pe}=await db.from(plansTable).select("id,client_id,title,installment_count,reminders,archived_at").eq("id",i.plan_id).maybeSingle();
 if(pe)throw pe;
 if(!p||p.archived_at||!p.reminders)throw Error("O cliente ainda não autorizou lembretes de pagamento.");
 const {data:c,error:ce}=await db.from("clients").select("phone,full_name").eq("id",p.client_id).maybeSingle();
 if(ce)throw ce;
 let phone=String(c?.phone||"").replace(/\D/g,"");
 if(phone.length===10||phone.length===11)phone="55"+phone;
 if(!/^55\d{10,11}$/.test(phone))throw Error("Cliente sem WhatsApp válido no cadastro.");
 const kind=reminderKind(i.due_date,today());
 const template=(kind==="overdue"?process.env.NIVI_META_OVERDUE_TEMPLATE:process.env.NIVI_META_UPCOMING_TEMPLATE)?.trim();
 const token=process.env.NIVI_META_ACCESS_TOKEN,phoneId=process.env.NIVI_META_PHONE_NUMBER_ID,version=process.env.NIVI_META_GRAPH_VERSION||"v27.0";
 if(!template||! /^[a-z0-9_]+$/.test(template))throw Error("Modelo Meta de "+(kind==="overdue"?"atraso":"vencimento")+" ainda não configurado.");
 if(!token||!phoneId||! /^\d+$/.test(phoneId)||! /^v\d{1,2}\.\d+$/.test(version))throw Error("Integração Meta não configurada.");
 const {data:claim,error:qe}=await db.rpc("nivi_claim_recurring_reminder_test",{p_id:id,p_actor:actorId||null,p_due:i.due_date});
 if(qe)throw qe;
 if(!claim)return {state:"skipped",message:"Parcela alterada ou lembrete já registrado hoje."};
 let state="uncertain",providerId:string|null=null,code:string|null=null;
 try{
  const {data:current,error:re}=await db.from(installmentsTable).select("status,due_date,amount_cents").eq("id",id).maybeSingle();
  const {data:plan,error:rpe}=await db.from(plansTable).select("reminders,archived_at").eq("id",p.id).maybeSingle();
  if(re||rpe){state="skipped";code="recheck_failed";}
  else if(current?.status!=="open"||current.due_date!==i.due_date||current.amount_cents!==i.amount_cents||!plan?.reminders||plan.archived_at){state="skipped";code="installment_changed";}
  else{
   const values=[clean(c?.full_name,80)||"Cliente",clean(p.title,100)+" — parcela "+i.number+"/"+p.installment_count,dueLabel(i.due_date),currency(i.amount_cents)];
   const r=await fetch("https://graph.facebook.com/"+version+"/"+phoneId+"/messages",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({messaging_product:"whatsapp",recipient_type:"individual",to:phone,type:"template",template:{name:template,language:{code:"pt_BR"},components:[{type:"body",parameters:values.map(text=>({type:"text",text}))}]}}),signal:AbortSignal.timeout(6500),redirect:"error"});
   const j=await r.json().catch(()=>null);providerId=j?.messages?.[0]?.id||null;state=r.ok&&providerId?"accepted":r.ok||r.status>=500||r.status===429?"uncertain":"rejected";if(state!=="accepted")code=String(j?.error?.code||r.status).slice(0,80);
  }
 }catch{code="transport_unknown";}
 const {error:ue}=await db.from(table).update({state,provider_id:providerId,error_code:code,finished_at:new Date().toISOString()}).eq("id",claim);
 if(ue)throw ue;
 return {state,message:state==="accepted"?"Notificação aceita pela Meta.":state==="rejected"?"Meta recusou a notificação (código "+code+").":state==="skipped"?"Parcela alterada. Notificação não enviada.":"Envio não confirmado. Confira na Meta antes de tentar novamente."};
}
export async function sendScheduledRecurringReminders(){
 const db=createSupabaseAdmin();
 const {data,error}=await db.rpc("nivi_recurring_reminder_candidates_test",{p_limit:100});if(error)throw error;
 const rows=(data||[]) as {installment_id:string}[];
 const results:Record<string,number>={accepted:0,rejected:0,uncertain:0,skipped:0,blocked:0};
 const start=Date.now();let processed=0;
 for(let index=0;index<rows.length&&Date.now()-start<34000;index+=15){
  await Promise.all(rows.slice(index,index+15).map(async row=>{try{const result=await sendRecurringReminder(row.installment_id);results[result.state]=(results[result.state]||0)+1;}catch{results.blocked++;}finally{processed++;}}));
 }
 return {scheduled:rows.length,processed,remaining:rows.length-processed,...results};
}
