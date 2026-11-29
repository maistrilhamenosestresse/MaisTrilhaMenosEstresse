import { NextResponse } from "next/server";
import { requireAdminRequest } from "@/lib/server/auth";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const auth = await requireAdminRequest(request);
  if (auth.response) return auth.response;
  const url = new URL(request.url);
  const month = url.searchParams.get("month") || new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit"}).format(new Date()).slice(0,7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return NextResponse.json({error:"Mês inválido"},{status:400});
  const [year, m] = month.split("-").map(Number);
  const start = new Date(Date.UTC(year,m-1,1,3)).toISOString();
  const end = new Date(Date.UTC(year,m,1,3)).toISOString();
  const group = url.searchParams.get("group");
  const db = createSupabaseAdmin();
  let query = db.from("ai_operational_events").select("actor_id,actor_name,external_id,metadata,group_jid").eq("source","whatsapp").eq("event_type","message.received").gte("occurred_at",start).lt("occurred_at",end).order("occurred_at",{ascending:true});
  if (group) query = query.eq("group_jid",group);
  const tally = new Map<string,{name:string;messages:number}>();
  const seen = new Set<string>();
  for (let from=0;from<100000;from+=1000) {
    const {data,error} = await query.range(from,from+999);
    if(error) return NextResponse.json({error:"Falha ao consultar mensagens"},{status:500});
    for(const event of data || []) {
      if(!event.actor_id || event.metadata?.test === true) continue;
      const dedup = String(event.group_jid || "") + ":" + String(event.external_id || "");
      if(event.external_id && seen.has(dedup)) continue;
      if(event.external_id) seen.add(dedup);
      const key = String(event.group_jid || "") + ":" + event.actor_id;
      const item = tally.get(key) || {name:event.actor_name || "Participante",messages:0};
      item.messages++; tally.set(key,item);
    }
    if((data || []).length < 1000) break;
  }
  return NextResponse.json({month,group:group || null,ranking:[...tally.values()].sort((a,b)=>b.messages-a.messages).slice(0,100)});
}
