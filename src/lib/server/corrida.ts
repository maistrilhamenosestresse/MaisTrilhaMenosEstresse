import {createSupabaseAdmin} from "@/lib/server/supabase-admin";
import {parseCorridaParticipant} from "./corrida-group-event";
/** Only the authenticated configured gateway can call this through its webhook. */
export async function confirmCorridaGroupJoin(event:string,data:Record<string,unknown>){
 if(event!=="group.participant"||!["add","remove"].includes(String(data.action)))return {processed:0};
 const group=typeof data.jid==="string"?data.jid:"";
 const allowed=(process.env.CORRIDA_GROUP_JIDS||"").split(",").map(x=>x.trim()).filter(Boolean);
 if(!group.endsWith("@g.us")||!allowed.includes(group)||!Array.isArray(data.participants))return {processed:0};
 const db=createSupabaseAdmin();let processed=0;
 for(const item of data.participants){
   const p=parseCorridaParticipant(item);if(!p)continue;
   if(process.env.CORRIDA_INTEGRATION_V2_ENABLED==="true"){
     const {data:awarded,error}=await db.rpc("corrida_group_membership",{p_group:group,p_jid:p.jid,p_phone:p.phone,p_action:String(data.action)});
     if(error)throw error;if(awarded)processed++;
   }else if(data.action==="add"&&p.phone){
     const {data:awarded,error}=await db.rpc("corrida_confirm_join",{p_group_jid:group,p_phone_e164:p.phone});
     if(error)throw error;if(awarded)processed++;
   }
 }
 return {processed};
}