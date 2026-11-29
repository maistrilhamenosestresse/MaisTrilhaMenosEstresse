import { timingSafeEqual } from "node:crypto";
import { recoverPaidCloudPurchase } from "@/lib/server/iva/cloud-purchase";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export const maxDuration=60;
export async function POST(request:Request){
 const secret=process.env.CRON_SECRET;
 const supplied=Buffer.from(request.headers.get("authorization")||"");
 const expected=Buffer.from("Bearer "+(secret||""));
 if(!secret||supplied.length!==expected.length||!timingSafeEqual(supplied,expected))return Response.json({error:"Unauthorized"},{status:401});
 if(process.env.NIVI_META_INBOX_ENABLED!=="true")return Response.json({error:"Disabled"},{status:503});
 try{
  const body=await request.json() as {checkoutId?:string};
  return Response.json({ok:true,receipt:await recoverPaidCloudPurchase(String(body.checkoutId||""))});
 }catch{return Response.json({error:"Paid purchase recovery unavailable"},{status:503});}
}
