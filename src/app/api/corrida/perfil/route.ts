import {NextResponse} from "next/server";
import {requireAuthenticatedUser,resolveAuthenticatedClient} from "@/lib/server/auth";
import {createSupabaseAdmin} from "@/lib/server/supabase-admin";
import {getCorridaRanking} from "@/lib/server/corrida-ranking";
export async function GET(){
 const auth=await requireAuthenticatedUser();if(auth.response)return auth.response;
 const client=await resolveAuthenticatedClient(auth.user);
 if(!client)return NextResponse.json({registered:false,hasClient:false},{headers:{"Cache-Control":"no-store"}});
 const db=createSupabaseAdmin();
 const {data:competitor,error}=await db.from("corrida_competitors").select("id,name,referral_code,created_at,terms_accepted_at").eq("client_id",client.id).maybeSingle();
 if(error)return NextResponse.json({error:"Falha ao consultar perfil"},{status:503});
 if(!competitor||!competitor.terms_accepted_at)return NextResponse.json({registered:false,hasClient:true,pendingTerms:Boolean(competitor)},{headers:{"Cache-Control":"no-store"}});
 const [invites,scores]=await Promise.all([db.from("corrida_invites").select("status,created_at,confirmed_at",{count:"exact"}).limit(1000).eq("competitor_id",competitor.id),db.from("corrida_score_events").select("event_kind,points",{count:"exact"}).limit(1000).eq("competitor_id",competitor.id)]);
 if(invites.error||scores.error||(invites.count??0)>(invites.data?.length??0)||(scores.count??0)>(scores.data?.length??0))return NextResponse.json({error:"Falha ao consultar pontuação"},{status:503});
 const confirmed=(invites.data||[]).filter(x=>x.status==="confirmed").length;
 const ranking=await getCorridaRanking(competitor.id).catch(()=>null);
 const purchaseSummary=process.env.CORRIDA_INTEGRATION_V2_ENABLED==="true"?await db.rpc("corrida_referral_purchase_summary",{p_competitor_id:competitor.id}):null;
 const referredPurchases=purchaseSummary&&!purchaseSummary.error?Number(purchaseSummary.data):null;
 const points=(scores.data||[]).reduce((n,s)=>n+Number(s.points||0),0);
 return NextResponse.json({registered:true,hasClient:true,name:competitor.name,referralUrl:"/cadastro?ref="+competitor.referral_code,points,confirmed,ranking,referredPurchases,pending:(invites.data||[]).length-confirmed,messages:(scores.data||[]).filter(x=>x.event_kind==="message").length,trips:(scores.data||[]).filter(x=>x.event_kind==="trip_completed").length},{headers:{"Cache-Control":"no-store"}});
}
