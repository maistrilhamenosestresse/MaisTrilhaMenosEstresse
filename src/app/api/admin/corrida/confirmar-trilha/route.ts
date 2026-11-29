import {NextResponse} from "next/server";
import {requireAdminRequest} from "@/lib/server/auth";
import {assertSameOrigin,readJsonBody} from "@/lib/server/request";
import {createSupabaseAdmin} from "@/lib/server/supabase-admin";
export async function POST(request:Request){
 const origin=assertSameOrigin(request);if(origin)return origin;
 const auth=await requireAdminRequest(request);if(auth.response)return auth.response;
 const parsed=await readJsonBody<{reservationId?:string;attendanceConfirmed?:boolean}>(request,2000);if(parsed.response)return parsed.response;
 const id=String(parsed.data.reservationId||"");
 if(!/^[0-9a-f-]{36}$/i.test(id)||parsed.data.attendanceConfirmed!==true)return NextResponse.json({error:"Informe uma reserva válida e confirme a presença real na trilha"},{status:400});
 const db=createSupabaseAdmin();
 const {data:booking}=await db.from("reservas").select("id,client_id,agenda_id,status_pagamento").eq("id",id).maybeSingle();
 if(!booking||booking.status_pagamento!=="pago")return NextResponse.json({error:"Reserva não encontrada ou pagamento não confirmado"},{status:422});
 const [{data:client},{data:agenda}]=await Promise.all([db.from("clients").select("id,phone").eq("id",booking.client_id).maybeSingle(),db.from("agendas").select("id,date").eq("id",booking.agenda_id).maybeSingle()]);
 if(!client||!agenda||String(agenda.date)>=new Date().toLocaleDateString("en-CA",{timeZone:"America/Sao_Paulo"}))return NextResponse.json({error:"A trilha precisa ter ocorrido para validar presença"},{status:422});
 const digits=String(client.phone||"").replace(/\D/g,"");
 const phone=digits.length===10||digits.length===11?"55"+digits:digits;
 const {data:competitor}=await db.from("corrida_competitors").select("id").eq("client_id",booking.client_id).eq("phone_e164",phone).not("terms_accepted_at","is",null).maybeSingle();
 if(!competitor)return NextResponse.json({error:"WhatsApp da reserva não corresponde a participante inscrito"},{status:404});
 const {data:added,error}=await db.from("corrida_score_events").upsert({competitor_id:competitor.id,event_kind:"trip_completed",source_key:"trip:"+id,points:30,details:{reservation_id:id,agenda_id:agenda.id,attendance_confirmed_by:auth.user.id}},{onConflict:"source_key",ignoreDuplicates:true}).select("id").maybeSingle();
 if(error)return NextResponse.json({error:"Falha ao registrar pontos"},{status:500});
 if(added)await db.from("corrida_audit_log").insert({event_type:"trip_attendance_verified",competitor_id:competitor.id,details:{reservation_id:id,agenda_id:agenda.id,admin_id:auth.user.id}});
 return NextResponse.json({ok:true,awarded:Boolean(added),points:added?30:0});
}
