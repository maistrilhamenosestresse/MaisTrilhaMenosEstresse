import "server-only";
import {createSupabaseAdmin} from "@/lib/server/supabase-admin";
import {plansTable,installmentsTable,ordersTable,providerLink,today} from "@/lib/server/recurring-payments";
import {checkoutMaintenanceEnabled} from "@/lib/checkout-maintenance";

export type ProfileBill={id:string;number:number;due:string;amount:number;status:"open"|"paid"|"overdue";paidAt:string|null;method:string|null;reference:string|null;payGroup:string[];payAmount:number;canPay:boolean;notice:string|null};
export type ProfileBillPlan={id:string;title:string;count:number;mode:string;bills:ProfileBill[]};
export async function getProfileBills(clientId:string):Promise<ProfileBillPlan[]>{
 const db=createSupabaseAdmin(),day=today(),maintenance=checkoutMaintenanceEnabled();
 const plans:ProfileBillPlan[]=[];
 for(let offset=0;;offset+=50){
  const {data,error}=await db.from(plansTable).select("id,title,installment_count,mode,archived_at,"+installmentsTable+"(id,number,due_date,amount_cents,status,order_id,manual_link,manual_method,paid_at,"+ordersTable+"(state,cancel_requested_at,capture_method,transaction_nsu))").eq("client_id",clientId).order("created_at",{ascending:false}).order("id").range(offset,offset+49);
  if(error)throw Error("bills_lookup");
  for(const p of data||[]){
   // PostgREST's dynamic select has no generated types; explicitly narrow the result.
   const plan=p as unknown as {id:string;title:string;installment_count:number;mode:string;archived_at:string|null;nivi_recurring_installments_test:Array<{id:string;number:number;due_date:string;amount_cents:number;status:string;order_id:string|null;manual_link:string|null;manual_method:string|null;paid_at:string|null;nivi_recurring_orders_test:{state:string;cancel_requested_at:string|null;capture_method:string|null;transaction_nsu:string|null}|null|Array<{state:string;cancel_requested_at:string|null;capture_method:string|null;transaction_nsu:string|null}>}>};
   const all=plan.nivi_recurring_installments_test||[],open=all.filter(i=>i.status==="open");
   const mapped:ProfileBill[]=all.filter(i=>i.status==="paid"||(!plan.archived_at&&i.status==="open")).sort((a,b)=>a.number-b.number).map(i=>{
    const order=Array.isArray(i.nivi_recurring_orders_test)?i.nivi_recurring_orders_test[0]:i.nivi_recurring_orders_test;
    const paid=i.status==="paid",group=i.order_id?open.filter(x=>x.order_id===i.order_id):[i];
    const notice=paid?null:maintenance?"Pagamentos temporariamente em manutenção.":plan.mode==="pix_manual"&&!providerLink(i.manual_link)?"Aguardando liberação do link pela equipe.":order?.cancel_requested_at?"Cancelamento solicitado. Consulte a equipe.":i.order_id&&order?.state!=="pending"?"Cobrança em conciliação. Consulte a equipe.":plan.mode==="checkout"&&!process.env.INFINITEPAY_API_KEY?.trim()?"Pagamento online temporariamente indisponível.":null;
    return {id:i.id,number:i.number,due:i.due_date,amount:i.amount_cents,status:paid?"paid":i.due_date<day?"overdue":"open",paidAt:i.paid_at,method:paid?(order?.capture_method||i.manual_method||null):null,reference:paid?(order?.transaction_nsu||null):null,payGroup:paid?[]:group.map(x=>x.id),payAmount:group.reduce((n,x)=>n+x.amount_cents,0),canPay:!paid&&!notice&&group.length>0,notice};
   });
   if(mapped.length)plans.push({id:plan.id,title:plan.title,count:plan.installment_count,mode:plan.mode,bills:mapped});
  }
  if((data||[]).length<50)break;
 }
 return plans;
}
