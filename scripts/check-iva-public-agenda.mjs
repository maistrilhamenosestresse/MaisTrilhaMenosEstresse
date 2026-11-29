import nextEnv from "@next/env";
import {createClient} from "@supabase/supabase-js";
nextEnv.loadEnvConfig(process.cwd(),true);
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const today=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo"}).format(new Date());
const {data,error}=await db.from("agendas").select("id,title,date,price,description,meeting_point").gte("date",today).order("date",{ascending:true}).limit(1);
if(error){console.log({error:error.code});process.exitCode=1;}else console.log(JSON.stringify(data?.[0]||null));
