import "server-only";
import {createHash,createHmac} from "node:crypto";
import {createSupabaseAdmin} from "@/lib/server/supabase-admin";
import {requireServerEnv} from "@/lib/server/env";
const table="nivi_contract_confirmations";
export function contractRecipient(value:unknown){
 let phone=String(value||"").replace(/\D/g,"");
 if(phone.length===10||phone.length===11)phone="55"+phone;
 return /^55[1-9][0-9]{9,10}$/.test(phone)?phone:null;
}
export function confirmationOutcome(ok:boolean,status:number,code:number,id:string|null){
 if(ok&&id)return "accepted";
 if(!ok&&[132001,132015,132016].includes(code))return "retry";
 return ok||status>=500||status===429?"uncertain":"rejected";
}
export async function queueContractConfirmation(inviteId:string,phone:unknown,signedAt:string){
 const recipient=contractRecipient(phone);
 if(!recipient)return "skipped";
 const db=createSupabaseAdmin();
 const {error}=await db.from(table).upsert({invite_id:inviteId,recipient,signed_at:signedAt},{onConflict:"invite_id",ignoreDuplicates:true});
 if(error)throw error;
 return sendContractConfirmation(inviteId);
}
export async function sendContractConfirmation(inviteId:string){
 const db=createSupabaseAdmin();
 const {data,error}=await db.rpc("nivi_claim_contract_confirmation",{p_id:inviteId});
 if(error)throw error;
 const claim=data?.[0];
 if(!claim)return "skipped";
 let state="uncertain",code:string|null=null,providerId:string|null=null;
 try{
  const {data:invite,error:ie}=await db.from("contract_signing_invites").select("id,client_id,used_at").eq("id",inviteId).maybeSingle();
  if(ie)throw ie;
  if(!invite?.used_at){state="rejected";code="invite_not_signed";}
  else{
   const {data:client,error:ce}=await db.from("clients").select("full_name,phone").eq("id",invite.client_id).maybeSingle();
   const {data:contracts,error:se}=await db.from("client_contracts").select("contract_type,signed_at").eq("client_id",invite.client_id).gte("signed_at",claim.signed_at);
   if(ce||se)throw ce||se;
   if(!client||contractRecipient(client.phone)!==claim.recipient){state="rejected";code="recipient_changed";}
   else if(!["responsibility","insurance"].every(t=>contracts?.some(c=>c.contract_type===t))){state="rejected";code="contracts_missing";}
   else{
    const access=process.env.NIVI_META_ACCESS_TOKEN?.trim(),sender=process.env.NIVI_META_PHONE_NUMBER_ID?.trim(),version=process.env.NIVI_META_GRAPH_VERSION||"v27.0";
    if(!access||!sender||!/^\d+$/.test(sender)||!/^v\d{1,2}\.\d+$/.test(version)){state="retry";code="meta_config_missing";}
    else{
     const receipt=createHmac("sha256",requireServerEnv("REGISTRATION_SIGNING_SECRET")).update("nivi-contract-receipt-v1:"+inviteId).digest("base64url");
     const hash=createHash("sha256").update(receipt).digest("hex");
     const now=new Date();
     const expiry=new Date(now.getTime()+14*86400000).toISOString();
     const {error:re}=await db.from("contract_signing_invites").upsert({client_id:invite.client_id,token_hash:hash,expires_at:expiry,used_at:now.toISOString()},{onConflict:"token_hash",ignoreDuplicates:true});
     if(re)throw re;
     const firstName=String(client.full_name||"Cliente").trim().split(/\s+/)[0].slice(0,80)||"Cliente";
     const r=await fetch("https://graph.facebook.com/"+version+"/"+sender+"/messages",{method:"POST",headers:{Authorization:"Bearer "+access,"Content-Type":"application/json"},body:JSON.stringify({messaging_product:"whatsapp",recipient_type:"individual",to:claim.recipient,type:"template",template:{name:"nivi_confirmacao_contratos",language:{code:"pt_BR"},components:[{type:"body",parameters:[{type:"text",text:firstName}]},{type:"button",sub_type:"url",index:"0",parameters:[{type:"text",text:receipt}]}]}}),signal:AbortSignal.timeout(8000),redirect:"error"});
     const j=await r.json().catch(()=>null);
     providerId=typeof j?.messages?.[0]?.id==="string"?j.messages[0].id:null;
     const ec=Number(j?.error?.code||0);
     state=confirmationOutcome(r.ok,r.status,ec,providerId);
     if(state!=="accepted")code=String(ec||r.status);
    }
   }
  }
 }catch{code="transport_or_internal_unknown";}
 if(state==="retry"&&claim.attempts>=14){state="rejected";code="retry_limit:"+code;}
 const {error:ue}=await db.from(table).update({state,provider_id:providerId,error_code:code,next_attempt_at:new Date(Date.now()+12*3600000).toISOString()}).eq("invite_id",inviteId).eq("state","sending");
 if(ue)throw ue;
 return state;
}
export async function drainContractConfirmations(){
 const db=createSupabaseAdmin(),now=new Date();
 const {error:stale}=await db.from(table).update({state:"uncertain",error_code:"claim_interrupted"}).eq("state","sending").lt("claimed_at",new Date(now.getTime()-600000).toISOString());
 if(stale)throw stale;
 const {data,error}=await db.from(table).select("invite_id").in("state",["pending","retry"]).lte("next_attempt_at",now.toISOString()).lt("attempts",14).order("next_attempt_at").limit(20);
 if(error)throw error;
 const results:Record<string,number>={};
 await Promise.all((data||[]).map(async row=>{let state="error";try{state=await sendContractConfirmation(row.invite_id);}catch{}results[state]=(results[state]||0)+1;}));
 return results;
}
