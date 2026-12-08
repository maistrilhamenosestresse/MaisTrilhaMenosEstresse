import {requireAdminUser} from "@/lib/server/auth";
import {assertSameOrigin,readJsonBody} from "@/lib/server/request";
import {createSupabaseAdmin} from "@/lib/server/supabase-admin";
import {sendRecurringReminder} from "@/lib/server/iva/recurring-reminders";
import {notifyRecurringGuidePayment} from "@/lib/server/iva/guide-payment-alerts";
import {listPlans,uuid,providerLink,setRecurringCancellation,retryRecurringCharge} from "@/lib/server/recurring-payments";
import {searchRecurringClients} from "@/lib/server/admin-recurring-client-search";
import { kickNiviTemplates, enqueueNiviTemplate } from "@/lib/server/nivi-templates/outbox";
import { brMoney } from "@/lib/server/nivi-templates/catalog";
export const dynamic="force-dynamic";
export async function GET(request:Request){
 const auth=await requireAdminUser();if(auth.response)return auth.response;
 try{const search=new URL(request.url).searchParams.get("q")?.trim().slice(0,80);
 if(search&&search.length>=2){const {data,error}=await createSupabaseAdmin().from("clients").select("id,full_name").ilike("full_name","%"+search.replace(/[\\%_]/g,x=>"\\"+x)+"%").order("full_name").limit(25);if(error)throw error;return Response.json({clients:data});}
 const plans=await listPlans();const ids=[...new Set(plans.map(p=>p.client_id))];const {data:clients,error}=ids.length?await createSupabaseAdmin().from("clients").select("id,full_name,photo_url").in("id",ids):{data:[],error:null};if(error)throw error;const {data:agendas,error:ae}=await createSupabaseAdmin().from("agendas").select("id,title,date").order("date",{ascending:false}).limit(100);if(ae)throw ae;
 return Response.json({plans,clients,agendas});
 }catch{return Response.json({error:"Não consegui consultar os pagamentos."},{status:503});}
}
export async function POST(request:Request){
  kickNiviTemplates();
 const origin=assertSameOrigin(request);if(origin)return origin;
 const auth=await requireAdminUser();if(auth.response)return auth.response;
 const parsed=await readJsonBody<Record<string,unknown>>(request,20000);if(parsed.response)return parsed.response;
 const d=parsed.data,db=createSupabaseAdmin();
 try{
  if(d.action==="search_clients"){
   if(typeof d.query!=="string")return Response.json({error:"Busca inválida."},{status:400});
   try{return Response.json({clients:await searchRecurringClients(d.query)},{headers:{"Cache-Control":"no-store"}});}catch{return Response.json({error:"Não consegui buscar os clientes."},{status:503});}
  }
  if(d.action==="send_reminder"){
   if(!uuid(d.id)||d.confirmed!==true)throw Error("Confirme o envio do lembrete.");
   const result=await sendRecurringReminder(d.id,auth.user.id);
   return Response.json({ok:result.state==="accepted",...result});
  }
  if(d.action==="retry_charge"){
   if(!uuid(d.id)||d.confirmed!==true)throw Error("Confirme que o pagamento anterior não foi efetuado.");
   const result=await retryRecurringCharge(d.id,{actorId:auth.user.id});
   return Response.json({ok:true,url:result.url});
  }
  if(d.action==="cancel_charge"||d.action==="resume_charge"){
   if(!uuid(d.id)||d.confirmed!==true)throw Error("Confirme a alteração da cobrança.");
   await setRecurringCancellation(d.id,d.action==="cancel_charge",{actorId:auth.user.id});
   if(d.action==="cancel_charge")try{const {data:o}=await db.from("nivi_recurring_orders_test").select("id,plan_id,client_id,amount_cents").eq("id",d.id).maybeSingle();const {data:pl}=o?await db.from("nivi_recurring_plans_test").select("title").eq("id",o.plan_id).maybeSingle():{data:null};if(o&&pl)await enqueueNiviTemplate({key:"cobranca_cancelada:"+o.id,template:"nivi_cobranca_cancelada",clientId:o.client_id,vars:{referencia:pl.title,valor:brMoney(o.amount_cents)}});}catch{console.error("[Nivi templates] cobranca_cancelada enqueue failed");}
   return Response.json({ok:true});
  }
  if(d.action==="edit_installment"){
   const due=String(d.due||""),amount=Number(d.amountCents);
   if(!uuid(d.id)||!Number.isSafeInteger(amount)||amount<100||amount>100000000||!/^\d{4}-\d{2}-\d{2}$/.test(due)||!Number.isFinite(Date.parse(due+"T00:00:00Z"))||new Date(due+"T00:00:00Z").toISOString().slice(0,10)!==due)throw Error("Confira o valor e o vencimento.");
   const {error}=await db.rpc("nivi_admin_recurring_edit_test",{p_id:d.id,p_due:due,p_amount:amount,p_actor:auth.user.id});
   if(error)throw Error("Só é possível editar valores e datas de parcelas em aberto sem cobrança emitida.");
   return Response.json({ok:true});
  }
  if(d.action==="delete_installment"||d.action==="delete_plan"){
   if(!uuid(d.id)||d.confirmed!==true)throw Error("Confirme a exclusão.");
   const {error}=await db.rpc("nivi_admin_recurring_delete_test",{p_id:d.id,p_plan:d.action==="delete_plan",p_actor:auth.user.id});
   if(error)throw Error("Não é possível excluir parcelas pagas ou com link emitido. Concilie a cobrança primeiro.");
   return Response.json({ok:true});
  }
  if(d.action==="manual_paid"){
   const ref=String(d.receipt||"").trim(),method=String(d.method||""),amount=Number(d.amountCents),charged=Number(d.chargedCents);
   if(!uuid(d.id)||d.confirmed!==true||ref.length<8||ref.length>150||!["pix","credit_card","other"].includes(method)||!Number.isSafeInteger(amount)||amount<100||!Number.isSafeInteger(charged)||charged<amount||charged>200000000)throw Error("Confira a referência, a forma e os valores do pagamento.");
   const {data,error}=await db.rpc("nivi_admin_recurring_paid_test",{p_id:d.id,p_ref:ref,p_method:method,p_amount:amount,p_charged:charged,p_actor:auth.user.id});
   if(error||!data?.id)throw Error("Baixa recusada. Verifique se o pagamento já foi registrado, se o valor corresponde à cobrança ou se ela ainda está sendo criada.");
   try{await notifyRecurringGuidePayment(data.id,data.manual===true);}catch{console.warn("[Nivi] Aviso de baixa manual não registrado");}
   return Response.json({ok:true});
  }
  if(d.action==="due"){
   const due=String(d.due||"");
   if(!uuid(d.id)||!/^\d{4}-\d{2}-\d{2}$/.test(due)||!Number.isFinite(Date.parse(due+"T00:00:00Z"))||new Date(due+"T00:00:00Z").toISOString().slice(0,10)!==due)throw Error("Vencimento inválido.");
   const {error}=await db.rpc("nivi_recurring_due_test",{p_id:d.id,p_due:due,p_actor:auth.user.id});if(error)throw Error("Só é possível editar parcelas em aberto que ainda não tenham cobrança vinculada.");return Response.json({ok:true});
  }
  if(d.action==="link"||d.action==="paid"){
   if(!uuid(d.id))throw Error("Parcela inválida.");
   const link=d.action==="link"?providerLink(d.link):null,receipt=d.action==="paid"?String(d.receipt||"").trim():null;
   if(d.action==="link"&&!link||d.action==="paid"&&(d.confirmed!==true||!receipt||receipt.length<8||receipt.length>200))throw Error("Confirme o link ou a referência real do pagamento.");
   const {error}=await db.rpc("nivi_manual_recurring_test",{p_id:d.id,p_link:link,p_receipt:receipt,p_actor:auth.user.id});if(error)throw Error("Não foi possível atualizar a parcela.");if(d.action==="paid"){try{await notifyRecurringGuidePayment(d.id,true);}catch{console.warn("[Nivi] Aviso de baixa manual não registrado");}}return Response.json({ok:true});
  }
  if(d.action!=="create"||!uuid(d.clientId))throw Error("Selecione um cliente.");
  const title=String(d.title||"").trim(),cents=Number(d.totalCents),count=Number(d.count),due=String(d.due||"");
  if(title.length<3||title.length>120||!Number.isSafeInteger(cents)||!Number.isInteger(count)||count<1||count>60||cents<count*100||cents>100000000||!/^\d{4}-\d{2}-\d{2}$/.test(due)||!Number.isFinite(Date.parse(due+"T00:00:00Z"))||new Date(due+"T00:00:00Z").toISOString().slice(0,10)!==due)throw Error("Confira o valor, número de parcelas e vencimento.");
  if(d.mode!=="pix_manual"&&(d.mode!=="checkout"||d.acceptCard!==true))throw Error("Confirme a modalidade de pagamento.");
  const {data,error}=await db.rpc("nivi_create_recurring_test",{p_client:d.clientId,p_title:title,p_total:cents,p_count:count,p_due:due,p_mode:d.mode,p_reminders:d.reminders===true,p_actor:auth.user.id});if(error)throw Error("Não foi possível criar o plano. Confira o cliente e a data.");return Response.json({ok:true,id:data});
 }catch(e){return Response.json({error:e instanceof Error?e.message:"Falha ao salvar."},{status:400});}
}
