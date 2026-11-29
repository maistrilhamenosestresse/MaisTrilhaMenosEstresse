import { NextResponse } from "next/server";
import { requireAdminRequest } from "@/lib/server/auth";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
export const dynamic = "force-dynamic";
export async function GET(request:Request) {
 const auth=await requireAdminRequest(request);if(auth.response)return auth.response;
 const db=createSupabaseAdmin();
 const [competitors,invites,trips,logs,scores]=await Promise.all([
  db.from("corrida_competitors").select("id,name,phone_e164,referral_code,created_at,referral_link_created_at,terms_accepted_at").order("created_at",{ascending:false}).limit(1000),
  db.from("corrida_invites").select("id,competitor_id,invitee_competitor_id,phone_e164,group_jid,status,created_at,link_created_at,confirmed_at,joined_at").order("created_at",{ascending:false}).limit(5000),
  db.from("corrida_trip_points").select("id,invite_id,booking_id,points,verified_at").limit(5000),
  db.from("corrida_audit_log").select("id,event_type,competitor_id,invite_id,details,occurred_at").order("occurred_at",{ascending:false}).limit(1000),
  db.from("corrida_score_events").select("competitor_id,event_kind,points").limit(10000),
 ]);
 if(competitors.error||invites.error||trips.error||logs.error||scores.error)return NextResponse.json({error:"Migrações da corrida não aplicadas ou consulta indisponível"},{status:503});
 const owners=new Map((invites.data||[]).map(i=>[i.id,i.competitor_id]));
 const participants=(competitors.data||[]).map(c=>({...c,indications:(invites.data||[]).filter(i=>i.competitor_id===c.id&&i.status==="confirmed").length,trips:(scores.data||[]).filter(t=>t.competitor_id===c.id&&t.event_kind==="trip_completed").reduce((n,t)=>n+t.points,0),messages:(scores.data||[]).filter(t=>t.competitor_id===c.id&&t.event_kind==="message").reduce((n,t)=>n+t.points,0),points:(scores.data||[]).filter(t=>t.competitor_id===c.id).reduce((n,t)=>n+t.points,0)}));
 return NextResponse.json({participants,invites:invites.data,tripPoints:trips.data,logs:logs.data,limits:{participants:1000,invites:5000,logs:1000}});
}
