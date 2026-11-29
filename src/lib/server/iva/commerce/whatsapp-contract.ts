import { createHmac, timingSafeEqual } from "node:crypto";

export type CommerceItem = { id: string; name: string; unitCents: number; quantity: number };
export type PixCharge = {
  reference: string; amountCents: number; code: string; merchantName: string;
  key: string; keyType: "CPF" | "CNPJ" | "EMAIL" | "PHONE" | "EVP";
  expiresAt: string;
};
const money = (value: number) => ({value, offset: 100});
export function brazilianRecipient(value: string) {
  if (!/^55[1-9][0-9][0-9]{8,9}$/.test(value)) throw new Error("Numero brasileiro invalido");
  return value;
}
function referenceId(value: string) {
  if (!/^[a-zA-Z0-9_-]{8,60}$/.test(value)) throw new Error("Referencia invalida");
  return value;
}
export function orderTotal(items: CommerceItem[]) {
  if (!items.length || items.length > 10) throw new Error("Itens invalidos");
  let total = 0;
  for (const item of items) {
    if (!item.id || !item.name.trim() || !Number.isSafeInteger(item.unitCents) || item.unitCents <= 0 ||
        !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 16) throw new Error("Item invalido");
    total += item.unitCents * item.quantity;
  }
  if (!Number.isSafeInteger(total) || total <= 0) throw new Error("Total invalido");
  return total;
}
export function buildPixOrder(recipient: string, reference: string, items: CommerceItem[], charge: PixCharge, now = Date.now()) {
  const total = orderTotal(items);
  if (charge.reference !== reference || charge.amountCents !== total ||
      !charge.code.startsWith("000201") || charge.code.length > 4096 ||
      !charge.merchantName.trim() || !charge.key.trim() ||
      !["CPF","CNPJ","EMAIL","PHONE","EVP"].includes(charge.keyType) ||
      !Number.isFinite(Date.parse(charge.expiresAt)) || Date.parse(charge.expiresAt) <= now)
    throw new Error("Cobranca Pix invalida, divergente ou expirada");
  return {
    messaging_product: "whatsapp", recipient_type: "individual", to: brazilianRecipient(recipient), type: "interactive",
    interactive: {
      type: "order_details", body: {text: "Nivi | Confira sua reserva e pague com Pix. A vaga sera confirmada apos a conciliacao bancaria."},
      action: {name:"review_and_pay",parameters:{
        reference_id: referenceId(reference), type:"digital-goods", payment_type:"br",
        payment_settings:[{type:"pix_dynamic_code",pix_dynamic_code:{
          code:charge.code,merchant_name:charge.merchantName,key:charge.key,key_type:charge.keyType
        }}],
        currency:"BRL",total_amount:money(total),
        order:{status:"pending",items:items.map(i=>({retailer_id:i.id,name:i.name,amount:money(i.unitCents),quantity:i.quantity})),
          subtotal:money(total),tax:money(0)}
      }}
    }
  };
}
export type ConfirmedOrderStatus = "processing" | "completed" | "canceled";
export function buildOrderStatus(recipient:string,reference:string,status:ConfirmedOrderStatus) {
  if (!["processing","completed","canceled"].includes(status)) throw new Error("Status invalido");
  return {messaging_product:"whatsapp",recipient_type:"individual",to:brazilianRecipient(recipient),type:"interactive",
    interactive:{type:"order_status",body:{text:status==="completed"?"Nivi | Pagamento confirmado e reserva concluida.":status==="canceled"?"Nivi | Pedido cancelado.":"Nivi | Seu pedido esta em processamento."},
    action:{name:"review_order",parameters:{reference_id:referenceId(reference),order:{status}}}}};
}
export function verifyMetaSignature(raw: string, signature: string | null, secret: string) {
  if (!secret || !signature || !/^sha256=[0-9a-f]{64}$/i.test(signature)) return false;
  const expected = createHmac("sha256",secret).update(raw).digest();
  return timingSafeEqual(expected,Buffer.from(signature.slice(7),"hex"));
}
export type SettledPix = { reference: string; amountCents: number; currency: string; status: string; transactionId: string };
// Only results fetched from the payment provider, never WhatsApp messages or screenshots.
export function matchesSettledPix(expected: {reference:string;amountCents:number}, payment: SettledPix) {
  return payment.status==="settled" && payment.currency==="BRL" &&
    payment.reference===expected.reference && Number.isSafeInteger(expected.amountCents) &&
    expected.amountCents>0 && payment.amountCents===expected.amountCents &&
    typeof payment.transactionId==="string" && payment.transactionId.trim().length>0;
}

// Build only from a provider-issued, authenticated checkout link. The card
// displays the base value; InfinitePay remains authoritative for fees/discounts.
export function buildPaymentLinkOrder(recipient:string,reference:string,items:CommerceItem[],link:string,expectedCents:number){
 const total=orderTotal(items),url=new URL(link);
 if(total!==expectedCents||url.protocol!=="https:"||url.username||url.password||url.port||!["checkout.infinitepay.io","checkout.infinitepay.com.br"].includes(url.hostname))throw new Error("Checkout inválido");
 return {messaging_product:"whatsapp",recipient_type:"individual",to:brazilianRecipient(recipient),type:"interactive",interactive:{
  type:"order_details",body:{text:"Sua reserva está quase pronta! 🧡 Confira o valor base. Descontos, taxas e parcelamento são exibidos na InfinitePay. A confirmação depende do pagamento."},
  action:{name:"review_and_pay",parameters:{reference_id:referenceId(reference),type:"digital-goods",payment_type:"br",payment_settings:[{type:"payment_link",payment_link:{uri:url.toString()}}],currency:"BRL",total_amount:money(total),order:{status:"pending",items:items.map(i=>({retailer_id:i.id,name:i.name.slice(0,120),amount:money(i.unitCents),quantity:i.quantity})),subtotal:money(total),tax:money(0)}}}
 }};
}
