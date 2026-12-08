import {randomBytes} from "node:crypto";
import {NextResponse} from "next/server";
import {requireAuthenticatedUser,resolveAuthenticatedClient} from "@/lib/server/auth";
import {assertSameOrigin,readJsonBody} from "@/lib/server/request";
import {createSupabaseAdmin} from "@/lib/server/supabase-admin";
import {corridaPhone} from "@/lib/server/corrida-referral";
import { kickNiviTemplates } from "@/lib/server/nivi-templates/outbox";

function databaseUnavailable(error:{code?:string;message?:string}|null){
 const msg=String(error?.message||"");
 return ["42P01","42703","PGRST205","PGRST204"].includes(String(error?.code||""))||/schema cache|does not exist|could not find/i.test(msg);
}
export async function POST(request:Request){
  kickNiviTemplates();
 const origin=assertSameOrigin(request);if(origin)return origin;
 const auth=await requireAuthenticatedUser();if(auth.response)return auth.response;
 const parsed=await readJsonBody<{acceptRules?:boolean;ref?:string}>(request,1000);if(parsed.response)return parsed.response;
 if(parsed.data.acceptRules!==true)return NextResponse.json({error:"Aceite das regras obrigatório"},{status:400});
 const client=await resolveAuthenticatedClient(auth.user);
 if(!client)return NextResponse.json({error:"Sua conta está conectada, mas o cadastro de participante ainda não foi localizado. Conclua seu cadastro no site."},{status:403,headers:{"Cache-Control":"no-store"}});
 const digits=String(client.phone||"").replace(/\D/g,"");
 const phone=corridaPhone(digits);
 if(!/^55[1-9][0-9]{9,10}$/.test(phone))return NextResponse.json({error:"Atualize o número do WhatsApp no seu cadastro."},{status:400});
  const db=createSupabaseAdmin();
 if(process.env.CORRIDA_INTEGRATION_V2_ENABLED==="true"){
   const {data:code,error}=await db.rpc("corrida_accept_rules",{p_client_id:client.id,p_phone:phone,p_name:String(client.full_name||"").trim().slice(0,100)});
   if(error||typeof code!=="string")return NextResponse.json({error:"Não foi possível ativar a inscrição. Confira o vínculo do WhatsApp com a equipe.",reason:"activation_failed"},{status:503});
   return NextResponse.json({ok:true,referralCode:code,referralUrl:new URL("/cadastro?ref="+encodeURIComponent(code),process.env.NODE_ENV==="production"&&process.env.NEXT_PUBLIC_SITE_URL?process.env.NEXT_PUBLIC_SITE_URL:request.url).toString()},{headers:{"Cache-Control":"no-store"}});
 }
 const {data:existing,error:lookupError}=await db.from("corrida_competitors").select("id,client_id,referral_code").eq("phone_e164",phone).maybeSingle();
 if(lookupError){
   console.error("[corrida] consulta de inscrição falhou",{code:lookupError.code,message:lookupError.message});
   return NextResponse.json({error:databaseUnavailable(lookupError)?"A corrida ainda está em configuração: faltam tabelas no banco de dados. Seu login está correto e você não precisa se cadastrar novamente.":"Não foi possível consultar a inscrição. Tente novamente em instantes.",reason:databaseUnavailable(lookupError)?"migration_pending":"database_error"},{status:503});
 }
 if(existing&&existing.client_id!==client.id){
   return NextResponse.json({error:"Este WhatsApp já está vinculado a outro cadastro. Solicite uma conferência à administração.",reason:"phone_conflict"},{status:409});
 }
 let competitor=existing;
 if(!competitor){
   const code=randomBytes(7).toString("hex").toUpperCase();
   const {data,error}=await db.from("corrida_competitors").insert({name:String(client.full_name||"").trim().slice(0,100),phone_e164:phone,client_id:client.id,referral_code:code,terms_accepted_at:new Date().toISOString(),referral_link_created_at:new Date().toISOString()}).select("id,referral_code,client_id").single();
   if(error){
     console.error("[corrida] falha ao criar inscrição",{code:error.code,message:error.message});
     if(error.code==="23505"){
       const {data:duplicate}=await db.from("corrida_competitors").select("id,client_id,referral_code").eq("phone_e164",phone).maybeSingle();
       if(duplicate&&duplicate.client_id===client.id)competitor=duplicate;
       else return NextResponse.json({error:"Este WhatsApp já está vinculado a outro cadastro. Solicite uma conferência à administração.",reason:"phone_conflict"},{status:409});
     }else return NextResponse.json({error:databaseUnavailable(error)?"O banco da corrida ainda precisa ser configurado. Avise a administração.":"Não foi possível concluir a inscrição. Tente novamente ou avise a administração.",reason:databaseUnavailable(error)?"migration_pending":"database_error"},{status:503});
   }else{
     competitor=data;
     await db.from("corrida_audit_log").insert({event_type:"competitor_registered",competitor_id:data.id,details:{source:"authenticated_client"}});
   }
 }
 if(!competitor)return NextResponse.json({error:"Não foi possível recuperar sua inscrição."},{status:503});
  const {error:acceptError}=await db.from("corrida_competitors").update({terms_accepted_at:new Date().toISOString()}).eq("id",competitor.id).eq("client_id",client.id).is("terms_accepted_at",null);
 if(acceptError)return NextResponse.json({error:"Não foi possível registrar o aceite das regras."},{status:503});
 return NextResponse.json({ok:true,referralCode:competitor.referral_code,referralUrl:new URL("/cadastro?ref="+encodeURIComponent(competitor.referral_code),process.env.NODE_ENV==="production"&&process.env.NEXT_PUBLIC_SITE_URL?process.env.NEXT_PUBLIC_SITE_URL:request.url).toString()},{headers:{"Cache-Control":"no-store"}});
}
