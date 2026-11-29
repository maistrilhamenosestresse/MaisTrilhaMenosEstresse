import {NextResponse} from "next/server";
import {requireAdminRequest} from "@/lib/server/auth";
import {createSupabaseAdmin} from "@/lib/server/supabase-admin";
import {decryptAssistantContent} from "@/lib/server/assistant-crypto";
import {IVA_OWNER_JID} from "@/lib/server/iva/admin-identity";
import {redactIvaSecret} from "@/lib/server/iva/redaction";
import {saleAttributionReport} from "@/lib/server/iva/sale-attribution";
export const dynamic="force-dynamic";
const norm=(s:string)=>s.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
function topic(s:string){s=norm(s);if(!s||/credencial omitida|\b(?:senha|codigo admin|acesso admin)\b/.test(s))return "omitido";for(const [label,re] of [["Embarque",/embarque|embarco/],["Itens inclusos",/inclus|alimentacao|hospedagem/],["Valores",/valor|preco|vlr|quanto|qto|custa/],["Reservas",/comprar|reservar|agendar|checkout|reserva/],["Disponibilidade",/vaga|disponibilidade/],["Atendimento humano",/guia|atendente/],["Busca de aventuras",/trilha|aventura|agenda/]] as const){if(re.test(s))return label;}return "Outros";}
export async function GET(request:Request){
 const auth=await requireAdminRequest(request);if(auth.response)return auth.response;
 const days=Number(new URL(request.url).searchParams.get("days")||30),period=[7,30,90].includes(days)?days:30,since=new Date(Date.now()-period*86400000).toISOString(),db=createSupabaseAdmin();
 try{
 const {data,error}=await db.from("whatsapp_conversations").select("id,participant_jid,participant_name,last_message_at,status").is("group_jid",null).neq("participant_jid",IVA_OWNER_JID).gte("last_message_at",since).order("last_message_at",{ascending:false}).limit(1000);
 if(error)throw error;
 const rows=data||[],ids=rows.map(r=>r.id),messages:{conversation_id:string;direction:string;content_encrypted:string|null;created_at:string}[]=[];
 for(let i=0;i<ids.length;i+=30){const r=await db.from("whatsapp_conversation_messages").select("conversation_id,direction,content_encrypted,created_at").in("conversation_id",ids.slice(i,i+30)).gte("created_at",since).order("created_at",{ascending:true}).limit(1000);if(r.error)throw r.error;if(r.data?.length===1000)return NextResponse.json({error:"Período muito amplo. Selecione um intervalo menor."},{status:422});messages.push(...(r.data||[]));}
 const agendas=await db.from("agendas").select("id,title").limit(1000);if(agendas.error)throw agendas.error;
 const titles=agendas.data||[],topics:Record<string,number>={},interests:Record<string,Set<string>>={},people=new Map<string,number>();
 let inbound=0,outbound=0,unreadable=0;const recent=rows.slice(0,30).map(r=>({id:r.id,name:r.participant_name||"Visitante",at:r.last_message_at,status:r.status,messages:[] as {direction:string;at:string;topic:string;body:string}[]}));
 for(const r of rows){let received=false;for(const m of messages.filter(x=>x.conversation_id===r.id)){let body="";try{body=redactIvaSecret(decryptAssistantContent(m.content_encrypted));}catch{unreadable++;}const t=topic(body);if(t==="omitido")continue;if(m.direction==="inbound"){received=true;inbound++;topics[t]=(topics[t]||0)+1;for(const a of titles){if(norm(body).includes(norm(a.title)))(interests[a.id]??=new Set()).add(r.participant_jid);}}else outbound++;recent.find(x=>x.id===r.id)?.messages.push({direction:m.direction,at:m.created_at,topic:t,body:body.slice(0,1000)});}if(received)people.set(r.participant_jid,(people.get(r.participant_jid)||0)+1);}
 const leads=await db.from("iva_commercial_leads").select("stage").eq("source","whatsapp_inbound").gte("updated_at",since).limit(1000);
 const attribution=await saleAttributionReport(since).catch(()=>null);
 return NextResponse.json({period,attribution,metrics:{people:people.size,returning:[...people.values()].filter(n=>n>1).length,conversations:[...people.values()].reduce((a,b)=>a+b,0),inbound,outbound,confirmedConversions:attribution?.confirmedConversions??null},topics:Object.entries(topics).map(([label,count])=>({label,count})).sort((a,b)=>b.count-a.count),interests:Object.entries(interests).map(([id,set])=>({label:titles.find(a=>a.id===id)?.title||id,count:set.size})).sort((a,b)=>b.count-a.count),recent:recent.map(r=>({...r,messages:r.messages.slice(-12)})),leadStages:leads.error?null:(leads.data||[]).reduce<Record<string,number>>((acc,r)=>{acc[r.stage]=(acc[r.stage]||0)+1;return acc;},{}),partial:rows.length===1000||titles.length===1000||leads.data?.length===1000,unreadable},{headers:{"cache-control":"no-store"}});
 }catch{return NextResponse.json({error:"Não foi possível consultar as interações."},{status:503});}
}
