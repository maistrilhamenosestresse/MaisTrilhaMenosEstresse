import "server-only";
import {createSupabaseAdmin} from "@/lib/server/supabase-admin";
import {checkoutMaintenanceEnabled,CHECKOUT_MAINTENANCE_MESSAGE} from "@/lib/checkout-maintenance";
import {createRecurringCharge,providerLink,uuid} from "@/lib/server/recurring-payments";
import {monthlyTrailQuote,MONTHLY_TRAIL_TERMS} from "@/lib/monthly-trail";
import {NextResponse} from "next/server";

export async function executeMonthlyTrailCheckout(principal:{id:string},input:{reserva_ids?:string[];monthly_count?:number;monthly_day?:string;monthly_deadline?:string;monthly_total_cents?:number;monthly_terms?:string;coupon_code?:string;checkout_source?:string;use_cashback?:boolean;use_points?:boolean}){
 const fail=(error:string,status=409)=>NextResponse.json({error},{status,headers:{"Cache-Control":"no-store"}});
 if(checkoutMaintenanceEnabled())return fail(CHECKOUT_MAINTENANCE_MESSAGE,503);
 if(!process.env.INFINITEPAY_API_KEY?.trim())return fail("Cobrança automática indisponível.",503);
 if(input.coupon_code||input.checkout_source==="app"||input.use_cashback||input.use_points)return fail("O Pix parcelado mensal não acumula com cupons ou benefícios.",400);
 const ids=input.reserva_ids;
 if(!Array.isArray(ids)||ids.length<1||ids.length>20||ids.some(id=>!uuid(id))||new Set(ids).size!==ids.length||!Number.isInteger(input.monthly_count)||input.monthly_terms!==MONTHLY_TRAIL_TERMS)return fail("Seleção ou aceite do parcelamento inválido.",400);
 const db=createSupabaseAdmin();
 const {data:rows,error}=await db.from("reservas").select("id,agenda_id,checkout_owner_id,checkout_batch_id,status_pagamento,purchase_channel").in("id",ids);
 if(error||!rows||rows.length!==ids.length||rows.some(r=>r.checkout_owner_id!==principal.id||r.purchase_channel!=="site"||r.status_pagamento!=="pendente")||new Set(rows.map(r=>r.agenda_id)).size!==1||new Set(rows.map(r=>r.checkout_batch_id)).size!==1)return fail("Reserve uma aventura por vez para usar Pix parcelado.");
 const {data:a,error:ae}=await db.from("agendas").select("id,date,price,monthly_pix_enabled").eq("id",rows[0].agenda_id).maybeSingle();
 if(ae||!a?.monthly_pix_enabled||!Number.isFinite(Number(a.price))||Number(a.price)<=0)return fail("Esta aventura não aceita Pix parcelado.");
 const total=Math.round(Number(a.price)*100)*ids.length;
 const q=monthlyTrailQuote(a.date,total);
 const count=Number(input.monthly_count);
 if(count<2||count>q.max||input.monthly_total_cents!==total||input.monthly_day!==q.day||input.monthly_deadline!==q.deadline)return fail("As condições mudaram. Confira o valor e os vencimentos antes de continuar.");
 const {data:plan,error:pe}=await db.rpc("trail_create_monthly_plan",{p_owner:principal.id,p_ids:ids,p_count:count,p_day:q.day,p_total:total,p_deadline:q.deadline,p_terms:MONTHLY_TRAIL_TERMS,p_channel:"site",p_reminders:false});
 if(pe||!uuid(plan?.planId)){console.warn("[monthly checkout] plan rejected",pe?.code);return fail("Não foi possível registrar o parcelamento. Confira suas reservas antes de tentar novamente.");}
 const result={success:true,provider:"MONTHLY_PIX",planId:plan.planId,schedule:plan.schedule};
 if(!uuid(plan.firstId))return NextResponse.json({...result,redirectUrl:null});
 try{const charge=await createRecurringCharge(principal.id,plan.planId,[plan.firstId]);return NextResponse.json({...result,redirectUrl:providerLink(charge.url)});}
 catch{ return NextResponse.json({...result,redirectUrl:null,notice:"Seu plano foi registrado. Consulte Meus boletos no perfil para retomar a primeira cobrança sem duplicar a reserva."}); }
}
