import {readJsonBody} from "@/lib/server/request";
import {uuid,verifyRecurringPayment} from "@/lib/server/recurring-payments";
import { kickNiviTemplates } from "@/lib/server/nivi-templates/outbox";
export const dynamic="force-dynamic";
export async function POST(request:Request){
  kickNiviTemplates();
 const p=await readJsonBody<Record<string,unknown>>(request,100000);if(p.response)return p.response;
 const order=p.data.order_nsu,transaction=String(p.data.transaction_nsu||""),slug=String(p.data.invoice_slug||"");
 if(!uuid(order)||!/^[a-zA-Z0-9._:-]{1,150}$/.test(transaction)||!/^[a-zA-Z0-9._:-]{1,150}$/.test(slug))return Response.json({error:"Invalid identifiers"},{status:400});
 try{return Response.json({success:true,paid:await verifyRecurringPayment({order,transaction,slug})});}catch{return Response.json({error:"Verification failed"},{status:400});}
}
