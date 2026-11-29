import "server-only";
import {createHash} from "node:crypto";
import nodemailer from "nodemailer";
import {createSupabaseAdmin} from "@/lib/server/supabase-admin";
import {requireServerEnv,getAdminEmails} from "@/lib/server/env";
const hash=(x:string)=>createHash("sha256").update(x).digest("hex");
const normalize=(x:string)=>/^55\d{10}$/.test(x)?x.slice(0,4)+"9"+x.slice(4):x;
const enabled=()=>process.env.NIVI_META_INBOX_ENABLED==="true";
const guidePhone="5531998793939";
export async function recordNiviSalesEvent(input:{id:string;from:string;kind:string;agendaId?:string;profile?:string;orderNsu?:string;outcome?:string}){
 if(!enabled())return;
 const {error}=await createSupabaseAdmin().from("nivi_sales_events_test").upsert({event_key:hash(input.kind+":"+input.id),sender_key:hash(normalize(input.from)),kind:input.kind,agenda_id:input.agendaId||null,profile:input.profile||null,order_nsu:input.orderNsu||null,outcome:input.outcome||null},{onConflict:"event_key",ignoreDuplicates:true});
 if(error)throw Error("sales_event_write");
}
async function guideEmail(){
 const db=createSupabaseAdmin();
 const {data:matches,error}=await db.rpc("find_client_by_phone_suffix",{p_phone:guidePhone});
 if(error||!Array.isArray(matches)||matches.length!==1)return null;
 const {data:c,error:ce}=await db.from("clients").select("phone,email,auth_user_id").eq("id",matches[0].id).maybeSingle();
 if(ce||!c?.email||!c.auth_user_id)return null;
 let phone=String(c.phone).replace(/\D/g,"");if(phone.length===10||phone.length===11)phone="55"+phone;
 if(normalize(phone)!==guidePhone)return null;
 const {data:{user},error:ue}=await db.auth.admin.getUserById(c.auth_user_id);
 return !ue&&user?.email_confirmed_at&&user.email?.toLowerCase()===String(c.email).trim().toLowerCase()?user.email:null;
}
async function mail(to:string[],subject:string,body:string){
 const user=requireServerEnv("GMAIL_USER"),pass=requireServerEnv("GMAIL_APP_PASSWORD").replace(/\s/g,"");
 const t=nodemailer.createTransport({host:"smtp.gmail.com",port:465,secure:true,auth:{user,pass},connectionTimeout:7000,greetingTimeout:7000,socketTimeout:10000});
 try{const r=await t.sendMail({from:"Mais Trilha Menos Estresse <"+user+">",to,subject,text:body});if(!r.accepted.length||r.rejected.length)throw Error("mail_not_accepted");}finally{t.close();}
}
async function claim(key:string,kind:string,summary:Record<string,unknown>){
 const {data,error}=await createSupabaseAdmin().from("nivi_sales_reports_test").upsert({report_key:key,kind,summary,state:"processing"},{onConflict:"report_key",ignoreDuplicates:true}).select("report_key").maybeSingle();
 if(error)throw Error("report_claim");return Boolean(data);
}
async function finish(key:string,state:string,channel:string){const {error}=await createSupabaseAdmin().from("nivi_sales_reports_test").update({state,channel,finished_at:new Date().toISOString()}).eq("report_key",key);if(error)throw Error("report_finish");}
export async function notifyNiviPaidSale(orderNsu:string){
 if(!enabled())return;
 const db=createSupabaseAdmin();
 const {data:c,error}=await db.from("infinitepay_checkouts").select("order_nsu,reference,client_id,status,paid_at,paid_amount_cents,capture_method,installments").eq("order_nsu",orderNsu).eq("status","paid").maybeSingle();
 if(error||!c||!String(c.reference).startsWith("TRILHA:")||!c.paid_at)return;
 const {data:buyer,error:be}=await db.from("clients").select("full_name").eq("id",c.client_id).maybeSingle();
 const {data:rows,error:re}=await db.from("reservas").select("id,status_pagamento,agendas(title)").eq("checkout_batch_id",String(c.reference).slice(7));
 if(be||re||!buyer||!rows?.length||rows.some(r=>r.status_pagamento!=="pago"))return;
 const titles=[...new Set(rows.flatMap(r=>{const a=Array.isArray(r.agendas)?r.agendas[0]:r.agendas;return a?.title?[String(a.title)]:[]}))];
 if(!titles.length)return;
 const method=c.capture_method==="pix"?"Pix":c.capture_method==="credit_card"||c.capture_method==="card"?"Cartão de crédito":String(c.capture_method||"Não informado");
 const parts=Number(c.installments);const installment=method==="Pix"?"À vista":Number.isInteger(parts)&&parts>=1?parts+"x":"Não informado";
 const time=new Date(c.paid_at).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"});
 const amount=(Number(c.paid_amount_cents)/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
 const body=["Venda concluída — Nivi", "Cliente: "+buyer.full_name,"Data/hora: "+time,"Compra: "+titles.join(", "),"Vagas: "+rows.length,"Total pago: "+amount,"Pagamento: "+method+" • "+installment].join("\n");
 const recipient=await guideEmail();const template=process.env.NIVI_META_GUIDE_SALE_TEMPLATE;
 if(!recipient&&!template)return;
 const key="sale:"+hash(orderNsu);
 // Store only aggregate/operational details, never buyer name or contact.
 if(!await claim(key,"sale",{order:hash(orderNsu),quantity:rows.length,method,installments:parts,paid_at:c.paid_at}))return;
 let channel="email";
 try{
  if(template&&/^[a-z0-9_]+$/.test(template)){
   const id=process.env.NIVI_META_PHONE_NUMBER_ID,token=process.env.NIVI_META_ACCESS_TOKEN,version=process.env.NIVI_META_GRAPH_VERSION||"v27.0";
   if(id&&token){
    channel="whatsapp";
    const values=[String(buyer.full_name).slice(0,100),time,titles.join(", ").slice(0,200),String(rows.length),amount,method,installment];
    const r=await fetch("https://graph.facebook.com/"+version+"/"+id+"/messages",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({messaging_product:"whatsapp",to:guidePhone,type:"template",template:{name:template,language:{code:"pt_BR"},components:[{type:"body",parameters:values.map(text=>({type:"text",text}))}]}}),signal:AbortSignal.timeout(10000),redirect:"error"});
    if(r.ok){const j=await r.json();if(j.messages?.[0]?.id){await finish(key,"accepted",channel);return;}throw Error("template_receipt_missing");}
    if(r.status>=500||r.status===429)throw Error("template_uncertain");
   }
  }
  channel="email";
  if(!recipient){await finish(key,"rejected",channel);return;}
  await mail([recipient],"Venda concluída | Mais Trilha",body);
  await finish(key,"accepted",channel);
 }catch{await finish(key,"uncertain",channel);console.warn("[Nivi sales] guide notification not confirmed");}
}
export async function createWeeklyNiviReport(){
 if(!enabled())return {skipped:"disabled"};
 const db=createSupabaseAdmin();
 // Previous complete Monday-Sunday week, Brasilia time (UTC-03).
 const local=new Date(Date.now()-3*3600000);const monday=new Date(Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate()-((local.getUTCDay()+6)%7),3));
 const end=monday.toISOString(),start=new Date(monday.getTime()-7*86400000).toISOString();
 const {data,error}=await db.rpc("nivi_sales_weekly_test",{p_start:start,p_end:end});
 if(error)throw Error("weekly_report_query");
 const metrics=data as {contacts:number;messages:number;responses:number;handoffs:number;unresolved:number;booking_starts:number;orders:number;paid_orders:number;paid_cents:number;profiles:Record<string,number>;trails:Array<{title:string;interests:number}>;referrals:number;referral_points:number};
 const key="week:"+start;
 const guide=await guideEmail();const recipients=[...new Set([...getAdminEmails(),...(guide?[guide]:[])])];
 if(!recipients.length)return {skipped:"recipient_missing"};
 if(!await claim(key,"weekly",metrics))return {skipped:"already_generated"};
 const lines=["Relatório semanal — Nivi","Período: "+start.slice(0,10)+" a "+new Date(monday.getTime()-86400000).toISOString().slice(0,10),"Contatos únicos: "+metrics.contacts,"Mensagens recebidas: "+metrics.messages,"Respostas aceitas pela Meta: "+metrics.responses,"Encaminhamentos aos guias: "+metrics.handoffs,"Consultas sem resposta segura: "+metrics.unresolved,"Reservas iniciadas: "+metrics.booking_starts,"Cobranças criadas: "+metrics.orders,"Cobranças da semana confirmadas até a emissão: "+metrics.paid_orders,"Total pago: "+(metrics.paid_cents/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"}),"Perfis: "+JSON.stringify(metrics.profiles),"Trilhas mais procuradas:",...metrics.trails.map(x=>"- "+x.title+": "+x.interests),"Indicações confirmadas: "+metrics.referrals,"Pontos por indicação: "+metrics.referral_points,"Observação: métricas do ambiente de testes; não incluem contatos anteriores à ativação."];
 try{await mail(recipients,"Relatório semanal Nivi | "+start.slice(0,10),lines.join("\n"));await finish(key,"accepted","email");return {ok:true,metrics};}catch{await finish(key,"uncertain","email");return {ok:false,reason:"delivery_unconfirmed"};}
}
