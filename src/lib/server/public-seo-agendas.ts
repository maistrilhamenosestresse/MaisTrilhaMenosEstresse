import "server-only";
import {cache} from "react";
import {createClient} from "@supabase/supabase-js";
const columns = "id,title,date,price,description,meeting_point,images,video_url,requirements,max_capacity,duration_hours,distance_km,difficulty,accepted_payment_methods,taxa_gratis,infinitepay_options";
function client(){const url=process.env.NEXT_PUBLIC_SUPABASE_URL;const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;return url && key ? createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}}) : null;}
export const todayBR=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo"}).format(new Date());
export const isIndexableAdventure=(a:{title:string,date:string})=>a.date>=todayBR()&&!/^(?:teste|test|demo|homologa(?:ção|cao))(?:\s|$)/i.test(a.title.trim());
export const publicAdventure=cache(async(id:string)=>{
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return null;
 const db=client();if(!db)return null;
 const {data,error}=await db.from("agendas").select(columns).eq("id",id).maybeSingle();
 return error?null:data;
});
export async function publicAdventureLinks(){
 const db=client();if(!db)return [];
 const {data,error}=await db.from("agendas").select("id,title,date").gte("date",todayBR()).order("date");
 if(error)return [];
 return (data||[]).filter(isIndexableAdventure);
}

export async function publicUpcomingAdventures(){
 const db=client();if(!db)return [];
 const {data,error}=await db.from("agendas").select("id,title,date,price,images,flyer_url,meeting_point,max_capacity,difficulty,accepted_payment_methods,taxa_gratis,duration_hours,distance_km,infinitepay_options").gte("date",todayBR()).order("date");
 if(error)return [];
 return data||[];
}
export async function publicSiteMaintenance(){
 const db=client();if(!db)return true;
 const {data,error}=await db.from("settings").select("maintenance_mode").single();
 return Boolean(error||data?.maintenance_mode);
}
