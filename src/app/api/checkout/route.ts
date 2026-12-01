/* Mais Trilha Menos Estresse — checkout autenticado. */
import { NextResponse } from "next/server";
import { requireAuthenticatedUser, resolveAuthenticatedClient } from "@/lib/server/auth";
import { assertSameOrigin, readJsonBody } from "@/lib/server/request";
import { executeMonthlyTrailCheckout } from "@/lib/server/monthly-trail-checkout";
import { executeTrailCheckout, type CheckoutBody } from "@/lib/server/trail-checkout";
export const dynamic="force-dynamic";
export async function POST(request:Request){
 const originError=assertSameOrigin(request);if(originError)return originError;
 const auth=await requireAuthenticatedUser();if(auth.response)return auth.response;
 const parsed=await readJsonBody<CheckoutBody>(request,100_000);if(parsed.response)return parsed.response;
 const principal=await resolveAuthenticatedClient(auth.user);
 if(!principal)return NextResponse.json({error:"Cadastro não encontrado"},{status:403});
 if(parsed.data.payment_method==="PIX_PARCELADO")return executeMonthlyTrailCheckout(principal,parsed.data);
 return executeTrailCheckout(principal,{...parsed.data,whatsapp_payment_card:false});
}
