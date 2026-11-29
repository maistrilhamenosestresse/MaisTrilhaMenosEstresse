import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";
nextEnv.loadEnvConfig(process.cwd(),true);
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const owner="553172479895@s.whatsapp.net";
const knownPhones=new Set(["553172479895","5531972479895"]);
const {data,error}=await db.from("iva_admin_identities").select("phone_e164,whatsapp_jid,role,active");
if(error){console.log(JSON.stringify({error:error.code||"query_failed"}));process.exitCode=1;}else{
const rows=data||[];
console.log(JSON.stringify({total:rows.length,active:rows.filter(r=>r.active).length,exactOwner:rows.filter(r=>r.active&&r.role==="owner"&&r.whatsapp_jid===owner).length,ownerPhoneCandidates:rows.filter(r=>r.active&&r.role==="owner"&&knownPhones.has(String(r.phone_e164||"").replace(/\D/g,""))&&!r.whatsapp_jid).length,otherActive:rows.filter(r=>r.active&&r.whatsapp_jid!==owner&&!knownPhones.has(String(r.phone_e164||"").replace(/\D/g,""))).length}));
}
for(const table of ["iva_whatsapp_admin_grants","iva_whatsapp_admin_sessions"]){const r=await db.from(table).select("whatsapp_jid",{count:"exact",head:true});console.log(JSON.stringify({table,accessible:!r.error,count:r.count,error:r.error?.code}));}
