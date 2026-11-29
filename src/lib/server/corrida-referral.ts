import {createSupabaseAdmin} from "@/lib/server/supabase-admin";
const validCode=/^[A-Z0-9]{8,16}$/;
export function corridaPhone(raw:string){const digits=raw.replace(/\D/g,"");return digits.length===10||digits.length===11?"55"+digits:digits}
export async function recordNewCorridaReferral(args:{ref:string;clientId:string;name:string;phone:string}){
 const code=args.ref.trim().toUpperCase();if(!validCode.test(code))return {recorded:false,reason:"invalid_ref"};
 const db=createSupabaseAdmin();
 const phone=corridaPhone(args.phone);
 if(!/^55[1-9][0-9]{9,10}$/.test(phone))return {recorded:false,reason:"invalid_phone"};
 const group=(process.env.CORRIDA_GROUP_JIDS||"").split(",").map(s=>s.trim()).find(s=>s.endsWith("@g.us"));
 if(!group)return {recorded:false,reason:"group_not_configured"};
  if(process.env.CORRIDA_INTEGRATION_V2_ENABLED==="true"){
   const {data,error}=await db.rpc("corrida_register_referral",{p_ref:code,p_client_id:args.clientId,p_name:args.name.trim().slice(0,100),p_phone:phone,p_group:group});
   if(error)throw error;
   return {recorded:data==="pending_group_join",reason:String(data||"server_error")};
 }
 const {data:referrer,error:refError}=await db.from("corrida_competitors").select("id,phone_e164,client_id,terms_accepted_at").eq("referral_code",code).maybeSingle();
 if(refError||!referrer||!referrer.terms_accepted_at||referrer.phone_e164===phone||referrer.client_id===args.clientId)return {recorded:false,reason:"invalid_referrer"};
 const {data:already,error:alreadyError}=await db.from("corrida_competitors").select("id").or("phone_e164.eq."+phone+",client_id.eq."+args.clientId).maybeSingle(); if(alreadyError)throw alreadyError;
 const {data:inviteAlready,error:inviteLookupError}=await db.from("corrida_invites").select("id").eq("phone_e164",phone).maybeSingle(); if(inviteLookupError)throw inviteLookupError;
 if(already||inviteAlready)return {recorded:false,reason:"already_registered"};
 const {data:competitor,error:createError}=await db.from("corrida_competitors").insert({name:args.name.trim().slice(0,100),phone_e164:phone,client_id:args.clientId,referral_code:crypto.randomUUID().replace(/-/g,"").slice(0,14).toUpperCase(),referral_link_created_at:new Date().toISOString()}).select("id").single();
 if(createError||!competitor)return {recorded:false,reason:"competitor_create_failed"};
 const {data:invite,error:inviteError}=await db.from("corrida_invites").insert({competitor_id:referrer.id,invitee_competitor_id:competitor.id,phone_e164:phone,group_jid:group,link_created_at:new Date().toISOString()}).select("id").single();
  if(inviteError||!invite){
   // Compensate only the unaccepted record created by this call; never delete an active participant.
   await db.from("corrida_competitors").delete().eq("id",competitor.id).eq("client_id",args.clientId).is("terms_accepted_at",null);
   return {recorded:false,reason:"invite_create_failed"};
 }
 await db.from("corrida_audit_log").insert({event_type:"referral_registered",competitor_id:referrer.id,invite_id:invite.id,details:{invitee_competitor_id:competitor.id,source:"new_client_registration"}});
 return {recorded:true,reason:"pending_group_join"};
}
