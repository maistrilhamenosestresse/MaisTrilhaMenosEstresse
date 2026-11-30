import "server-only";
import { checkoutMaintenanceEnabled } from "@/lib/checkout-maintenance";
import { createHmac, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import nodemailer from "nodemailer";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
import { encryptAssistantContent, decryptAssistantContent } from "@/lib/server/assistant-crypto";
import { requireServerEnv } from "@/lib/server/env";
import { validateRegistrationInput } from "@/lib/registration-validation";
import { RESPONSIBILITY_CONTRACT_VERSION, INSURANCE_CONTRACT_VERSION } from "@/lib/contracts";
import { executeTrailCheckout } from "@/lib/server/trail-checkout";
import { createRecurringCharge, today, uuid } from "@/lib/server/recurring-payments";
import { sendCloudCheckoutCard, cloudPurchaseTarget } from "./cloud-purchase";
import { normalizeCustomerText, resolveGuideContact, isPublicCatalogQuestion } from "./customer-entry";
import { todayBR, isIndexableAdventure } from "@/lib/server/public-seo-agendas";

import {recordNiviSalesEvent} from "./sales-operations";
import {isSocialGreeting,firstName} from "./customer-memory";
import {asksPreviousPurchase} from "./conversation-intents";
const table="nivi_meta_booking_test";
const website="https://www.maistrilhasmenosestresse.com";
const terms="https://www.maistrilhasmenosestresse.com/termos-de-uso";
type Option={id:string;title:string};
type Reply={text:string;ui?:{kind:"buttons";rows:Option[]}|{kind:"link";title:string;url:string};context?:Record<string,unknown>;restricted?:boolean};
type Booking={id:string;from:string;agendaId:string;quantity:number;amountCents:number;title:string;date:string;stage:"account"|"email"|"otp"|"confirm"|"monthly_select"|"monthly_confirm"|"paid_link";monthlyCount?:number;monthlyDay?:string;monthlyDeadline?:string;monthlyPlanId?:string;monthlyFirstId?:string;clientId?:string;authId?:string;emailProof?:string;otpHash?:string;otpExpires?:number;attempts?:number;verifiedUntil?:number;orderNsu?:string;redirectUrl?:string};
type Client={id:string;auth_user_id:string;email:string;phone:string;full_name:string;accepted_terms_at?:string;signature_url?:string;[key:string]:unknown};
const mac=(s:string)=>createHmac("sha256",requireServerEnv("RATE_LIMIT_SECRET")).update("nivi-customer-booking:v1:"+s).digest("hex");
const senderKey=(from:string)=>mac("sender:"+normalize(from));
function normalize(value:string){let n=String(value||"").replace(/\D/g,"");if(n.length===10||n.length===11)n="55"+n;if(/^55\d{10}$/.test(n))n=n.slice(0,4)+"9"+n.slice(4);return n;}
const dateBR=(d:string)=>d.slice(0,10).split("-").reverse().join("/");
const money=(n:number)=>(n/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const cancel={id:"meta_book_cancel",title:"Cancelar"};
const buttons=(text:string,rows:Option[]):Reply=>({text,ui:{kind:"buttons",rows},restricted:true});
const link=(text:string,title:string,url:string):Reply=>({text,ui:{kind:"link",title,url},restricted:true});
export function directBookingEnabled(from:string){
 return !checkoutMaintenanceEnabled()&&process.env.NIVI_META_DIRECT_CHECKOUT_ENABLED==="true"&&cloudPurchaseTarget(from);
}
async function save(s:Booking){
 const ciphertext=encryptAssistantContent(JSON.stringify(s));if(!ciphertext)throw Error("booking_encryption");
 const {error}=await createSupabaseAdmin().from(table).upsert({sender_key:senderKey(s.from),ciphertext,expires_at:new Date(Date.now()+15*60000).toISOString()},{onConflict:"sender_key"});
 if(error)throw Error("booking_save");
}
async function load(from:string){
 const {data,error}=await createSupabaseAdmin().from(table).select("ciphertext,expires_at").eq("sender_key",senderKey(from)).maybeSingle();
 if(error)throw Error("booking_load");
 if(!data||Date.parse(data.expires_at)<=Date.now())return null;
 const s=JSON.parse(decryptAssistantContent(data.ciphertext)) as Booking;
 return s.from===from?s:null;
}
export async function clearDirectBooking(from:string){const {error}=await createSupabaseAdmin().from(table).delete().eq("sender_key",senderKey(from));if(error)throw Error("booking_clear");}
async function limit(key:string,max:number,seconds:number){
 const {data,error}=await createSupabaseAdmin().rpc("consume_api_rate_limit",{p_rate_key:mac("limit:"+key),p_limit:max,p_window_seconds:seconds});
 return !error&&data===true;
}
async function registeredAccount(client:Client|null){
 if(!client?.id||!client.auth_user_id||!client.email)return null;
 const {data:{user},error}=await createSupabaseAdmin().auth.admin.getUserById(client.auth_user_id);
 if(error||!user?.email_confirmed_at||!user.email||user.email.toLowerCase()!==client.email.trim().toLowerCase())return null;
 return client;
}
export async function accountByPhone(from:string){
 const db=createSupabaseAdmin();
 const {data:matches,error}=await db.rpc("find_client_by_phone_suffix",{p_phone:normalize(from)});
 if(error||!Array.isArray(matches)||matches.length!==1)return null;
 const {data,error:ce}=await db.from("clients").select("*").eq("id",matches[0].id).maybeSingle();
 if(ce||!data||normalize(data.phone)!==normalize(from))return null;
 return registeredAccount(data as Client);
}
export async function accountByEmail(email:string){
 const db=createSupabaseAdmin();
 // No wildcard matching. Verify unique account and verified Supabase identity.
 const {data,error}=await db.from("clients").select("*").ilike("email",email.replace(/[\\%_]/g,c=>"\\"+c)).limit(2);
 if(error||data?.length!==1||String(data[0].email).trim().toLowerCase()!==email)return null;
 return registeredAccount(data[0] as Client);
}
async function accountById(s:Booking){
 if(!s.clientId||!s.authId)return null;
 const {data,error}=await createSupabaseAdmin().from("clients").select("*").eq("id",s.clientId).eq("auth_user_id",s.authId).maybeSingle();
 if(error||!data||!s.emailProof||mac("email-proof:"+String(data.email||"").trim().toLowerCase())!==s.emailProof)return null;
 return registeredAccount(data as Client|null);
}
const otpButtons=[{id:"meta_book_retry",title:"Reenviar código"},{id:"meta_book_email",title:"Usar outro e-mail"},cancel];
function smtpFailure(err:unknown){
 const e=err as {code?:string;command?:string;responseCode?:number};
 return {code:typeof e?.code==="string"&&/^[A-Z0-9_]{1,32}$/.test(e.code)?e.code:"UNKNOWN",command:typeof e?.command==="string"?e.command.split(" ")[0].replace(/[^A-Z]/g,"").slice(0,16):"",responseCode:Number(e?.responseCode)||0};
}
export async function deliverBookingCode(email:string,code:string,purpose="confirmar a reserva"){
 const user=requireServerEnv("GMAIL_USER"),pass=requireServerEnv("GMAIL_APP_PASSWORD").replace(/\s/g,"");
 const message={from:"Mais Trilha Menos Estresse <"+user+">",to:email,subject:"Seu código de confirmação | Nivi",text:"Seu código exclusivo para "+purpose+" com a Nivi é: "+code+"\n\nExpira em 5 minutos. Digite apenas os seis dígitos na conversa que você iniciou. Se não solicitou, ignore. Este código não autoriza acesso administrativo.",html:"<div style='font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#132431'><h2>Mais Trilha Menos Estresse</h2><p>Confirme sua identidade para "+purpose+" com a Nivi.</p><p style='background:#f4f4f4;padding:18px;text-align:center;font-size:32px;font-weight:bold;letter-spacing:6px'>"+code+"</p><p>Digite os seis dígitos no WhatsApp. O código é válido por 5 minutos.</p><p>Se não solicitou, ignore esta mensagem.</p></div>"};
 for(const port of [465,587]){
  const transport=nodemailer.createTransport({host:"smtp.gmail.com",port,secure:port===465,requireTLS:port===587,auth:{user,pass},connectionTimeout:7000,greetingTimeout:7000,socketTimeout:10000});
  try{
   const result=await transport.sendMail(message);
   if(!result.accepted.length)throw Error("mail_not_accepted");
   console.info("[Nivi booking] SMTP accepted",{port});
   return;
  }catch(err){
   const info=smtpFailure(err);console.warn("[Nivi booking] SMTP failed",{port,...info});
   // Retry only before the message could have been accepted, never after DATA.
   if(port!==465||!["CONN","CONNECT","EHLO","HELO","STARTTLS"].includes(info.command)||!["ETIMEDOUT","ECONNECTION","ESOCKET","ETLS"].includes(info.code))throw err;
  }finally{transport.close();}
 }
 throw Error("mail_unavailable");
}
async function issue(s:Booking,client:Client|null,rateEmail:string){
 const gates=[{key:"send:"+senderKey(s.from),max:1,seconds:60},{key:"send-window:"+senderKey(s.from),max:3,seconds:900},{key:"email:"+rateEmail,max:3,seconds:900}];
 // Read existing windows first so a rejected long-window request does not
 // consume the short-window allowance. RPC remains the atomic enforcement.
 const db=createSupabaseAdmin();
 for(const gate of gates){
  const {data,error}=await db.from("api_rate_limits").select("window_started_at,request_count").eq("rate_key",mac("limit:"+gate.key)).maybeSingle();
  if(error){console.warn("[Nivi booking] rate limit lookup failed");return buttons("Não consegui verificar o limite de segurança. Tente novamente.",otpButtons);}
  const remaining=data?Math.ceil((Date.parse(data.window_started_at)+gate.seconds*1000-Date.now())/1000):0;
  if(data&&data.request_count>=gate.max&&remaining>0){
   const wait=remaining<60?remaining+" segundos":Math.ceil(remaining/60)+" minuto(s)";
   return buttons("O limite de segurança foi atingido. Você pode pedir outro código em cerca de "+wait+"."+(s.otpHash&&Number(s.otpExpires)>Date.now()?" Se já recebeu o último código, ele ainda pode ser usado até expirar.":""),otpButtons);
  }
 }
 for(const gate of gates){
  if(!await limit(gate.key,gate.max,gate.seconds))return buttons("Limite de segurança atingido. Tente novamente em até "+Math.ceil(gate.seconds/60)+" minuto(s).",otpButtons);
 }
 s.stage="otp";s.clientId=client?.id;s.authId=client?.auth_user_id;s.emailProof=client?mac("email-proof:"+client.email.trim().toLowerCase()):undefined;delete s.otpHash;delete s.otpExpires;delete s.verifiedUntil;s.attempts=0;
 await save(s);
 if(!client){console.info("[Nivi booking] No verified account matched");return buttons("Não foi possível confirmar o envio. Confira seu e-mail cadastrado ou tente novamente.",otpButtons);}
 const code=String(randomInt(0,1000000)).padStart(6,"0");
 try{
  await deliverBookingCode(client.email,code);
 }catch(err){
  console.warn("[Nivi booking] OTP delivery failed",smtpFailure(err));
  // Preserve the verified-account lookup so retry can use the same email.
  return buttons("Não consegui enviar o código por e-mail agora. Nenhum pagamento foi gerado. Toque em Reenviar código para tentar novamente.",otpButtons);
 }
 s.otpHash=mac("otp:"+s.id+":"+senderKey(s.from)+":"+code);s.otpExpires=Date.now()+300000;
 await save(s);
 return buttons("Código enviado ao seu e-mail cadastrado! Digite os 6 dígitos aqui. Ele vale por 5 minutos. Se não aparecer, confira também o spam.",otpButtons);
}
export async function beginDirectBooking(from:string,a:{id:string;title:string;date:string;price:number|null},quantity:number):Promise<Reply>{
 if(!directBookingEnabled(from))throw Error("booking_disabled");
 const amountCents=Math.round(Number(a.price)*100)*quantity;
 if(!Number.isSafeInteger(amountCents)||amountCents<=0||!Number.isSafeInteger(quantity)||quantity<1||quantity>16)throw Error("booking_invalid");
 const previous=await load(from);
 if(previous&&previous.agendaId===a.id&&previous.quantity===quantity&&previous.amountCents===amountCents&&previous.stage==="otp"&&previous.otpHash&&Number(previous.otpExpires)>Date.now()){
  return buttons("Já solicitei um código para esta reserva. Confira a caixa de entrada e o spam e digite os 6 dígitos. Se precisar, toque em Reenviar código.",otpButtons);
 }
 const s:Booking={id:randomUUID(),from,agendaId:a.id,quantity,title:a.title,date:a.date,amountCents,stage:"account"};
 await save(s);
 const c=await accountByPhone(from);
 if(c)return issue(s,c,c.email.toLowerCase());
 return buttons("Antes de reservar *"+a.title+"*, me conta: você já tem cadastro no Mais Trilha?",[{id:"meta_book_yes",title:"Já tenho cadastro"},{id:"meta_book_no",title:"Ainda não tenho"},cancel]);
}
async function eligible(c:Client){
 if(validateRegistrationInput({...c,accepted_terms:Boolean(c.accepted_terms_at)}))return false;
 const {data,error}=await createSupabaseAdmin().from("client_contracts").select("contract_type,version,signed_at,document_hash").eq("client_id",c.id);
 if(error)return false;
 return [["responsibility",RESPONSIBILITY_CONTRACT_VERSION],["insurance",INSURANCE_CONTRACT_VERSION]].every(([type,version])=>data?.some(r=>r.contract_type===type&&r.version===version&&r.signed_at&&r.document_hash));
}
function monthlyDue(day:string,offset:number){
 const [y,m,d]=day.slice(0,10).split("-").map(Number);const start=new Date(Date.UTC(y,m-1+offset,1));const end=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+1,0));start.setUTCDate(Math.min(d,end.getUTCDate()));return start.toISOString().slice(0,10);
}
function monthlyQuote(s:Booking,date:string){const day=today();const deadline=monthlyDue(date,-1);let max=0;while(max<60&&monthlyDue(day,max)<=deadline&&(max+1)*100<=s.amountCents)max++;return {day,deadline,max};}
async function summary(s:Booking):Promise<Reply>{
 const {data:a}=await createSupabaseAdmin().from("agendas").select("date,price,monthly_pix_enabled").eq("id",s.agendaId).maybeSingle();
 const available=a?.monthly_pix_enabled===true&&Math.round(Number(a.price)*100)===s.amountCents&&monthlyQuote(s,a.date).max>=2;

 return buttons("Identidade confirmada! 🧡\n\n🥾 *"+s.title+"*\n📅 "+dateBR(s.date)+"\n👤 1 participante\n💰 Valor base: *"+money(s.amountCents)+"*\n\nLeia os termos e a política de cancelamento: "+terms+"\nCustos comprovados e não recuperáveis podem ser retidos, respeitados seus direitos. As condições finais de Pix e cartão são exibidas na InfinitePay.\n\nAo escolher Aceitar e pagar, você confirma a contratação e o aceite.",[{id:"meta_book_pay",title:"Aceitar e pagar"},...(available?[{id:"meta_book_monthly",title:"Pix parcelado"}]:[]),cancel]);
}
async function monthlySelection(s:Booking):Promise<Reply>{
 if(!s.verifiedUntil||s.verifiedUntil<=Date.now()||!await accountById(s))return buttons("Confirme sua identidade novamente.",[{id:"meta_book_retry",title:"Novo código"},cancel]);
 const {data:a}=await createSupabaseAdmin().from("agendas").select("date,price,monthly_pix_enabled").eq("id",s.agendaId).maybeSingle();
 if(!a?.monthly_pix_enabled||Math.round(Number(a.price)*100)!==s.amountCents){s.stage="confirm";await save(s);return summary(s);}
 const q=monthlyQuote(s,a.date);if(q.max<2){s.stage="confirm";await save(s);return summary(s);}
 s.stage="monthly_select";s.monthlyDay=q.day;s.monthlyDeadline=q.deadline;await save(s);
 return {text:"Pix parcelado mensal: escolha de 2 a "+q.max+" parcelas. Digite apenas a quantidade. Primeira parcela hoje; quitação até "+dateBR(q.deadline)+".",restricted:true};
}
async function monthlyConfirm(s:Booking,count:number):Promise<Reply>{
 const {data:a}=await createSupabaseAdmin().from("agendas").select("date,price,monthly_pix_enabled").eq("id",s.agendaId).maybeSingle();
 if(!a?.monthly_pix_enabled||Math.round(Number(a.price)*100)!==s.amountCents||count<2||count>monthlyQuote(s,a.date).max||!Number.isInteger(count))return monthlySelection(s);
 const q=monthlyQuote(s,a.date);s.monthlyCount=count;s.monthlyDay=q.day;s.monthlyDeadline=q.deadline;s.stage="monthly_confirm";await save(s);
 const amounts=Array.from({length:count},(_,i)=>`${i+1}ª: ${dateBR(monthlyDue(q.day,i))} — ${money(Math.floor(s.amountCents/count)+(i<s.amountCents%count?1:0))}`);
 return buttons("🥾 "+s.title+"\nTotal: "+money(s.amountCents)+"\n"+amounts.join("\n")+"\nQuitação até "+dateBR(q.deadline)+". A primeira cobrança é gerada agora. A confirmação financeira integral ocorre após quitação. Custos comprovados, proporcionais e não recuperáveis poderão ser descontados em caso de desistência, respeitados seus direitos, inclusive arrependimento quando aplicável. Atrasos podem levar à revisão da reserva mediante aviso prévio. Termos: "+terms+"\nA cobrança usa o checkout InfinitePay, que pode oferecer cartão com taxas exibidas antes de pagar.",[{id:"meta_book_monthly_pay",title:"Aceitar parcelas"},cancel]);
}
async function checkout(s:Booking,messageId:string,monthly=false):Promise<Reply>{
 if(!s.verifiedUntil||s.verifiedUntil<=Date.now())return buttons("Sua autenticação expirou. Vamos confirmar de novo?",[{id:"meta_book_retry",title:"Novo código"},cancel]);
 const c=await accountById(s);
 if(!c||!await eligible(c)){await clearDirectBooking(s.from);return link("Precisamos regularizar seu cadastro ou contratos antes de reservar.","Regularizar cadastro",website+"/perfil");}
 if(s.quantity!==1){await clearDirectBooking(s.from);return link("Sua identidade está confirmada. Para registrar os acompanhantes e os dados do seguro, complete o carrinho seguro.","Cadastrar pessoas",website+"/agenda/"+s.agendaId+"?nivi=1&quantidade="+s.quantity);}
 const db=createSupabaseAdmin();
 const {data:a,error:ae}=await db.from("agendas").select("id,title,date,price,accepted_payment_methods,monthly_pix_enabled").eq("id",s.agendaId).gte("date",todayBR()).maybeSingle();
 if(ae||!a||(process.env.NIVI_META_PUBLIC_ENABLED==="true"&&!isIndexableAdventure(a))||Math.round(Number(a.price)*100)!==s.amountCents){await clearDirectBooking(s.from);return {text:"A aventura ou o valor mudou. Escolha novamente antes de pagar.",restricted:true};}
 const methods=Array.isArray(a.accepted_payment_methods)&&a.accepted_payment_methods.length?a.accepted_payment_methods:["PIX"];
 if(monthly){const q=monthlyQuote(s,a.date);if(!a.monthly_pix_enabled||!s.monthlyCount||s.monthlyCount<2||s.monthlyCount>q.max||s.monthlyDay!==q.day||s.monthlyDeadline!==q.deadline)return monthlySelection(s);}
 if(!monthly&&!methods.some((m:string)=>["PIX","CREDIT_CARD"].includes(m)))return {text:"Essa aventura não está habilitada para pagamento pela InfinitePay. Fale com um guia.",restricted:true};
 const {data:ids,error}=await db.rpc("create_pending_reservation_batch",{p_owner_id:c.id,p_batch_id:s.id,p_entries:[{agenda_id:s.agendaId,client_ids:[c.id]}]});
 if(error||!Array.isArray(ids)||ids.length!==1)return {text:"Não consegui reservar a vaga. Ela pode estar ocupada ou já reservada. Consulte a equipe.",restricted:true};
 const {data:reservation,error:re}=await db.from("reservas").select("id,checkout_batch_id,checkout_owner_id,client_id,agenda_id,status_pagamento,purchase_channel").eq("id",ids[0]).maybeSingle();
 if(re||!reservation||reservation.checkout_owner_id!==c.id||reservation.client_id!==c.id||reservation.agenda_id!==s.agendaId||reservation.status_pagamento!=="pendente"||reservation.purchase_channel!=="site"||!reservation.checkout_batch_id)throw Error("booking_reservation");
 const {data:batch,error:be}=await db.from("reservas").select("id").eq("checkout_batch_id",reservation.checkout_batch_id);
 if(be||batch?.length!==1||batch[0].id!==reservation.id)return {text:"Já existe um carrinho com outras vagas. Finalize esse pedido pelo site para evitar duplicidade.",restricted:true};
 const {error:audit}=await db.from("audit_logs").insert({actor_id:c.auth_user_id,actor_email:c.email,action:"reservation.whatsapp.accepted",resource_type:"reservation_batch",resource_id:reservation.checkout_batch_id,metadata:{bookingId:s.id,agendaId:s.agendaId,amountCents:s.amountCents,quantity:1,termsUrl:terms,acceptedAt:new Date().toISOString(),messageId,channel:"meta-test"}});
 if(audit)throw Error("booking_audit");
 // Reserve the destination only for this verified client's exact batch, without changing client.phone.
 const ciphertext=encryptAssistantContent(JSON.stringify({phone:s.from,clientId:c.id}));if(!ciphertext)throw Error("booking_encryption");
 const {data:dest,error:de}=await db.from("nivi_meta_booking_receipts_test").upsert({batch_id:reservation.checkout_batch_id,client_id:c.id,ciphertext},{onConflict:"batch_id",ignoreDuplicates:true}).select("batch_id").maybeSingle();
 if(de)throw Error("booking_receipt");
 if(!dest){const {data:old,error:oe}=await db.from("nivi_meta_booking_receipts_test").select("ciphertext").eq("batch_id",reservation.checkout_batch_id).eq("client_id",c.id).maybeSingle();if(oe||!old||JSON.parse(decryptAssistantContent(old.ciphertext)).phone!==s.from)return {text:"Este pedido já está vinculado a outro atendimento. Consulte a equipe.",restricted:true};}
 if(monthly){
  const {data:plan,error:pe}=await db.rpc("trail_create_monthly_plan",{p_owner:c.id,p_ids:[reservation.id],p_count:s.monthlyCount,p_day:s.monthlyDay,p_total:s.amountCents,p_deadline:s.monthlyDeadline,p_terms:"monthly-trail-v1",p_channel:"whatsapp",p_reminders:false});
  if(pe||!uuid(plan?.planId))return buttons("Não consegui preparar o parcelamento. Consulte a equipe antes de tentar outra forma de pagamento.",[cancel]);
  if(!uuid(plan.firstId))return {text:"O plano já existe. Consulte Meus boletos para acompanhar as parcelas.",restricted:true};
  s.monthlyPlanId=plan.planId;s.monthlyFirstId=plan.firstId;await save(s);
  try{const charge=await createRecurringCharge(c.id,plan.planId,[plan.firstId]);s.redirectUrl=charge.url;s.stage="paid_link";await save(s);return link("Seu plano mensal foi criado. Pague a primeira parcela pelo link abaixo. As demais estão em Meus boletos no perfil ou na Nivi.","Pagar 1ª parcela",charge.url);}catch{return {text:"Seu plano já foi registrado. Consulte Meus boletos para retomar a primeira cobrança sem duplicar o pedido.",restricted:true};}
 }
 const response=await executeTrailCheckout(c,{reserva_ids:[reservation.id],payment_method:"INFINITEPAY",checkout_source:"site"},s.amountCents);
 const result=await response.json() as {success?:boolean;orderNsu?:string;redirectUrl?:string;netAmount?:number};
 if(!response.ok||!result.success||!result.orderNsu||!result.redirectUrl)return buttons("Não consegui preparar o pagamento agora. Você pode tentar novamente sem criar outra cobrança.",[{id:"meta_book_pay",title:"Tentar novamente"},cancel]);
 s.orderNsu=result.orderNsu;s.redirectUrl=result.redirectUrl;s.stage="paid_link";delete s.otpHash;
 await save(s);
 try{await recordNiviSalesEvent({id:s.orderNsu,from:s.from,kind:"checkout",agendaId:s.agendaId,orderNsu:s.orderNsu});}catch{console.warn("[Nivi sales] checkout log failed");}
 const status=await sendCloudCheckoutCard({phone:s.from,orderNsu:s.orderNsu,clientId:c.id,items:[{id:s.agendaId,name:s.title,unitCents:s.amountCents,quantity:1}]});
 if(status==="accepted")return {text:"Prontinho! Enviei a cobrança acima. Assim que a InfinitePay confirmar, aviso você por aqui. 🧡",restricted:true};
 if(status==="uncertain"||status==="already_requested")return buttons("A cobrança foi criada, mas ainda não consegui confirmar a entrega do cartão. Você pode solicitar o mesmo link, sem gerar outra cobrança.",[{id:"meta_book_link",title:"Abrir pagamento"},cancel]);
 return link("Sua cobrança está pronta. Use o link seguro da InfinitePay para pagar.","Pagar reserva",s.redirectUrl);
}
export async function verifiedBookingGreetingClient(from:string){
 if(!directBookingEnabled(from))return null;
 const s=await load(from);
 if(!s?.verifiedUntil||s.verifiedUntil<=Date.now())return null;
 const c=await accountById(s);
 return c?{id:c.id,firstName:firstName(c.full_name)}:null;
}
export async function handleDirectBooking(from:string,text:string,messageId:string,name=""):Promise<Reply|undefined>{
 if(!directBookingEnabled(from))return undefined;
 const s=await load(from),t=normalizeCustomerText(text).replace(/[.!?]+$/,"").trim();
 if(!s){if(/^\d{6}$/.test(t)||t.startsWith("meta_book_"))return {text:"Nenhuma autenticação de reserva está ativa. Escolha uma aventura novamente.",restricted:true};return undefined;}
 if(asksPreviousPurchase(text))return {text:"Estávamos preparando a reserva de *"+s.title+"*. "+(s.stage==="paid_link"?"Uma cobrança foi gerada; posso consultar o pagamento após confirmar sua identidade.":"Quer continuar de onde paramos?"),restricted:true,context:{lastPurchaseTrailId:s.agendaId,lastPurchaseAt:Date.now()}};
 if(isSocialGreeting(text)&&s.stage!=="paid_link"){
  const hello="Oi"+(firstName(name)?", "+firstName(name):"")+"! Que bom que voltou. 🧡 ";
  if(s.stage==="account")return {text:hello+"Estávamos preparando sua reserva. Você já tem cadastro no Mais Trilha? Pode responder sim ou não.",restricted:true};
  if(s.stage==="email")return {text:hello+"Para continuar a reserva, me informe o e-mail do cadastro.",restricted:true};
  if(s.stage==="otp")return {text:hello+(s.otpHash&&Number(s.otpExpires)>Date.now()?"Para continuar a reserva, digite o código de 6 dígitos do e-mail.":"Para continuar sua reserva, escreva reenviar código."),restricted:true};
  if(s.stage==="confirm")return {text:hello+(s.verifiedUntil&&s.verifiedUntil>Date.now()?"Quer continuar a reserva? Escreva continuar para revisar o resumo e as condições antes de pagar.":"A autenticação expirou. Escreva reenviar código para continuar."),restricted:true};
 }
 if(t==="meta_book_cancel"||/^(?:cancelar|sair|desistir|menu)$/.test(t)){await clearDirectBooking(from);return {text:s.stage==="paid_link"?"Encerrei este atendimento. A cobrança já gerada continua válida até ser cancelada pelo sistema.":"Tudo bem, interrompi a reserva por aqui. Nenhuma nova cobrança foi gerada nesta etapa. Se mudar de ideia, posso retomar com você.",restricted:true,context:{pendingAction:"trail_details",activeTrailId:s.agendaId,activeTrailTitle:s.title,lastPurchaseTrailId:s.agendaId,lastPurchaseAt:Date.now(),participantCount:s.quantity}};}
 if(resolveGuideContact(text)||isPublicCatalogQuestion(text)||t==="meta_catalog_start"||t==="meta_catalog_more"||t==="meta_main_menu"){await clearDirectBooking(from);return undefined;}
 if(t==="meta_book_no"||s.stage==="account"&&/^(?:nao|nao tenho|ainda nao)$/.test(t)){await clearDirectBooking(from);return link("Faça seu cadastro e assine os contratos. Depois, volte aqui para reservar.","Criar cadastro",website+"/cadastro");}
 if(t==="meta_book_email"||s.stage==="account"&&(t==="meta_book_yes"||/^(?:sim|tenho|ja tenho)$/.test(t))){s.stage="email";delete s.otpHash;delete s.clientId;delete s.authId;delete s.emailProof;delete s.verifiedUntil;await save(s);return {text:"Qual é o e-mail que você cadastrou no Mais Trilha?",restricted:true};}
 if(t==="meta_book_retry"||(s.stage==="otp"||s.stage==="confirm")&&/^(?:reenviar|novo codigo|reenviar codigo)$/.test(t)){const c=await accountById(s)||await accountByPhone(from);if(c)return issue(s,c,c.email.toLowerCase());s.stage="email";await save(s);return {text:"Me informe novamente o e-mail cadastrado.",restricted:true};}
 if(s.stage==="email"){const email=text.trim().toLowerCase();if(!/^[a-z0-9.!#$&'*+\/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email)||email.length>254)return {text:"Digite o e-mail completo do cadastro, por favor.",restricted:true};return issue(s,await accountByEmail(email),email);}
 if(s.stage==="otp"){
  const code=t.match(/^(?:codigo\s+|confirmar\s+)?(\d{6})$/)?.[1];
  if(!code)return buttons(s.otpHash?"Digite o código de 6 dígitos enviado por e-mail.":"O código ainda não foi enviado. Toque em Reenviar código.",[{id:"meta_book_retry",title:"Reenviar código"},{id:"meta_book_email",title:"Usar outro e-mail"},cancel]);
  if(!s.otpHash||!s.otpExpires||s.otpExpires<=Date.now()||(s.attempts||0)>=5||!await limit("verify:"+senderKey(from),5,900))return buttons("Código expirado ou limite de tentativas atingido.",[{id:"meta_book_retry",title:"Novo código"},cancel]);
  s.attempts=(s.attempts||0)+1;await save(s);
  const expected=Buffer.from(s.otpHash,"hex"),actual=Buffer.from(mac("otp:"+s.id+":"+senderKey(from)+":"+code),"hex");
  if(expected.length!==actual.length||!timingSafeEqual(expected,actual)||!s.clientId||!s.authId)return {text:"Código inválido. Confira os seis dígitos e tente novamente.",restricted:true};
  const c=await accountById(s);if(!c){await clearDirectBooking(from);return {text:"Não consegui confirmar seu cadastro. Fale com a equipe.",restricted:true};}
  delete s.otpHash;delete s.otpExpires;s.stage="confirm";s.verifiedUntil=Date.now()+10*60000;await save(s);
  if(!await eligible(c)){await clearDirectBooking(from);return link("Identidade confirmada! Ainda falta regularizar seu cadastro ou assinar os contratos vigentes.","Regularizar cadastro",website+"/perfil");}
  if(s.quantity!==1){await clearDirectBooking(from);return link("Identidade confirmada! Para os acompanhantes, precisamos dos dados de cada participante para o seguro.","Cadastrar pessoas",website+"/agenda/"+s.agendaId+"?nivi=1&quantidade="+s.quantity);}
  return summary(s);
 }
 if(s.stage==="monthly_select"){const n=t.match(/^(\d{1,2})(?:x| parcelas?)?$/)?.[1];return n?monthlyConfirm(s,Number(n)):monthlySelection(s);}
 if(s.stage==="monthly_confirm"){if(t==="meta_book_monthly_pay")return checkout(s,messageId,true);return monthlyConfirm(s,s.monthlyCount||0);}
 if(s.stage==="confirm"){if(t==="meta_book_monthly"||/^(?:pix parcelado|parcelar|boleto parcelado)$/.test(t))return monthlySelection(s);if(t==="meta_book_pay"||/^(?:aceito e quero pagar|aceitar e pagar|li e aceito)$/.test(t))return checkout(s,messageId);return summary(s);}
 if(s.stage==="paid_link"&&(t==="meta_book_link"||/^(?:reenviar cobranca|link de pagamento|abrir pagamento)$/.test(t))){
  if(s.monthlyPlanId&&s.monthlyFirstId){if(!s.verifiedUntil||s.verifiedUntil<=Date.now()||!await accountById(s))return {text:"Confirme sua identidade novamente e consulte Meus boletos.",restricted:true};return {text:"Consulte Meus boletos para retomar a cobrança e verificar seu estado atual.",restricted:true};}
  if(!s.verifiedUntil||s.verifiedUntil<=Date.now()||!await accountById(s)||!s.orderNsu)return {text:"Sua autenticação expirou. Inicie a reserva novamente para consultar o pagamento.",restricted:true};
  const {data,error}=await createSupabaseAdmin().from("infinitepay_checkouts").select("status,checkout_url").eq("order_nsu",s.orderNsu).eq("client_id",s.clientId!).maybeSingle();
  if(error||!data)return {text:"Não consegui consultar a cobrança.",restricted:true};
  if(data.status==="paid")return {text:"Pagamento já confirmado no sistema! 🧡",restricted:true};
  if(data.status!=="pending"||data.checkout_url!==s.redirectUrl)return {text:"A cobrança não está mais disponível. Consulte a equipe.",restricted:true};
  return link("Aqui está a mesma cobrança, sem gerar outro pedido.","Pagar reserva",s.redirectUrl!);
 }
 if(s.stage==="account")return buttons("Você já tem cadastro no Mais Trilha?",[{id:"meta_book_yes",title:"Já tenho cadastro"},{id:"meta_book_no",title:"Ainda não tenho"},cancel]);
 return undefined;
}
