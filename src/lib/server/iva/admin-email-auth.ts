import "server-only";
import { createHmac, randomInt } from "node:crypto";
import nodemailer from "nodemailer";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
import { getAdminEmails, requireServerEnv } from "@/lib/server/env";
import { IVA_OWNER_JID, isIvaOwnerJid, resolveIvaAdminIdentity } from "./admin-identity";
import {hasPersistentWhatsAppAdminSession,type WhatsAppAdminPermission} from "./whatsapp-admin-session";

export type AdminEmailScope = "standard"|"campaigns"|"discounts";
export const adminOtpHash=(code:string)=>createHmac("sha256",requireServerEnv("RATE_LIMIT_SECRET")).update("iva-admin-email-otp:v1:"+IVA_OWNER_JID+":"+code).digest("hex");
const scopePermissions:Record<AdminEmailScope,WhatsAppAdminPermission[]>={standard:["operations","finance","support"],campaigns:["operations","finance","support","campaigns"],discounts:["operations","finance","support","campaigns","discounts"]};

export function parseAdminEmailCommand(text:string,allowBareCode=false){
 if(allowBareCode&&/^\d{8}$/.test(text.trim()))return {kind:"verify" as const,code:text.trim()};
 const value=text.trim().normalize("NFD").replace(/\p{Diacritic}/gu,"");
 const bare=value.replace(/^[\s,.:;!?/-]+/,"").replace(/^(?:nivi|iva|ia|assistente)[\s,.:;!?-]+/i,"").replace(/[.!?,;:]+$/,"").trim();
 if (/^(?:acesso admin|autenticar admin|login admin|autorizar admin)(?:\s+(?:campanhas|descontos))?$/i.test(bare)) return {kind:"request" as const,scope:(/descontos$/i.test(bare)?"discounts":/campanhas$/i.test(bare)?"campaigns":"standard") as AdminEmailScope};
 if (/^(?:codigo admin|senha admin|autorizar admin|senha)\s+/i.test(bare)) return {kind:"verify" as const,code:bare.split(/\s+/).at(-1)||""};
 if (/^(?:sair admin|encerrar acesso admin|logout admin)$/i.test(bare))return {kind:"logout" as const};
 return null;
}
async function limit(scope:string,max:number,seconds:number){
 const key=createHmac("sha256",requireServerEnv("RATE_LIMIT_SECRET")).update("iva-admin-email:"+IVA_OWNER_JID+":"+scope).digest("hex");
 const {data,error}=await createSupabaseAdmin().rpc("consume_api_rate_limit",{p_rate_key:key,p_limit:max,p_window_seconds:seconds});
 return !error&&data===true;
}
export async function resolveOwnerEmailAccount(actorId:string){
 if(!isIvaOwnerJid(actorId)||!(await resolveIvaAdminIdentity(actorId))?.id)return null;
 const db=createSupabaseAdmin();
 const {data:identity,error:ie}=await db.from("whatsapp_client_identities").select("client_id,verified_at").eq("whatsapp_jid",IVA_OWNER_JID).not("verified_at","is",null).maybeSingle();
 if(ie||!identity?.client_id||!identity.verified_at)return null;
 const {data:client,error:ce}=await db.from("clients").select("auth_user_id,email").eq("id",identity.client_id).maybeSingle();
 if(ce||!client?.auth_user_id||!client.email)return null;
 const {data:{user},error:ue}=await db.auth.admin.getUserById(client.auth_user_id);
 if(ue||!user?.email_confirmed_at||!user.email||user.email.toLowerCase()!==String(client.email).trim().toLowerCase())return null;
 const {data:profile,error:pe}=await db.from("profiles").select("role").eq("id",user.id).maybeSingle();
 if(pe||!(getAdminEmails().includes(user.email.toLowerCase())||user.app_metadata?.role==="admin"||profile?.role==="admin"))return null;
 return {id:user.id,email:user.email};
}
export async function requestOwnerEmailCode(actorId:string,scope:AdminEmailScope="standard"){
 if(process.env.IVA_ADMIN_EMAIL_AUTH_ENABLED!=="true"||!isIvaOwnerJid(actorId))return false;
 const account=await resolveOwnerEmailAccount(actorId);
 if(!account||!await limit("send-minute",1,60)||!await limit("send-window",3,900))return false;
 const db=createSupabaseAdmin(),now=new Date().toISOString();
 const code=String(randomInt(0,100_000_000)).padStart(8,"0"),hash=adminOtpHash(code);
 const expiresAt=new Date(Date.now()+300_000).toISOString();
 const {error:revoke}=await db.from("iva_whatsapp_admin_grants").update({expires_at:now}).eq("whatsapp_jid",IVA_OWNER_JID).is("consumed_at",null).gt("expires_at",now);
 if(revoke)return false;
 const {error}=await db.from("iva_whatsapp_admin_grants").insert({token_hash:hash,whatsapp_jid:IVA_OWNER_JID,permissions:scopePermissions[scope],issued_by:account.id,expires_at:expiresAt});
 if(error)return false;
 try{
  const transport=nodemailer.createTransport({service:"gmail",auth:{user:requireServerEnv("GMAIL_USER"),pass:requireServerEnv("GMAIL_APP_PASSWORD")},connectionTimeout:5000,greetingTimeout:5000,socketTimeout:8000});
  const result=await transport.sendMail({from:"Mais Trilha Menos Estresse <"+requireServerEnv("GMAIL_USER")+">",to:account.email,subject:"Código de acesso administrativo Nivi",text:"Seu código exclusivo para autenticar no WhatsApp da Nivi é: "+code+"\n\nExpira em 5 minutos. Uso único. Copie apenas os oito dígitos acima e envie no privado da Nivi.\n\nSe não solicitou, ignore. Este código não serve para entrar no painel web."});
  if(!result.accepted.length)throw new Error("email_not_accepted");
  return true;
 }catch{
  await db.from("iva_whatsapp_admin_grants").update({expires_at:new Date().toISOString()}).eq("token_hash",hash).eq("whatsapp_jid",IVA_OWNER_JID);
  return false;
 }
}
export async function verifyOwnerEmailCode(actorId:string,code:string){
 if(process.env.IVA_ADMIN_EMAIL_AUTH_ENABLED!=="true"||!isIvaOwnerJid(actorId)||!/^\d{8}$/.test(code)||!await resolveOwnerEmailAccount(actorId)||!await limit("verify-window",5,900))return false;
 const {data,error}=await createSupabaseAdmin().rpc("iva_consume_admin_grant",{p_hash:adminOtpHash(code),p_jid:IVA_OWNER_JID});
 return !error&&data===true;
}
export async function logoutOwnerEmailSession(actorId:string){
 if(!isIvaOwnerJid(actorId)||!(await resolveIvaAdminIdentity(actorId))?.id)return false;
 const db=createSupabaseAdmin(),now=new Date().toISOString();
 const [session,grants]=await Promise.all([db.from("iva_whatsapp_admin_sessions").update({expires_at:now}).eq("whatsapp_jid",IVA_OWNER_JID),db.from("iva_whatsapp_admin_grants").update({expires_at:now}).eq("whatsapp_jid",IVA_OWNER_JID).is("consumed_at",null).gt("expires_at",now)]);
 return !session.error&&!grants.error;
}
export async function handleAdminEmailCommand(actorId:string,text:string,isGroup:boolean){
 const command=parseAdminEmailCommand(text,!isGroup&&isIvaOwnerJid(actorId));if(!command)return null;
 if(isGroup||!isIvaOwnerJid(actorId))return "Acesso administrativo indisponível nesta conversa.";
 if(command.kind!=="logout"&&process.env.IVA_ADMIN_EMAIL_AUTH_ENABLED!=="true")return "Autenticação por e-mail temporariamente indisponível. Nenhum acesso foi liberado.";
 try{
  if(command.kind==="request" && (await Promise.all(scopePermissions[command.scope].map(p=>hasPersistentWhatsAppAdminSession(actorId,p)))).every(Boolean))return "Seu acesso administrativo já está ativo com essas permissões. Pode enviar o comando desejado.";
  if(command.kind==="request")return await requestOwnerEmailCode(actorId,command.scope)?"Enviei um código de 8 dígitos ao e-mail administrativo cadastrado. Ele expira em 5 minutos. Copie somente os oito dígitos e envie aqui no privado.":"Não foi possível emitir outro código agora. Se já recebeu um, use-o antes de expirar. O limite é um envio por minuto e três a cada 15 minutos.";
  if(command.kind==="verify")return await verifyOwnerEmailCode(actorId,command.code)?"Identidade confirmada. Acesso administrativo temporário liberado. Repita sua solicitação.":"Código inválido, expirado ou limite de tentativas atingido. Solicite um novo acesso quando disponível.";
  return await logoutOwnerEmailSession(actorId)?"Sessão administrativa encerrada.":"Não consegui encerrar a sessão agora.";
 }catch{return "A autenticação está temporariamente indisponível. Nenhum acesso foi liberado.";}
}
