import nextEnv from "@next/env";
import {createClient} from "@supabase/supabase-js";
nextEnv.loadEnvConfig(process.cwd(),true);
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const emails=(process.env.ADMIN_EMAILS||"").split(",").map(x=>x.trim().toLowerCase()).filter(Boolean);
const jid="553172479895@s.whatsapp.net";
const {data:ident,error:ie}=await db.from("whatsapp_client_identities").select("client_id,verified_at").eq("whatsapp_jid",jid).not("verified_at","is",null).maybeSingle();
const {data:clients,error:ce}=await db.from("clients").select("id,phone,email,auth_user_id").not("phone","is",null);
const phones=new Set(["553172479895","5531972479895","3172479895","31972479895"]);
const matches=(clients||[]).filter(c=>phones.has(String(c.phone||"").replace(/\D/g,""))||c.id===ident?.client_id);
const approved=[];
for(const c of matches){if(!c.auth_user_id)continue;const {data:{user},error}=await db.auth.admin.getUserById(c.auth_user_id);if(error||!user?.email_confirmed_at||!user.email)continue;const {data:p}=await db.from("profiles").select("role").eq("id",user.id).maybeSingle();if(emails.includes(user.email.toLowerCase())||user.app_metadata?.role==="admin"||p?.role==="admin")approved.push(user.id);}
console.log(JSON.stringify({configuredAdminEmailCount:emails.length,verifiedClientLink:!!ident,identityError:ie?.code,clientQueryError:ce?.code,matchingClients:matches.length,matchedConfiguredEmail:matches.filter(c=>emails.includes(String(c.email||"").toLowerCase())).length,linkedAuthAdminCount:new Set(approved).size,smtpConfigured:!!(process.env.GMAIL_USER&&process.env.GMAIL_APP_PASSWORD),rateLimitConfigured:!!process.env.RATE_LIMIT_SECRET}));
