import {NextResponse} from "next/server";
import {createSupabaseAdmin} from "@/lib/server/supabase-admin";
import {attributionEnabled,hashIvaLink,isIvaLinkToken,IVA_LINK_COOKIE,IVA_LINK_MAX_AGE} from "@/lib/server/iva/sale-attribution";
export const dynamic="force-dynamic";
export async function GET(request:Request){
 const token=new URL(request.url).searchParams.get("token");
 if(!attributionEnabled()||!isIvaLinkToken(token))return NextResponse.redirect(new URL("/agenda",request.url),303);
 const {data:agenda,error}=await createSupabaseAdmin().rpc("iva_open_checkout_link",{p_hash:hashIvaLink(token)});
 if(error||typeof agenda!=="string"||!/^[0-9a-f-]{36}$/i.test(agenda))return NextResponse.redirect(new URL("/agenda",request.url),303);
 const response=NextResponse.redirect(new URL("/agenda/"+agenda,request.url),303);
 response.cookies.set(IVA_LINK_COOKIE,token,{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",path:"/",maxAge:IVA_LINK_MAX_AGE});
 response.headers.set("cache-control","no-store");response.headers.set("referrer-policy","no-referrer");
 return response;
}