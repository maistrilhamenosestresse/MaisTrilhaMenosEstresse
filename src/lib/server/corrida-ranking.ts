import { createSupabaseAdmin } from "@/lib/server/supabase-admin";

export type RaceParticipant = {id:string;name:string};
export type RaceScore = {competitor_id:string;points:number};
export function buildCorridaRanking(participants:RaceParticipant[],scores:RaceScore[],ownId:string){
 const totals=new Map(participants.map(p=>[p.id,0]));
 for(const s of scores)if(totals.has(s.competitor_id))totals.set(s.competitor_id,totals.get(s.competitor_id)!+Number(s.points));
 const ordered=participants.map(p=>({...p,points:totals.get(p.id)||0})).sort((a,b)=>b.points-a.points||a.id.localeCompare(b.id));
 const ranked=ordered.map((p,i)=>({id:p.id,name:p.name.trim().split(/\s+/)[0]||"Aventureiro",points:p.points,position:i>0&&p.points===ordered[i-1].points?ordered.findIndex(x=>x.points===p.points)+1:i+1}));
 return {total:ranked.length,ownPosition:ranked.find(p=>p.id===ownId)?.position??null,top:ranked.slice(0,20).map(({id,...p})=>({...p,isMe:id===ownId}))};
}
export async function getCorridaRanking(ownId:string){
 const db=createSupabaseAdmin(),participants:RaceParticipant[]=[],scores:RaceScore[]=[];
 for(let offset=0;offset<100000;offset+=500){
   const {data,error}=await db.from("corrida_competitors").select("id,name").not("terms_accepted_at","is",null).not("client_id","is",null).order("id").range(offset,offset+499);
   if(error)throw error;participants.push(...(data||[]));
   if((data||[]).length<500)break;
   if(offset===99500)throw Error("Ranking exceeds safe limit");
 }
 for(let offset=0;offset<100000;offset+=500){
   const {data,error}=await db.from("corrida_score_events").select("competitor_id,points").order("id").range(offset,offset+499);
   if(error)throw error;scores.push(...(data||[]));
   if((data||[]).length<500)break;
   if(offset===99500)throw Error("Score ledger exceeds safe limit");
 }
 return buildCorridaRanking(participants,scores,ownId);
}