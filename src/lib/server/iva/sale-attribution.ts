import "server-only";
import {createHash,randomBytes} from "node:crypto";
import {createSupabaseAdmin} from "@/lib/server/supabase-admin";
export const IVA_LINK_COOKIE="iva_checkout_link";
export const IVA_LINK_MAX_AGE=7*24*60*60;
export const isIvaLinkToken=(token:unknown):token is string=>typeof token==="string"&&/^[A-Za-z0-9_-]{43}$/.test(token);
export const hashIvaLink=(token:string)=>createHash("sha256").update(token).digest("hex");
export const attributionEnabled=()=>process.env.IVA_SALES_ATTRIBUTION_ENABLED==="true";
export function readIvaLinkCookie(request:Request){
 const raw=(request.headers.get("cookie")||"").split(";").map(s=>s.trim()).find(s=>s.startsWith(IVA_LINK_COOKIE+"="))?.slice(IVA_LINK_COOKIE.length+1);
 return isIvaLinkToken(raw)?raw:null;
}
export async function createIvaCheckoutLink(input:{url:string;agendaId:string;clientId:string;jid:string;conversationId:string;deliveryKey:string}){
 if(!attributionEnabled())return null;
 const url=new URL(input.url);
 if(url.protocol!=="https:"||url.pathname!=="/agenda/"+input.agendaId)return null;
 const token=randomBytes(32).toString("base64url");
 const {data,error}=await createSupabaseAdmin().rpc("iva_issue_checkout_link",{p_hash:hashIvaLink(token),p_conversation:input.conversationId,p_jid:input.jid,p_client:input.clientId,p_agenda:input.agendaId,p_delivery:input.deliveryKey});
 if(error||data!==true)return null;
 return new URL("/api/iva/reservation-link?token="+token,url.origin).toString();
}
export async function attributeReservationBatch(request:Request,clientId:string,batchId:string,reservationIds:string[]){
 if(!attributionEnabled())return 0;
 const token=readIvaLinkCookie(request);if(!token)return 0;
 const {data,error}=await createSupabaseAdmin().rpc("iva_link_reservation_batch",{p_hash:hashIvaLink(token),p_client:clientId,p_batch:batchId,p_reservations:reservationIds});
 if(error)throw error;
 return Number(data||0);
}
export async function saleAttributionReport(since:string){
 if(!attributionEnabled())return null;
 const {data,error}=await createSupabaseAdmin().rpc("iva_report_sale_attribution",{p_since:since});
 if(error)throw error;
 return data as {issuedLinks:number;openedLinks:number;startedCheckouts:number;confirmedConversions:number;confirmedReservations:number;confirmedClients:number;revenue:number;byAgenda:{label:string;count:number;revenue:number}[]};
}