import {requireAuthenticatedUser,resolveAuthenticatedClient} from "@/lib/server/auth";
import {assertSameOrigin,readJsonBody} from "@/lib/server/request";
import {checkoutMaintenanceEnabled,CHECKOUT_MAINTENANCE_MESSAGE} from "@/lib/checkout-maintenance";
import {createRecurringCharge,providerLink,uuid} from "@/lib/server/recurring-payments";
import {getProfileBills} from "@/lib/server/profile-bills";
export const dynamic="force-dynamic";
export async function POST(request:Request){
 const origin=assertSameOrigin(request);if(origin)return origin;
 const auth=await requireAuthenticatedUser();if(auth.response)return auth.response;
 const client=await resolveAuthenticatedClient(auth.user);if(!client||client.auth_user_id!==auth.user.id)return Response.json({error:"Cadastro não encontrado."},{status:403});
 if(checkoutMaintenanceEnabled())return Response.json({error:CHECKOUT_MAINTENANCE_MESSAGE},{status:503});
 const parsed=await readJsonBody<{planId?:unknown;installmentId?:unknown}>(request,2048);if(parsed.response)return parsed.response;
 const {planId,installmentId}=parsed.data||{};
 if(!uuid(planId)||!uuid(installmentId))return Response.json({error:"Parcela inválida."},{status:400});
 try{
  const plan=(await getProfileBills(client.id)).find(p=>p.id===planId);
  const bill=plan?.bills.find(i=>i.id===installmentId);
  if(!bill)return Response.json({error:"Parcela não encontrada."},{status:404});
  if(!bill.canPay)return Response.json({error:bill.notice||"Essa parcela não está disponível para pagamento."},{status:409});
  const charge=await createRecurringCharge(client.id,planId,bill.payGroup);
  const url=providerLink(charge.url);if(!url)throw Error("Link de pagamento indisponível.");
  return Response.json({url},{headers:{"Cache-Control":"no-store"}});
 }catch(e){return Response.json({error:e instanceof Error&&e.message!=="bills_lookup"?e.message:"Não foi possível consultar a cobrança. Tente novamente ou fale com a equipe."},{status:409,headers:{"Cache-Control":"no-store"}});}
}
