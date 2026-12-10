import "server-only";
import { createHash } from "node:crypto";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
import { decryptAssistantContent, encryptAssistantContent } from "@/lib/server/assistant-crypto";
import { getAssistantSettings } from "@/lib/server/ai-operations";
import { customerOptions, customerActionText, resolveCustomerAction, isCustomerGreeting, isSensitiveCustomerInput, isPublicCatalogQuestion, normalizeCustomerText, resolveGuideContact } from "@/lib/server/iva/customer-entry";
import { shouldUsePrivateTrailSupervisor, matchShortAgendaTitle, matchMentionedAgendaTitle } from "@/lib/server/iva/private-supervisor";
import { listUpcomingAgendas, agendaAvailability, findAgendaById } from "@/lib/server/iva/tools/agendas";
import { askConcierge, conciergeTrails, pushHistory } from "./concierge";
import { boardingMessage, nearestBoarding, nearestMessage, parseBoardingPoints, raceLinkIntent, wantsBoarding, wantsRaceStanding, wantsToBrowse } from "./concierge-core";
import { inferPublicCustomerIntent } from "@/lib/server/iva/customer-intent-ai";
import { runIvaAgent, selectIvaAgent, type IvaConversationContext } from "@/lib/server/iva/supervisor";
import { answerBot } from "@/lib/server/whatsapp-bot";
import { generateWhatsAppAiReply } from "@/lib/server/whatsapp-ai";
import { redactIvaSecret } from "@/lib/server/iva/redaction";
import { openWhatsAppConversation, updateWhatsAppConversationContext, recordWhatsAppConversationMessage, closeWhatsAppConversation, conversationEvaluationUrl } from "@/lib/server/whatsapp-conversations";

import { publicUpcomingAdventures, todayBR } from "@/lib/server/public-seo-agendas";
import { IVA_OWNER_JID, resolveIvaAdminIdentity, requiredIvaAdminPermission } from "@/lib/server/iva/admin-identity";
import { handleAdminEmailCommand, parseAdminEmailCommand } from "@/lib/server/iva/admin-email-auth";
import { hasPersistentWhatsAppAdminSession } from "@/lib/server/iva/whatsapp-admin-session";

import { beginDirectBooking, handleDirectBooking, directBookingEnabled, verifiedBookingGreetingClient, clearDirectBooking } from "./cloud-booking";
import { drainCloudPurchases, updateCloudPurchaseStatus } from "@/lib/server/iva/cloud-purchase";
import {salesProfile,rankSalesAgendas,salesLabels,type SalesProfile} from "./sales-advisor";
import {recordNiviSalesEvent} from "./sales-operations";
import {firstName,isSocialGreeting,previousCommercialMemory,recognizeContact,lastVerifiedPastAdventure,conversationalGreeting} from "./customer-memory";
import {quantityIntent,asksPreviousPurchase,wantsPurchase,affirmative,wantsQuote} from "./conversation-intents";
import {handleRecurring, clearRecurringSession} from "./cloud-recurring";
const table="nivi_meta_inbox_test";
const site="https://www.maistrilhasmenosestresse.com";
import { isNiviFarewell, isNiviNoMoreHelp, niviFarewellText } from "./farewell";
import { niviKeywordReply } from "@/lib/server/nivi-templates/keywords";
const hash=(s:string)=>createHash("sha256").update(s).digest("hex");
type Incoming={id:string;from:string;name:string;text:string;timestamp:number;kind:string};
type Row={event_key:string;ciphertext:string;sender_key:string};
type Option={id:string;title:string;description?:string};
type UI={kind:"list";rows:Option[];button?:string}|{kind:"buttons";rows:Option[]}|{kind:"link";url:string;title:string};
type Reply={text:string;menu?:boolean;ui?:UI;context?:Record<string,unknown>;restricted?:boolean;closeReason?:string};

function normalizePhone(s:string) {
  return /^55\d{10}$/.test(s) ? s.slice(0,4)+"9"+s.slice(4):s;
}
function allowed(from:string) {
  const test=process.env.NIVI_META_TEST_RECIPIENT;
  return /^\d{8,15}$/.test(from) && (process.env.NIVI_META_PUBLIC_ENABLED==="true" || Boolean(test && normalizePhone(from)===normalizePhone(test)));
}
export async function storeCloudMessages(payload:unknown, phoneId:string) {
  const e=payload as {object?:string;entry?:Array<{id?:string;changes?:Array<{field?:string;value?:{metadata?:{phone_number_id?:string};contacts?:Array<{wa_id?:string;profile?:{name?:string}}>;messages?:Array<{id?:string;group_id?:string;from?:string;timestamp?:string;type?:string;text?:{body?:string};interactive?:{button_reply?:{id?:string};list_reply?:{id?:string}};button?:{payload?:string}}>;statuses?:Array<{id?:string;status?:string;errors?:Array<{code?:number}>}>}}>}>};
  if(e?.object!=="whatsapp_business_account"||!Array.isArray(e.entry)) throw new Error("invalid_envelope");
  const db=createSupabaseAdmin();
  const rows: Array<{event_key:string;phone_number_id:string;sender_key:string;ciphertext:string}>= [];
  for(const entry of e.entry) {
    if(!entry||!Array.isArray(entry.changes)) continue;
    for(const change of entry.changes) {
      const v=change?.value;
      if(change?.field!=="messages"||v?.metadata?.phone_number_id!==phoneId) continue;
      for(const status of Array.isArray(v.statuses)?v.statuses:[]) {
        if(typeof status.id==="string"&&["sent","delivered","read","failed"].includes(status.status||"")){
          const result=await db.from(table).update({delivery_status:status.status,delivery_code:status.errors?.[0]?.code?String(status.errors[0].code):null}).eq("provider_message_id",status.id);
          if(result.error) throw new Error("status_store_failed");
          await updateCloudPurchaseStatus(status.id,status.status!,status.errors?.[0]?.code?String(status.errors[0].code):null);
        }
      }
      for(const m of Array.isArray(v.messages)?v.messages:[]) {
        if(m.group_id||typeof m.id!=="string"||!m.id||m.id.length>512||typeof m.from!=="string"||!allowed(m.from)) continue;
        const timestamp=Number(m.timestamp)*1000;
        if(!Number.isFinite(timestamp)||timestamp<Date.now()-24*3600000||timestamp>Date.now()+300000)continue;
        const text=m.type==="text"?m.text?.body:m.type==="interactive"?m.interactive?.list_reply?.id||m.interactive?.button_reply?.id:m.type==="button"?m.button?.payload:undefined;
        const name=Array.isArray(v.contacts)?v.contacts.find(c=>c?.wa_id===m.from)?.profile?.name:"";
        const incoming:Incoming={id:m.id,from:m.from,name:typeof name==="string"?name.slice(0,80):"",text:typeof text==="string"?text.trim().slice(0,4000):"",timestamp,kind:m.type||"unknown"};
        const ciphertext=encryptAssistantContent(JSON.stringify(incoming));
        if(!ciphertext)throw new Error("encryption_failed");
        rows.push({event_key:hash(m.id),phone_number_id:phoneId,sender_key:hash(normalizePhone(m.from)),ciphertext});
      }
    }
  }
  if(rows.length>50)throw new Error("too_many_messages");
  if(rows.length){
    const {error}=await db.from(table).upsert(rows,{onConflict:"event_key",ignoreDuplicates:true});
    if(error)throw new Error("inbox_store_failed");
  }
  return rows.length;
}

async function graph(body:Record<string,unknown>) {
  const token=process.env.NIVI_META_ACCESS_TOKEN, id=process.env.NIVI_META_PHONE_NUMBER_ID, version=process.env.NIVI_META_GRAPH_VERSION||"v27.0";
  if(!token||!id||!/^v\d{1,2}\.\d+$/.test(version))return {state:"rejected",code:"configuration_missing"} as const;
  try {
    const res=await fetch("https://graph.facebook.com/"+version+"/"+id+"/messages",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000)});
    const data=await res.json().catch(()=>null) as {messages?:Array<{id?:string}>;error?:{code?:number;error_subcode?:number}}|null;
    if(!res.ok)return {state:res.status>=500||res.status===429?"uncertain":"rejected",code:"meta_"+String(data?.error?.code||res.status)+(data?.error?.error_subcode?"_"+data.error.error_subcode:"")} as const;
    return {state:"accepted",id:data?.messages?.[0]?.id||null} as const;
  }catch{return {state:"uncertain",code:"transport_failure"} as const;}
}

const opts={
 more:{id:"meta_catalog_more",title:"Ver mais",description:"Próximas aventuras"},
 catalog:{id:"meta_catalog_start",title:"Ver outras trilhas",description:"Voltar à agenda"},
 guides:{id:"iva_menu_guide",title:"Falar com guia"},
 admin:{id:"meta_admin_menu",title:"Acesso administrativo"},
 menu:{id:"meta_main_menu",title:"Menu principal"}
};
function isOwner(from:string){return normalizePhone(from)===normalizePhone(IVA_OWNER_JID.split("@")[0]);}
function menuPayload(to:string,text:string,ui:UI) {
 const base={messaging_product:"whatsapp",recipient_type:"individual",to,type:"interactive"};
 const body={text:text.slice(0,1024)};
 if(ui.kind==="link")return {...base,interactive:{type:"cta_url",body,action:{name:"cta_url",parameters:{display_text:ui.title.slice(0,20),url:ui.url}}}};
 if(ui.kind==="buttons")return {...base,interactive:{type:"button",body,action:{buttons:ui.rows.slice(0,3).map(o=>({type:"reply",reply:{id:o.id,title:o.title.slice(0,20)}}))}}};
 return {...base,interactive:{type:"list",body,action:{button:(ui.button||"Escolher opção").slice(0,20),sections:[{title:"Mais Trilha",rows:ui.rows.slice(0,10).map(o=>({id:o.id,title:o.title.slice(0,24),...(o.description?{description:o.description.slice(0,72)}:{})}))}]}}};
}
function greeting(name:string){const first=name.trim().split(/\s+/)[0]?.replace(/[^\p{L}\p{M}'’-]/gu,"").slice(0,32);return `Oi${first?", "+first:""}! 🧡 Sou a Nivi, assistente do Mais Trilha.\n\nMe conta o que você procura ou escolha uma opção.`;}
function mainMenu(from:string):UI{
 const rows:Option[]=customerOptions.map(o=>({id:o.id,title:({trails:"Explorar aventuras",prices:"Valores e reservas",guide:"Falar com um guia",account:"Minha conta e reservas"})[o.action],description:o.description}));
 if(isOwner(from))rows.push(opts.admin);
 return {kind:"list",rows};
}
const dateBR=(date:string)=>new Date(date+"T12:00:00").toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"});
const priceBR=(price:number|null)=>price==null?"Valor a confirmar":Number(price).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
// Catalog includes every upcoming adventure, including those named Teste.
function isNiviCatalogAdventure(a:{title:string;date:string}){return a.date.slice(0,10)>=todayBR();}
async function catalogRows(){
 const rows=await publicUpcomingAdventures();
 return rows.filter(isNiviCatalogAdventure).sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
}
function catalogOption(a:{id:string;title:string;date:string;price:number|null},i:number,available:number|null){
 const name=a.title===a.title.toUpperCase()?a.title.toLocaleLowerCase("pt-BR").replace(/(^|\s)\p{L}/gu,l=>l.toLocaleUpperCase("pt-BR")):a.title;
 const prefix=(i+1)+". ";
 const title=prefix+(name.length>24-prefix.length?name.slice(0,23-prefix.length).trimEnd()+"…":name);
 const stats=dateBR(a.date)+" · "+priceBR(a.price)+" · "+(available==null?"Vagas a confirmar":available===0?"Esgotado":available+" vagas");
 const rest=name.length>24-prefix.length?name.slice(0,Math.max(0,69-stats.length)).trimEnd()+" · ":"";
 return {id:"meta_trail:"+a.id,title,description:rest+stats};
}
async function catalogPage(context:Record<string,unknown>,more:boolean):Promise<Reply>{
 const raw=await catalogRows();
 const profile=more&&typeof context.salesProfile==="string"&&Object.hasOwn(salesLabels,context.salesProfile)?context.salesProfile as SalesProfile:!more&&typeof context.salesProfile==="string"&&Object.hasOwn(salesLabels,context.salesProfile)?context.salesProfile as SalesProfile:null;
 const candidates=profile?rankSalesAgendas(raw,profile):raw;
 const all=profile?(await Promise.all(candidates.map(async a=>({a,v:await agendaAvailability(a.id,a.max_capacity)})))).filter(x=>x.v.available!=null&&x.v.available>0&&x.a.price!=null).map(x=>x.a):candidates;
 if(profile&&!all.length)return {text:"Não encontrei "+salesLabels[profile]+" com vagas confirmadas agora. Prefiro não indicar algo que não combine com você. Posso te colocar em contato com um guia? 🧡",ui:{kind:"buttons",rows:[opts.guides,opts.catalog]},context:{salesProfile:profile,salesUnresolved:true,metaCatalogSeen:[],offeredAgendaIds:[]}};
 const previous=more&&Array.isArray(context.metaCatalogSeen)?context.metaCatalogSeen.filter((id):id is string=>typeof id==="string"):[];
 const remaining=all.filter(a=>!previous.includes(a.id));
 const page=remaining.slice(0,5);
 if(!page.length)return {text:more?"Essas são todas as aventuras disponíveis na agenda no momento. 🧡":"Ainda não encontrei aventuras futuras publicadas.",ui:{kind:"buttons",rows:[opts.catalog,opts.guides,opts.menu]},context:{metaCatalogSeen:[],offeredAgendaIds:[],offeredAgendaTitles:[],activeTrailId:"",activeTrailTitle:"",pendingAction:""}};
 const availability=await Promise.all(page.map(a=>agendaAvailability(a.id,a.max_capacity)));
 const rows:Option[]=page.map((a,i)=>catalogOption(a,i,availability[i].available));
 const seen=[...previous,...page.map(a=>a.id)];
 if(remaining.length>5)rows.push(opts.more);
 rows.push(opts.guides,opts.menu);
 return {text:profile?(profile==="beginner"?"Que legal que você quer começar! 🧡 Separei trilhas mais leves, classificadas como fáceis, com vagas disponíveis. Vamos encontrar uma que combine com você?":"Separei "+salesLabels[profile]+" com vagas disponíveis. Confira os detalhes antes de escolher. 🧡"):more?"Aqui vão mais opções! 🧡 Abra a lista ou escreva o nome da aventura.":"Bora sair da rotina? 🥾 Confira as próximas aventuras com datas, preços e vagas atualizadas.\n\nPode escolher na lista ou me escrever.",ui:{kind:"list",button:"Escolher aventura",rows},context:{salesProfile:profile,salesUnresolved:false,metaCatalogSeen:seen,offeredAgendaIds:page.map(a=>a.id),offeredAgendaTitles:page.map(a=>a.title),activeTrailId:"",activeTrailTitle:"",pendingAction:"choose_trail",customerMenuUntil:0,customerGreeted:true}};
}
async function trailDetails(id:string):Promise<Reply>{
 const a=(await catalogRows()).find(a=>a.id===id);
 if(!a)return {text:"Essa aventura não está mais na agenda pública. Vou te mostrar outras opções.",ui:{kind:"buttons",rows:[opts.catalog,opts.guides]}};
 const v=await agendaAvailability(a.id,a.max_capacity);
 const text="🥾 *"+a.title+"*\n📅 "+dateBR(a.date)+"\n💰 "+priceBR(a.price)+" por pessoa\n🎟️ "+(v.available==null?"Vagas a confirmar":v.available===0?"Esgotado":v.available+" vagas disponíveis")+(a.duration_hours?"\n⏱️ "+a.duration_hours+" h":"")+(a.distance_km?"\n📏 "+a.distance_km+" km":"")+"\n\nQuer ir nessa? Posso te ajudar com a reserva ou os detalhes.";
 const rows:Option[]=[...(v.available!=null&&v.available>0&&a.price!=null?[{id:"meta_buy:"+id,title:"Reservar vaga"}]:[]),{id:"meta_included:"+id,title:"O que está incluso"},{id:"meta_count:"+id,title:"Calcular valor"},{id:"meta_boarding:"+id,title:"Embarque e horários"},{id:"meta_details:"+id,title:"Mais detalhes"},opts.catalog,opts.guides];
 return {text,ui:{kind:"list",button:"Opções da aventura",rows},context:{activeTrailId:a.id,activeTrailTitle:a.title,pendingAction:"trail_details",participantCount:null,customerMenuUntil:0}};
}
function reservationQuestion(id:string,title:string,available:number){
 const rows:Option[]=Array.from({length:Math.min(available,5)},(_,i)=>({id:"meta_qty:"+(i+1),title:(i+1)+(i===0?" pessoa":" pessoas")}));
 if(available>5)rows.push({id:"meta_qty_other",title:"Outra quantidade"});
 return {text:"Boa escolha! 🧡 Quantas pessoas vão para *"+title+"*? Pode escolher ou me dizer por mensagem.",ui:{kind:"list" as const,rows,button:"Participantes"},context:{activeTrailId:id,activeTrailTitle:title,pendingAction:"meta_quantity",lastPurchaseTrailId:id,lastPurchaseAt:Date.now(),participantCount:null,customerMenuUntil:0}};
}
async function quoteQuestion(id:string):Promise<Reply>{
 const a=(await catalogRows()).find(a=>a.id===id);
 if(!a||a.price==null)return {text:"Qual aventura você quer consultar? Preciso confirmar o valor antes de calcular."};
 return {text:"Claro! O valor de *"+a.title+"* é "+priceBR(a.price)+" por pessoa. Quantas pessoas vão?",context:{activeTrailId:id,activeTrailTitle:a.title,pendingAction:"quote_count",participantCount:null}};
}
async function quoteTotal(id:string,count:number):Promise<Reply>{
 const a=(await catalogRows()).find(a=>a.id===id);
 if(!a||a.price==null)return {text:"Não consegui confirmar o valor dessa aventura. Qual outra opção você gostaria de consultar?"};
 if(!Number.isSafeInteger(count)||count<1||count>20)return {text:"Me diga um número inteiro de participantes, de 1 a 20, por favor.",context:{pendingAction:"quote_count"}};
 const v=await agendaAvailability(id,a.max_capacity);
 const enough=v.available!=null&&v.available>=count;
 return {text:"Para "+count+(count===1?" pessoa":" pessoas")+" em *"+a.title+"*, o valor base fica em *"+priceBR(Number(a.price)*count)+"*."+(!enough?"\nNão consigo confirmar essa quantidade de vagas agora.": "\nQuer continuar com a reserva?"),context:{activeTrailId:id,activeTrailTitle:a.title,pendingAction:enough?"quote_ready":"quote_count",participantCount:count},...(enough?{ui:{kind:"buttons" as const,rows:[{id:"meta_quote_buy:"+id+":"+count,title:"Continuar reserva"},{id:"meta_count:"+id,title:"Alterar quantidade"}]}}:{ui:{kind:"buttons" as const,rows:[opts.guides,opts.catalog]}})};
}
async function reservationSummary(id:string,quantity:number,from:string):Promise<Reply>{
 const a=(await catalogRows()).find(x=>x.id===id);
 if(!a)return {text:"Essa aventura não está mais na agenda. Vamos escolher outra?",ui:{kind:"buttons",rows:[opts.catalog,opts.guides]}};
 const v=await agendaAvailability(a.id,a.max_capacity);
 if(!Number.isSafeInteger(quantity)||quantity<1||quantity>20||v.available==null||quantity>v.available||a.price==null)return {text:"Não consigo garantir essa quantidade agora. Temos "+(v.available==null?"vagas a confirmar":v.available+" vagas")+". Me diga outra quantidade ou fale com um guia.",ui:{kind:"buttons",rows:[{id:"meta_buy:"+id,title:"Alterar quantidade"},opts.guides]},context:{pendingAction:"meta_quantity"}};
 if(directBookingEnabled(from))return {...await beginDirectBooking(from,a,quantity),context:{activeTrailId:id,activeTrailTitle:a.title,lastPurchaseTrailId:id,lastPurchaseAt:Date.now(),participantCount:quantity,pendingAction:"booking_auth"}};
 return {text:"Não consegui iniciar a reserva pelo WhatsApp neste momento. Nenhuma cobrança foi gerada. Tente novamente ou fale com um guia.",ui:{kind:"buttons",rows:[{id:"meta_buy:"+id,title:"Tentar novamente"},opts.guides]},context:{activeTrailId:id,activeTrailTitle:a.title,pendingAction:"trail_details",participantCount:quantity}};
}
const adminRows:Option[]=[{id:"meta_admin_sales",title:"Relatório financeiro"},{id:"meta_admin_van",title:"Lista de passageiros"},{id:"meta_admin_insurance",title:"Lista do seguro"},{id:"meta_admin_logout",title:"Encerrar acesso"},opts.menu];
function adminMenu(text:string):Reply{return {text,ui:{kind:"list",button:"Gerenciamento",rows:adminRows},restricted:true};}
async function conciergeReply(m:Incoming,text:string,context:Record<string,unknown>,focus?:string):Promise<Reply|null>{
 const trails=(await conciergeTrails(12)).filter(isNiviCatalogAdventure);
 const activeId=typeof context.activeTrailId==="string"?context.activeTrailId:undefined;
 const r=await askConcierge({text:redactIvaSecret(text),trails,activeId,history:Array.isArray(context.niviHistory)?context.niviHistory:[],name:m.name,focus});
 if(!r)return null;
 const t=r.trail;
 const asksRegion=Boolean(t)&&/\bregi[aã]o\b/i.test(r.text)&&parseBoardingPoints(t!.meeting_point).length>1;
 const ctx:Record<string,unknown>={niviHistory:pushHistory(context.niviHistory,redactIvaSecret(text),r.text),customerGreeted:true,customerMenuUntil:0,...(t?{activeTrailId:t.id,activeTrailTitle:t.title,pendingAction:asksRegion?"boarding_region":"trail_details"}:{})};
 const rows:Option[]=t?[...(t.available!=null&&t.available>0&&t.price!=null?[{id:"meta_buy:"+t.id,title:"Reservar vaga"}]:[]),{id:"meta_trail:"+t.id,title:"Ver detalhes"},opts.guides].slice(0,3):[];
 return {text:r.text,context:ctx,...(t&&!asksRegion&&r.text.length<=1024?{ui:{kind:"buttons" as const,rows}}:{})};
}
async function boardingFor(id:string,text:string,context:Record<string,unknown>,m:Incoming):Promise<Reply|null>{
 const a=await findAgendaById(id);
 if(!a)return null;
 const points=parseBoardingPoints(a.meeting_point);
 const near=nearestBoarding(points,text);
 const back={kind:"buttons" as const,rows:[{id:"meta_buy:"+a.id,title:"Reservar vaga"},{id:"meta_trail:"+a.id,title:"Voltar à aventura"},opts.guides]};
 if(near){const msg=nearestMessage(a.title,near);return {text:msg,ui:back,context:{activeTrailId:a.id,activeTrailTitle:a.title,pendingAction:"trail_details",niviHistory:pushHistory(context.niviHistory,redactIvaSecret(text),msg)}};}
 if(context.pendingAction==="boarding_region"&&!wantsBoarding(text)){
  // Region we don't know by heart: let the model pick among the official points.
  return conciergeReply(m,text,{...context,activeTrailId:a.id},"A pessoa está dizendo onde mora para saber o ponto de embarque mais perto da TRILHA ativa. Indique UM ponto da lista oficial dessa trilha e explique em uma frase. Se não conseguir saber onde fica o lugar, pergunte o bairro ou a cidade.");
 }
 const msg=boardingMessage(a.title,points);
 return {text:msg,context:{activeTrailId:a.id,activeTrailTitle:a.title,pendingAction:points.length>1?"boarding_region":"trail_details",niviHistory:pushHistory(context.niviHistory,redactIvaSecret(text),msg)},...(points.length>1?{}:{ui:back})};
}
async function replyFor(m:Incoming, context:Record<string,unknown>, settings:Awaited<ReturnType<typeof getAssistantSettings>>):Promise<Reply> {
  if(!m.text)return {text:"Recebi sua mensagem! Por enquanto estou atendendo por texto. Pode me escrever o que você precisa? 🧡"};
  if(wantsRaceStanding(m.text)&&!raceLinkIntent(m.text))return {text:"Sua posição e seus pontos na Corrida ficam no seu perfil 🏃‍♀️🧡 Toque abaixo para ver o ranking atualizado e quanto falta para subir.",ui:{kind:"link",title:"Ver meu ranking",url:site+"/corrida/perfil"},context:{customerMenuUntil:0}};
  const explicitRecurring=/^(?:rec_|(?:meus|minhas)\s+(?:boletos|parcelas)|quitar\s|adiantar\s|antecipar\s)/i.test(m.text.trim());
  if(!explicitRecurring){const bookingReply=await handleDirectBooking(m.from,m.text,m.id,m.name);if(bookingReply)return bookingReply;}
  const recurringReply=await handleRecurring(m.from,m.text);
  if(recurringReply)return recurringReply;
  if(/^\s*\d{6}\s*$/.test(m.text))return {text:"Esse código não está ligado a nenhuma consulta ativa agora. Me diga o que você quer fazer (reservar, ver boletos…) que eu te ajudo de novo. 🧡",restricted:true};
  const privateEnabled=process.env.NIVI_META_PRIVATE_ENABLED==="true"&&isOwner(m.from);
  const actor=m.from+"@s.whatsapp.net";
  let text=m.text;
  const command=normalizeCustomerText(text);
  const owner=isOwner(m.from);
  const adminActor=owner?IVA_OWNER_JID:actor;
  const adminEnabled=process.env.NIVI_META_ADMIN_ENABLED==="true";
  const adminCommands:Record<string,string>={meta_admin_sales:"relatório financeiro",meta_admin_van:"lista de passageiros",meta_admin_insurance:"lista do seguro",meta_admin_logout:"sair admin"};
  const mappedAdmin=adminCommands[text];
  if(mappedAdmin)text=mappedAdmin;
  const auth=parseAdminEmailCommand(text,owner);
  const adminMenuRequested=text==="meta_admin_menu"||/^(?:nivi\s+)?(?:menu admin|administrador|gerenciamento administrativo)$/.test(command);
  const adminIntent=adminMenuRequested||Boolean(auth)||Boolean(mappedAdmin)||/\b(?:admin|relatorio|financeiro|lucro|faturamento|passageiros|lista (?:da van|do seguro))\b/.test(normalizeCustomerText(text))||Boolean(context.pendingAdminList);
  if(adminIntent){
    if(!owner)return {text:"Acesso administrativo indisponível nesta conversa.",restricted:true};
    if(!adminEnabled)return {text:"O gerenciamento administrativo foi preparado. Para liberar com segurança, o responsável precisa substituir as chaves da Meta e ativar o acesso no ambiente de testes.",restricted:true};
    const identity=await resolveIvaAdminIdentity(adminActor);
    if(!identity?.id||identity.role!=="owner")return {text:"Acesso administrativo não autorizado.",restricted:true};
    const authText=adminMenuRequested?"Nivi acesso admin":text;
    const result=await handleAdminEmailCommand(adminActor,authText,false);
    if(result){
      const active=await hasPersistentWhatsAppAdminSession(adminActor,"operations");
      return active&&auth?.kind!=="logout"?adminMenu(result):{text:result,restricted:true,context:{pendingAdminList:null}};
    }
    if(!await hasPersistentWhatsAppAdminSession(adminActor,requiredIvaAdminPermission(text)))return {text:"Para consultar o gerenciamento, confirme sua identidade primeiro.",ui:{kind:"buttons",rows:[{id:"meta_admin_menu",title:"Autenticar acesso"}]},restricted:true};
    const answer=await answerBot({actorId:adminActor,actorName:m.name,channel:"meta:"+adminActor,text,isAdmin:true,adminIdentityVerified:true,adminRole:"owner",siteUrl:site,memory:context});
    return {text:answer.text,restricted:true,context:answer.memory,...(answer.text.length<=900&&!answer.memory?.pendingAdminList?{ui:{kind:"buttons" as const,rows:[{id:"meta_admin_menu",title:"Menu administrativo"},{id:"meta_admin_logout",title:"Encerrar acesso"}]}}:{})};
  }
  if(text==="meta_main_menu")return {text:greeting(m.name),ui:mainMenu(m.from),context:{customerMenuUntil:Date.now()+300000,activeMenu:null,metaCatalogSeen:[],pendingAction:"",pendingAdminList:null}};
  if(text==="meta_catalog_more"||/^(?:ver mais|mais trilhas|mais aventuras)$/.test(command))return catalogPage(context,true);
  if(text==="meta_catalog_start")return catalogPage({...context,salesProfile:null},false);
  if(text==="meta_qty_other")return {text:"Me fala quantas pessoas vão com você, por favor.",context:{pendingAction:"meta_quantity"}};
  const quantity=quantityIntent(text);
  const activeId=typeof context.activeTrailId==="string"?context.activeTrailId:"";
  const awaitingQuantity=["meta_quantity","quote_count","participant_count"].includes(String(context.pendingAction));
  if(awaitingQuantity&&activeId&&quantity?.kind==="ambiguous")return {text:"Só para eu não entender errado: você quis dizer "+quantity.choices[0]+" ou "+quantity.choices[1]+" pessoas? Me diga a quantidade inteira de participantes, por favor."};
  if(awaitingQuantity&&activeId&&quantity?.kind==="valid")return context.pendingAction==="meta_quantity"?reservationSummary(activeId,quantity.count,m.from):quoteTotal(activeId,quantity.count);
  if(asksPreviousPurchase(text)){
   const all=await catalogRows();const prior=all.find(a=>a.id===context.lastPurchaseTrailId)||all.find(a=>a.id===activeId);
   if(prior)return {text:"Estávamos falando de *"+prior.title+"*, dia "+dateBR(prior.date)+". "+(context.lastPurchaseTrailId===prior.id?"Você tinha iniciado a reserva.":"Essa foi a última aventura selecionada.")+" Quer retomar?",context:{activeTrailId:prior.id,activeTrailTitle:prior.title,pendingAction:"resume_offer"},ui:{kind:"buttons",rows:[{id:"meta_buy:"+prior.id,title:"Retomar reserva"},{id:"meta_trail:"+prior.id,title:"Ver detalhes"}]}};
   return {text:"Não encontrei uma aventura anterior que ainda esteja na agenda. Você lembra o nome ou o destino?"};
  }
  const quoted=/^meta_quote_buy:([0-9a-f-]{36}):(\d{1,2})$/i.exec(text);
  if(quoted)return reservationSummary(quoted[1],Number(quoted[2]),m.from);
  if(activeId&&wantsQuote(text))return quoteQuestion(activeId);
  if(activeId&&context.pendingAction==="quote_ready"&&(affirmative(text)||wantsPurchase(text))&&typeof context.participantCount==="number")return reservationSummary(activeId,context.participantCount,m.from);
  if(activeId&&context.pendingAction==="resume_offer"&&affirmative(text)){
   const a=(await catalogRows()).find(a=>a.id===activeId);if(a){const v=await agendaAvailability(a.id,a.max_capacity);if(v.available!=null&&v.available>0&&a.price!=null)return reservationQuestion(a.id,a.title,v.available);}
  }
  const guide=resolveGuideContact(text);
  if(guide==="menu")return {text:"Claro! 🧡 Com quem você quer falar?",ui:{kind:"buttons",rows:[{id:"meta_guide_nivia",title:"Nívea"},{id:"meta_guide_wellington",title:"Wellington"},opts.menu]},context:{customerMenuUntil:0,metaGuideMenu:true}};
  if(guide==="nivia"||guide==="wellington")text=guide==="nivia"?"meta_guide_nivia":"meta_guide_wellington";
  const reserveIntent=wantsPurchase(text);
  if(reserveIntent||context.pendingAction==="choose_purchase_trail"){
    const all=await catalogRows();
    const mentioned=all.find(x=>normalizeCustomerText(text).includes(normalizeCustomerText(x.title)));
    const numbered=context.pendingAction==="choose_purchase_trail"&&/^[1-5]$/.test(command)&&Array.isArray(context.offeredAgendaIds)?context.offeredAgendaIds[Number(command)-1]:undefined;
    const a=all.find(x=>x.id===(mentioned?.id||numbered||(reserveIntent?activeId:"")));
    if(a){const v=await agendaAvailability(a.id,a.max_capacity);if(v.available!=null&&v.available>0&&a.price!=null){const q=/\b(\d{1,2})\s+(?:pessoas?|participantes?|vagas?)\b/.exec(command);return q?reservationSummary(a.id,Number(q[1]),m.from):reservationQuestion(a.id,a.title,v.available);}return {text:"Não consigo confirmar vagas e valor para essa aventura agora. Posso te mostrar outras ou chamar um guia.",ui:{kind:"buttons",rows:[opts.catalog,opts.guides]}};}
    if(reserveIntent){const r=await catalogPage({...context,salesProfile:null},false);return {...r,text:"Claro! Qual aventura você quer reservar? Pode dizer o nome ou escolher na lista.",context:{...r.context,pendingAction:"choose_purchase_trail"}};}
  }
  if(text==="meta_guide_nivia"||text==="meta_guide_wellington"){
    const nivia=text==="meta_guide_nivia",url=nivia?"https://wa.me/5531998793939":"https://wa.me/5531972479895";
    return {text:"Toque abaixo para conversar diretamente com "+(nivia?"a Nívea":"o Wellington")+".",ui:{kind:"link",title:nivia?"Chamar Nívea":"Chamar Wellington",url},context:{metaGuideMenu:false}};
  }
  const trailAction=/^meta_(trail|buy|included|count|details|boarding):([0-9a-f-]{36})$/i.exec(text);
  if(trailAction){
    const [,kind,id]=trailAction;
    if(kind==="trail"&&context.pendingAction==="choose_purchase_trail"){const a=(await catalogRows()).find(a=>a.id===id);if(a){const v=await agendaAvailability(id,a.max_capacity);if(v.available!=null&&v.available>0&&a.price!=null)return reservationQuestion(id,a.title,v.available);}}
    if(kind==="trail")return trailDetails(id);
    if(kind==="count")return quoteQuestion(id);
    const a=(await catalogRows()).find(a=>a.id===id);
    if(!a)return {text:"Essa aventura não está mais disponível na agenda pública.",ui:{kind:"buttons",rows:[opts.catalog,opts.guides]}};
    if(kind==="boarding"){const b=await boardingFor(a.id,"",{...context,pendingAction:""},m);if(b)return b;}
    if(kind==="included"){const c=await conciergeReply(m,"O que está incluso nessa viagem?",{...context,activeTrailId:a.id},"A pessoa tocou no botão 'O que está incluso' da TRILHA ativa. Responda só sobre ela.");if(c)return c;}
    if(kind==="buy"){
      const v=await agendaAvailability(a.id,a.max_capacity);
      if(v.available==null||v.available<1||a.price==null)return {text:"Não consigo confirmar vagas e valor para esta reserva. Consulte outra aventura ou fale com um guia.",ui:{kind:"buttons",rows:[opts.catalog,opts.guides]}};
      return reservationQuestion(a.id,a.title,v.available);
    }
    const r=await runIvaAgent({agent:"vendas",actorJid:actor,verified:false,siteUrl:site,text:kind==="included"?"O que está incluso":kind==="boarding"?"Quais são os pontos e horários de embarque?":"Detalhes",activeTrailId:a.id,activeTrailTitle:a.title,pendingAction:"trail_details"});
    return {text:r.text,context:r.context, ...(r.text.length<=1000?{ui:{kind:"buttons" as const,rows:[{id:"meta_trail:"+id,title:"Voltar à aventura"},opts.guides]}}:{})};
  }
  if(context.pendingAction==="choose_trail"&&/^[1-5]$/.test(text)&&Array.isArray(context.offeredAgendaIds)){
    const id=context.offeredAgendaIds[Number(text)-1];
    if(typeof id==="string")return trailDetails(id);
  }
  if(activeId&&!text.startsWith("meta_")&&(context.pendingAction==="boarding_region"||wantsBoarding(text))){const b=await boardingFor(activeId,text,context,m);if(b)return b;}
  const action=resolveCustomerAction(text,typeof context.customerMenuUntil==="number"&&context.customerMenuUntil>Date.now()&&!context.activeMenu);
  if(/^(?:menu|opcoes|inicio|ajuda)$/.test(command))return {text:"Claro! Como prefere seguir?",ui:mainMenu(m.from),context:{customerMenuUntil:Date.now()+300000,activeMenu:null}};
  if(isSocialGreeting(text)||isCustomerGreeting(text)){
   const recognized=await recognizeContact(m.from);
   const verified=await verifiedBookingGreetingClient(m.from);
   const display=firstName(m.name);
   const name=verified?.firstName||display||(recognized?.firstName||"");
   const active=context.activeTrailId?(await catalogRows()).find(a=>a.id===context.activeTrailId):undefined;
   const lastTrail=verified&&!active?await lastVerifiedPastAdventure(verified.id):null;
   return {text:conversationalGreeting({name,returning:context.customerGreeted===true,known:Boolean(recognized),lastTrail,activeTrail:active?.title,pending:context.pendingAction}),restricted:Boolean(lastTrail),context:{customerGreeted:true,customerMenuUntil:0,activeMenu:null,...(!active?{activeTrailId:"",activeTrailTitle:"",pendingAction:""}:{})}};
  }
  if(activeId&&affirmative(text)&&context.pendingAction==="trail_details")return {text:"Você quer reservar essa aventura ou saber mais detalhes?",ui:{kind:"buttons",rows:[{id:"meta_buy:"+activeId,title:"Reservar vaga"},{id:"meta_details:"+activeId,title:"Mais detalhes"}]}};
  if(action==="guide")return {text:"Claro! 🧡 Com qual dos nossos guias você prefere conversar?",ui:{kind:"buttons",rows:[{id:"meta_guide_nivia",title:"Nívea"},{id:"meta_guide_wellington",title:"Wellington"},opts.menu]},context:{customerMenuUntil:0,metaGuideMenu:true}};
  if(!text.startsWith("meta_")&&wantsToBrowse(text))return catalogPage({...context,salesProfile:null},false);
  if(!text.startsWith("meta_")&&!isSensitiveCustomerInput(text)&&!/\b(?:meu|minha|minhas|meus)\s+(?:cadastro|conta|reserva|reservas|pagamento|saldo|perfil|pontos|dados|compra)\b/i.test(text)){
    const c=await conciergeReply(m,text,context);
    if(c)return c;
  }
  const profile=salesProfile(text);
  if(profile)return catalogPage({...context,salesProfile:profile},false);
  if(action==="trails"||action==="prices"||isPublicCatalogQuestion(text)&&!/\b(?:cachoeira|leve|dificil|facil|janeiro|dezembro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|familia|mais barata|mais cara)\b/.test(command))return catalogPage({...context,salesProfile:null},false);
  if(action==="account"&&!privateEnabled)return {text:"Você pode consultar sua conta e reservas com segurança pelo site oficial.",ui:{kind:"link",url:site+"/perfil",title:"Minha conta"}};
  if(action)text=customerActionText(action);
  const sensitive=isSensitiveCustomerInput(text)||/\b(?:meu|minha|minhas|meus)\s+(?:cadastro|conta|reserva|reservas|pagamento|saldo|perfil|pontos|dados|indicacao|compra)\b/i.test(text);
  if(!privateEnabled&&sensitive)return {text:"Para proteger seus dados, posso consultar seus boletos após autenticação. Para outras informações pessoais, consulte sua conta pelo site: "+site+"/perfil."};
  const catalog=(await listUpcomingAgendas(20)).filter(isNiviCatalogAdventure);
  const named=matchShortAgendaTitle(text,catalog)||matchMentionedAgendaTitle(text,catalog);
  if(named&&normalizeCustomerText(text)===normalizeCustomerText(named.title))return trailDetails(named.id);
  const routed=shouldUsePrivateTrailSupervisor(text,false,context);
  const semantic=!routed&&!named&&!sensitive?await inferPublicCustomerIntent(text,catalog,typeof context.activeTrailId==="string"?context.activeTrailId:undefined):null;
  const selected=selectIvaAgent(text);
  if(routed||named||semantic||selected==="vendas"||["pos_venda","fidelizacao","crm","memoria"].includes(selected)){
    let verified=false;
    if(privateEnabled){
      const {data,error}=await createSupabaseAdmin().from("whatsapp_client_identities").select("client_id,verified_at,consented_at").eq("whatsapp_jid",actor).maybeSingle();
      if(error)throw new Error("identity_lookup_failed");
      verified=Boolean(data?.client_id&&data.verified_at&&data.consented_at);
    }
    const agent=["pos_venda","fidelizacao","crm","memoria","resultados","moderacao"].includes(selected)?selected:"vendas";
    const prior=context as IvaConversationContext;
    const result=await runIvaAgent({...prior,agent,actorJid:actor,text:semantic?.text||text,verified,adminAuthorized:false,approvedExternalAction:false,siteUrl:site,...(named?{activeTrailId:named.id,activeTrailTitle:named.title}: {})});
    if(result.status==="ok"&&result.source){
      const ctx={...(result.context||{}),customerGreeted:true,customerMenuUntil:0};
      const id=result.context?.activeTrailId;
      if(result.context?.pendingAction==="checkout"&&id&&result.text.includes(site+"/agenda/")){
        const a=(await catalogRows()).find(x=>x.id===id);
        if(a){const v=await agendaAvailability(id,a.max_capacity);if(v.available!=null&&v.available>0&&a.price!=null)return reservationQuestion(id,a.title,v.available);}
        return {text:"Não consegui confirmar vagas para esta aventura. Consulte a agenda.",ui:{kind:"buttons",rows:[opts.catalog,opts.guides]}};
      }
      if(result.context?.pendingAction==="choose_trail"&&result.context.offeredAgendaIds?.length){
        const all=await catalogRows();const ids=result.context.offeredAgendaIds;
        const rows:Option[]=ids.slice(0,5).flatMap(id=>{const a=all.find(x=>x.id===id);return a?[{id:"meta_trail:"+a.id,title:a.title,description:dateBR(a.date)+" · "+priceBR(a.price)}]:[];});
        if(rows.length)return {text:"Achei algumas opções que combinam com o que você procura! 🧡 Escolha na lista ou me diga o nome.",context:ctx,ui:{kind:"list",button:"Escolher aventura",rows:[...rows,opts.catalog,opts.guides]}};
      }
      if(id&&result.context?.pendingAction==="trail_details"&&result.text.length<=1024)return {text:result.text,context:ctx,ui:{kind:"buttons",rows:[{id:"meta_trail:"+id,title:"Opções da trilha"},opts.guides,opts.catalog]}};
      if(/não encontrei|não consegui|não tenho essa informação|não foi possível/i.test(result.text))return {text:result.text+"\n\nSe preferir, nossos guias podem te ajudar.",context:{...ctx,salesUnresolved:true},ui:{kind:"buttons",rows:[opts.guides,opts.catalog]}};
      return {text:result.text,context:ctx};
    }
    if(result.status==="needs_identity")return {text:"Para proteger seus dados, consulte sua conta no site oficial: "+site+"/perfil."};
  }
  if(privateEnabled){
    const result=await answerBot({actorId:actor,actorName:m.name,channel:"meta:"+actor,text,isAdmin:false,adminIdentityVerified:false,siteUrl:site,assistantGuidance:[settings.personality_prompt,settings.training_notes].filter(Boolean).join("\n\n"),memory:context});
    return {text:result.text,context:{...(result.memory||{}),customerGreeted:true,customerMenuUntil:0}};
  }
  const ai=await generateWhatsAppAiReply(redactIvaSecret(text),"Você é Nivi, assistente virtual do Mais Trilha. Responda em português brasileiro informal, acolhedor e didático, em frases curtas. Responda ao que foi perguntado sem repetir apresentações nem menus, use no máximo dois emojis, não invente dados, não revele dados privados. Perguntas livres são bem-vindas. Faça venda consultiva: pergunte experiência, data ou preferência somente quando necessário, recomende opções reais, explique benefícios sem prometer segurança, não invente desconto, urgência, vagas ou preço. Se não souber, diga isso e ofereça falar com um guia. Para a agenda, ofereça "+site+"/agenda.");
  const unresolved=!ai||/não (?:sei|encontrei|consegui|tenho)|não posso confirmar|falar com um guia/i.test(ai);
  return {text:ai||"Não entendi muito bem o que você quis dizer. Pode me explicar de outro jeito? Se preferir, posso chamar um guia. 🧡",context:{customerGreeted:true,salesUnresolved:unresolved},...(unresolved?{ui:{kind:"buttons" as const,rows:[opts.catalog,opts.guides]}}:{})};
}

export async function drainCloudInbox(limit=4) {
  if(process.env.NIVI_META_INBOX_ENABLED!=="true")return;
  const db=createSupabaseAdmin();
  for(let i=0;i<limit;i++){
    const {data,error}=await db.rpc("nivi_meta_claim_test");
    if(error)throw new Error("claim_failed");
    const row=(Array.isArray(data)?data[0]:data) as Row|undefined;
    if(!row?.event_key)return;
    let state="failed",code:string|null=null,providerId:string|null=null;
    try {
      const m=JSON.parse(decryptAssistantContent(row.ciphertext)) as Incoming;
      if(!allowed(m.from)||Date.now()-m.timestamp>=24*3600000){code="recipient_or_window";state="ignored";}
      else {
        const settings=await getAssistantSettings();
        if(!settings.enabled){state="ignored";code="assistant_disabled";}
        else {
          // Display the official typing indicator while computing the reply.
          void graph({messaging_product:"whatsapp",status:"read",message_id:m.id,typing_indicator:{type:"text"}});
          const actor=m.from+"@s.whatsapp.net";
          const conversation=await openWhatsAppConversation({channel:"meta-test:"+actor,participantJid:actor,participantName:m.name});
          if(!conversation?.id)throw new Error("conversation_unavailable");
          const current=(conversation.context||{}) as Record<string,unknown>;
          const recovered=Object.keys(current).length?{}:await previousCommercialMemory("meta-test:"+actor,actor,conversation.id);
          const ctx={...recovered,...current};
          await recordWhatsAppConversationMessage(conversation.id,"inbound",redactIvaSecret(m.text),m.kind);
          const closeRequested=isNiviFarewell(m.text)||(ctx.awaitingMoreHelp===true&&isNiviNoMoreHelp(m.text));
          const reply:Reply=closeRequested?{text:niviFarewellText(conversationEvaluationUrl(conversation.evaluation_token,site),process.env.NIVI_GOOGLE_REVIEW_URL),restricted:true,closeReason:"cliente_encerrou",context:{awaitingMoreHelp:false,pendingAction:null,activeTrailId:null,activeTrailTitle:null,participantCount:null}}:(await niviKeywordReply(m.from,m.text).catch(()=>null))??await replyFor(m,ctx,settings);
          if(!closeRequested&&ctx.awaitingMoreHelp===true)reply.context={awaitingMoreHelp:false,...reply.context};
          try{
            const base={id:m.id,from:m.from};
            await recordNiviSalesEvent({...base,kind:"inbound"});
            if(!reply.restricted){
             const agendaId=typeof reply.context?.activeTrailId==="string"&&/^[0-9a-f-]{36}$/i.test(reply.context.activeTrailId)?reply.context.activeTrailId:undefined;
             const profile=salesProfile(m.text)||undefined;
             if(agendaId||profile)await recordNiviSalesEvent({...base,kind:"interest",agendaId,profile});
             if(resolveGuideContact(m.text))await recordNiviSalesEvent({...base,kind:"handoff"});
             if(reply.context?.salesUnresolved)await recordNiviSalesEvent({...base,kind:"unresolved"});
             if(reply.context?.pendingAction==="meta_quantity")await recordNiviSalesEvent({...base,kind:"booking",agendaId});
            }
          }catch{console.warn("[Nivi sales] interaction log failed");}
          const text=reply.text.slice(0,4096);
          const plain={messaging_product:"whatsapp",recipient_type:"individual",to:m.from,type:"text",text:{preview_url:false,body:text}};
          const ui=reply.ui||(reply.menu?mainMenu(m.from):undefined);
          let sent=await graph(ui&&text.length<=1024?menuPayload(m.from,text,ui):plain);
          // Retry as plain text only on a definitive interactive rejection, not a timeout.
          if(ui&&text.length<=1024&&sent.state==="rejected"){
            const fallback=ui.kind==="link"?text+"\n\n"+ui.url:text+"\n\n"+ui.rows.map(o=>o.title+(o.description?" — "+o.description:"")).join("\n");
            sent=await graph({...plain,text:{preview_url:false,body:fallback.slice(0,4096)}});
          }
          state=sent.state;
          try{await recordNiviSalesEvent({id:m.id,from:m.from,kind:"response",outcome:state});}catch{console.warn("[Nivi sales] response log failed");}
          if(sent.state==="accepted"){providerId=sent.id;if(!providerId){state="uncertain";code="missing_receipt";}else{
            await recordWhatsAppConversationMessage(conversation.id,"outbound",text);
            await updateWhatsAppConversationContext(conversation.id,{...recovered,...(reply.context||{}),customerGreeted:true,lastUserMessage:redactIvaSecret(m.text).slice(0,500),lastAssistantResponse:reply.restricted?"[resposta protegida]":text.slice(0,1000)});
            if(reply.closeReason){await Promise.all([clearDirectBooking(m.from),clearRecurringSession(m.from)]);await closeWhatsAppConversation(conversation.id,reply.closeReason);}
          }}else code=sent.code;
        }
      }
    } catch {code="processing_failed";}
    const scrubbed=JSON.parse(decryptAssistantContent(row.ciphertext)) as Incoming;
    const scrubbedCipher=encryptAssistantContent(JSON.stringify({...scrubbed,text:redactIvaSecret(scrubbed.text)}));
    const result=await db.from(table).update({state,delivery_code:code,provider_message_id:providerId,processed_at:new Date().toISOString(),ciphertext:scrubbedCipher||row.ciphertext}).eq("event_key",row.event_key).eq("state","processing");
    if(result.error)throw new Error("finish_failed");
    try{const m=JSON.parse(decryptAssistantContent(row.ciphertext)) as Incoming;await drainCloudPurchases(m.from);}catch{console.error("[Nivi Cloud] purchase notification drain failed");}
  }
}
