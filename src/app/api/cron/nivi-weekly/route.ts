import {createWeeklyNiviReport} from "@/lib/server/iva/sales-operations";
export const dynamic="force-dynamic";
export const maxDuration=60;
export async function GET(request:Request){
 if(!process.env.CRON_SECRET||request.headers.get("authorization")!=="Bearer "+process.env.CRON_SECRET)return Response.json({error:"Unauthorized"},{status:401});
 try{return Response.json(await createWeeklyNiviReport());}catch{return Response.json({error:"Report unavailable"},{status:503});}
}
