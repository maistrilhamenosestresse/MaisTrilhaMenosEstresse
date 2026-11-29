import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";
nextEnv.loadEnvConfig(process.cwd(), true);
const e = process.env;
const base = e.WA_AKG_API_URL?.replace(/\/$/, "");
if (!["http://localhost:3001","http://127.0.0.1:3001"].includes(base) || e.WA_AKG_SESSION_ID !== "MaisTrilhas2023") throw new Error("Gateway local esperado");
const headers = { "X-API-Key": e.WA_AKG_API_KEY };
const groups = (e.CORRIDA_GROUP_JIDS || "").split(",").map(x=>x.trim()).filter(x=>x.endsWith("@g.us"));
const result = { groups: [], admins: {}, nvidia: {}, webhooks: {} };
const api = async route => {
  const response = await fetch(base+route,{headers,redirect:"manual",signal:AbortSignal.timeout(12000)});
  return { http: response.status, body: await response.json().catch(()=>({})) };
};
for (const jid of groups) {
  try {
    const r = await api("/api/groups/"+encodeURIComponent(e.WA_AKG_SESSION_ID)+"/"+encodeURIComponent(jid));
    const rows = r.body?.data?.participants || r.body?.participants;
    result.groups.push({ http:r.http, participants:Array.isArray(rows)?rows.length:null,
      withPhone:Array.isArray(rows)?rows.filter(x=>/^[0-9]+@s\.whatsapp\.net$/.test(typeof x==="string"?x:String(x?.id||x?.jid||""))).length:null });
  } catch {result.groups.push({error:"consulta falhou"});}
}
const availableGroups=await api("/api/groups/"+encodeURIComponent(e.WA_AKG_SESSION_ID));
result.groupDiscovery={http:availableGroups.http,total:Array.isArray(availableGroups.body?.data)?availableGroups.body.data.length:null,
  matching:Array.isArray(availableGroups.body?.data)?availableGroups.body.data.filter(g=>/mais.?trilha|menos.?estresse/i.test(String(g.subject))).map(g=>({subject:g.subject,configured:groups.includes(g.jid),jid:g.jid})):[], soleGroup:Array.isArray(availableGroups.body?.data)&&availableGroups.body.data.length===1?{subject:availableGroups.body.data[0].subject,configured:groups.includes(availableGroups.body.data[0].jid)}:null};
const db = createClient(e.NEXT_PUBLIC_SUPABASE_URL,e.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const settings = await db.from("ai_assistant_settings").select("enabled,monitoring_enabled").eq("id",true).maybeSingle();
result.runtime={provider:e.WHATSAPP_PROVIDER,monitorOnly:e.CORRIDA_MONITOR_ONLY==="true",queueEnabled:e.IVA_PERSISTENT_QUEUE_ENABLED==="true",settings:settings.data||null};
const a = await db.from("iva_admin_identities").select("active,role,whatsapp_jid,whatsapp_lid,phone_e164");
const owner = "553172479895@s.whatsapp.net";
result.admins = a.error?{error:a.error.code}:{ total:a.data.length,active:a.data.filter(x=>x.active).length,activeOwnerJid:a.data.filter(x=>x.active&&x.whatsapp_jid===owner&&x.role==="owner").length,activeOtherJid:a.data.filter(x=>x.active&&x.whatsapp_jid&&x.whatsapp_jid!==owner).length };
const inventory = await db.from("ai_group_participants").select("id",{count:"exact",head:true});
result.inventory = inventory.error?{error:inventory.error.code}:{count:inventory.count};
const w = await api("/api/webhooks/"+encodeURIComponent(e.WA_AKG_SESSION_ID));
const hook = w.body?.data?.find(x=>x.name==="IVaMaisTrilha"&&x.isActive);
if (hook) {
  const logs=await api("/api/webhooks/"+encodeURIComponent(e.WA_AKG_SESSION_ID)+"/"+encodeURIComponent(hook.id)+"/logs");
  const list=Array.isArray(logs.body?.data)?logs.body.data:logs.body?.data?.logs;
  result.webhooks={http:logs.http,logs:Array.isArray(list)?list.length:null,events:Array.isArray(list)?list.reduce((a,x)=>{const key=String(x.event)+":"+String(x.status);a[key]=(a[key]||0)+1;return a},{}):{}};
}
try {
  const u=new URL(e.NVIDIA_NIM_BASE_URL||"https://integrate.api.nvidia.com/v1");
  if(u.protocol!=="https:"||u.hostname!=="integrate.api.nvidia.com") throw new Error("NVIDIA host inesperado");
  const response=await fetch(u.href.replace(/\/$/,"")+"/chat/completions",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+e.NVIDIA_API_KEY},body:JSON.stringify({model:e.NVIDIA_NIM_MODEL||"openai/gpt-oss-20b",messages:[{role:"user",content:"Responda apenas: OK."}],max_tokens:350,temperature:0}),redirect:"manual",signal:AbortSignal.timeout(25000)});
  const data=await response.json().catch(()=>({}));
  result.nvidia={http:response.status,model:e.NVIDIA_NIM_MODEL||"openai/gpt-oss-20b",responded:!!data.choices?.[0]?.message?.content};
  if (!response.ok) {
    const models=await fetch(u.href.replace(/\/$/,"")+"/models",{headers:{"Authorization":"Bearer "+e.NVIDIA_API_KEY},redirect:"manual",signal:AbortSignal.timeout(15000)});
    const m=await models.json().catch(()=>({}));
    result.nvidia.catalog={http:models.status,candidates:Array.isArray(m.data)?m.data.map(x=>x.id).filter(id=>/gpt-oss|nemotron|qwen|mistral|llama/i.test(id)).slice(0,35):[]};
  }
} catch (error) {result.nvidia={error:error.name};}
console.log(JSON.stringify(result,null,2));
