import "server-only";
import { buildPixOrder, buildOrderStatus, type CommerceItem, type PixCharge, type ConfirmedOrderStatus } from "./whatsapp-contract";

export function commerceCloudConfigured() {
  return process.env.NIVI_COMMERCE_ENABLED === "true" &&
    /^v\d{1,2}\.\d+$/.test(process.env.NIVI_META_GRAPH_VERSION || "") &&
    /^\d+$/.test(process.env.NIVI_META_PHONE_NUMBER_ID || "") &&
    Boolean(process.env.NIVI_META_ACCESS_TOKEN && process.env.NIVI_META_APP_SECRET && process.env.NIVI_META_VERIFY_TOKEN);
}
type CloudPayload = ReturnType<typeof buildPixOrder> | ReturnType<typeof buildOrderStatus>;
export type CloudReceipt = {state:"accepted";providerMessageId:string} | {state:"rejected"|"uncertain";reason:string};
async function send(payload: CloudPayload): Promise<CloudReceipt> {
  if (!commerceCloudConfigured()) return {state:"rejected",reason:"Cloud API desativada ou nao configurada"};
  try {
    const response = await fetch(`https://graph.facebook.com/${process.env.NIVI_META_GRAPH_VERSION}/${process.env.NIVI_META_PHONE_NUMBER_ID}/messages`,{
      method:"POST", headers:{Authorization:`Bearer ${process.env.NIVI_META_ACCESS_TOKEN}`,"Content-Type":"application/json"},
      body:JSON.stringify(payload),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)
    });
    if (!response.ok) return {state:response.status>=500 || response.status===429?"uncertain":"rejected",reason:`Meta HTTP ${response.status}`};
    const result = await response.json() as {messages?: {id?:string}[]};
    const id = result.messages?.[0]?.id;
    return id ? {state:"accepted",providerMessageId:id} : {state:"uncertain",reason:"Meta sem recibo de mensagem"};
  } catch { return {state:"uncertain",reason:"Falha de transporte Meta; reconciliar antes de repetir"}; }
}
// Caller must have a durable unique order, verified buyer, and a real charge from a PSP.
// Use only within the active customer service window; outside it an approved template is required.
export function sendNativePixOrder(recipient:string,reference:string,items:CommerceItem[],charge:PixCharge) {
  return send(buildPixOrder(recipient,reference,items,charge));
}
// Caller must reconcile the PSP and commit the reservation before reporting completion.
export function sendNativeOrderStatus(recipient:string,reference:string,status:ConfirmedOrderStatus) {
  return send(buildOrderStatus(recipient,reference,status));
}
