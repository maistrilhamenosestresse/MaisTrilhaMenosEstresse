/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

/*
 * Mais Trilha Menos Estresse
 * Idealização e desenvolvimento: Wellington Ferreira de Oliveira.
 *
 * Consolida a confirmação de pagamentos externos e internos. O módulo não
 * confia no navegador: ele só recebe transações já validadas diretamente no
 * provedor antes de alterar reservas, pontos, carteira ou pedidos.
 */
import "server-only";

import { cloudPurchaseTarget, enqueueCloudPurchase, cloudBookingReceiptPhone } from "@/lib/server/iva/cloud-purchase";
import { enqueueIvaOutbox } from "@/lib/server/iva/queue";
import { sendPurchaseEmail } from "@/lib/email";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
import { enqueueGuidePaymentAlert } from "@/lib/server/iva/guide-payment-alerts";
import { sendWhatsAppText } from "@/lib/whatsapp";
import { recordOperationalEvent } from "@/lib/server/ai-operations";

type SupabaseAdmin = ReturnType<typeof createSupabaseAdmin>;
type PaymentProvider = "INFINITEPAY" | "INTERNAL";

export async function processConfirmedProviderPayment(
  supabase: SupabaseAdmin,
  payment: {
    reference: string;
    paymentId: string;
    paidValue: number;
    customerChargedValue?: number;
    billingType: string;
    provider: PaymentProvider;
    authorizedDiscountBase?: number;
  },
) {
  const reference = String(payment.reference || "");
  const paymentId = String(payment.paymentId || "");
  const paidValue = Number(payment.paidValue || 0);
  const customerChargedValue = Number(payment.customerChargedValue ?? paidValue);
  const isInternalAppCheckout = payment.provider === "INTERNAL"
    && reference.startsWith("TRILHA_APP:")
    && paymentId.startsWith("INTERNAL:");

  if (
    !reference
    || !paymentId
    || !Number.isFinite(paidValue)
    || !Number.isFinite(customerChargedValue)
    || paidValue < 0
    || customerChargedValue < paidValue
    || (paidValue === 0 && !isInternalAppCheckout)
  ) {
    throw new Error("Pagamento confirmado inválido");
  }

  if (reference.startsWith("RECARGA:")) {
    return processWalletRecharge(supabase, payment, reference, paidValue);
  }

  if (reference.startsWith("LOJA:")) {
    return processStoreOrder(supabase, payment, reference, paidValue);
  }

  if (reference.startsWith("TRILHA_APP:")) {
    return processAppTrailPayment(
      supabase,
      payment,
      reference,
      paidValue,
      customerChargedValue,
    );
  }

  const reservationIds = await reservationIdsFromReference(supabase, reference);
  return processTrailPayment(
    supabase,
    reservationIds,
    paymentId,
    paidValue,
    payment.billingType,
    customerChargedValue,
    payment.provider,
    payment.authorizedDiscountBase,
  );
}

async function processWalletRecharge(
  supabase: SupabaseAdmin,
  payment: { paymentId: string; provider: PaymentProvider },
  reference: string,
  paidValue: number,
) {
  const [, clientId, netAmountCents] = reference.split(":");
  const configuredAmount = Number(netAmountCents) / 100;
  const creditAmount = Number.isFinite(configuredAmount) && configuredAmount > 0
    ? configuredAmount
    : paidValue;
  if (creditAmount > paidValue + 0.01) {
    throw new Error("Valor recebido abaixo da recarga contratada");
  }

  const { data: credited, error } = await supabase.rpc("credit_wallet_from_provider", {
    p_client_id: clientId,
    p_payment_id: payment.paymentId,
    p_amount: creditAmount,
    p_description: "Recarga de carteira via InfinitePay",
    p_provider: payment.provider,
  });
  if (error) throw error;
  if (credited) {
    await supabase.from("notificacoes").insert({
      tipo: "recarga",
      titulo: "Recarga confirmada",
      mensagem: `Recarga de R$ ${creditAmount.toFixed(2)} confirmada.`,
      lida: false,
    });
  }
  return credited ? "completed" : "duplicate";
}

async function processStoreOrder(
  supabase: SupabaseAdmin,
  payment: { paymentId: string; provider: PaymentProvider },
  reference: string,
  paidValue: number,
) {
  const orderId = reference.split(":")[1];
  const { data: processed, error } = await supabase.rpc("finalize_store_order_from_provider", {
    p_order_id: orderId,
    p_payment_id: payment.paymentId,
    p_paid_amount: paidValue,
  });
  if (error) throw error;
  if (!processed) return "duplicate";

  const { data: order } = await supabase
    .from("pedidos_loja")
    .select("*, clients(full_name, phone), produtos(name)")
    .eq("id", orderId)
    .single();
  await supabase.from("notificacoes").insert({
    tipo: "venda_loja",
    titulo: "Nova venda na loja",
    mensagem: `Pedido #${orderId.substring(0, 8)} confirmado pela InfinitePay.`,
    lida: false,
  });

  if (order && process.env.WHATSAPP_ADMIN_NUMBER) {
    const client = order.clients as { full_name?: string; phone?: string } | null;
    const product = order.produtos as { name?: string } | null;
    await sendWhatsAppText(
      process.env.WHATSAPP_ADMIN_NUMBER,
      `✅ *NOVA VENDA NA LOJA!*\n\n👤 ${client?.full_name || "Cliente"}\n🎒 ${product?.name || "Produto"}\n📱 ${client?.phone || "Não informado"}`,
    );
  }
  await recordOperationalEvent({ source: "checkout", event_type: "purchase.completed", external_id: payment.paymentId, actor_id: order?.clients?.phone || null, actor_name: order?.clients?.full_name || null, content: `Venda da loja #${orderId}`, metadata: { orderId, paidValue } });
  return "completed";
}

async function processAppTrailPayment(
  supabase: SupabaseAdmin,
  payment: {
    paymentId: string;
    billingType: string;
    provider: PaymentProvider;
  },
  reference: string,
  paidValue: number,
  customerChargedValue: number,
) {
  const benefitId = reference.split(":")[1];
  const { data: processed, error } = await supabase.rpc("finalize_app_trail_checkout", {
    p_benefit_id: benefitId,
    p_payment_id: payment.paymentId,
    p_paid_amount: paidValue,
    p_billing_type: payment.billingType,
  });
  if (error) throw error;
  if (!processed) return "duplicate";

  const { data: benefit, error: benefitError } = await supabase
    .from("trail_checkout_benefits")
    .select("reservation_ids, owner_id, amount_due")
    .eq("id", benefitId)
    .single();
  if (benefitError || !benefit?.reservation_ids?.length) {
    throw benefitError || new Error("Checkout do aplicativo não encontrado");
  }

  return completeTrailPayment(
    supabase,
    benefit.reservation_ids,
    payment.paymentId,
    Number(benefit.amount_due || 0),
    true,
    benefit.owner_id,
    customerChargedValue,
    payment.provider,
  );
}

async function reservationIdsFromReference(supabase: SupabaseAdmin, reference: string) {
  if (!reference.startsWith("TRILHA:")) {
    return reference.split(",").filter(Boolean);
  }
  const batchId = reference.split(":")[1];
  const { data, error } = await supabase
    .from("reservas")
    .select("id")
    .eq("checkout_batch_id", batchId);
  if (error) throw error;
  if (!data?.length) throw new Error("Lote de reservas não encontrado");
  return data.map((item) => item.id);
}

async function processTrailPayment(
  supabase: SupabaseAdmin,
  reservationIds: string[],
  paymentId: string,
  paidValue: number,
  billingType: string,
  customerChargedValue: number,
  provider: PaymentProvider,
  authorizedDiscountBase?: number,
) {
  if (!reservationIds.length) throw new Error("Reservas ausentes no pagamento");
  const { data: reservationValues, error: valueError } = await supabase
    .from("reservas")
    .select("valor_original")
    .in("id", reservationIds);
  if (valueError) throw valueError;

  const configuredNetValue = (reservationValues || []).reduce(
    (sum, reservation) => sum + Number(reservation.valor_original || 0),
    0,
  );
  const authorized = provider === "INFINITEPAY" && authorizedDiscountBase !== undefined && Math.round(authorizedDiscountBase*100) === Math.round(configuredNetValue*100);
  const saleValue = authorized ? paidValue : configuredNetValue > 0 ? configuredNetValue : paidValue;
  if (paidValue + 0.01 < saleValue) {
    throw new Error("Valor recebido abaixo do líquido configurado");
  }

  const { data: processed, error } = await supabase.rpc("finalize_trail_payment", {
    p_reservation_ids: reservationIds,
    p_payment_id: paymentId,
    p_paid_amount: saleValue,
    p_billing_type: billingType,
  });
  if (error) throw error;
  if (!processed) return "duplicate";

  return completeTrailPayment(
    supabase,
    reservationIds,
    paymentId,
    saleValue,
    false,
    undefined,
    customerChargedValue,
    provider,
  );
}

async function completeTrailPayment(
  supabase: SupabaseAdmin,
  reservationIds: string[],
  paymentId: string,
  paidValue: number,
  rewardEligible: boolean,
  ownerId: string | undefined,
  customerChargedValue: number,
  provider: PaymentProvider,
) {
  const { data: reservations, error: reservationError } = await supabase
    .from("reservas")
    .select("*, clients!reservas_client_id_fkey(*), agendas(*)")
    .in("id", reservationIds);
  if (reservationError) throw reservationError;

  const principal = reservations?.find((item: any) => ownerId && item.client_id === ownerId)
    || reservations?.find((item: any) => item.clients?.email)
    || reservations?.[0];
  if (!principal?.clients || !principal?.agendas) return "completed";

  if (rewardEligible && Math.floor(paidValue) > 0) {
    await supabase.rpc("award_points_from_provider", {
      p_client_id: principal.clients.id,
      p_payment_id: paymentId,
      p_points: Math.floor(paidValue),
      p_description: "Compra de trilha pelo app",
    });
  }

  await supabase.from("notificacoes").insert({
    tipo: "venda_trilha",
    titulo: "Pagamento confirmado",
    reserva_id: reservationIds[0],
    mensagem: `${principal.clients.full_name} confirmou ${reservationIds.length} vaga(s) para ${principal.agendas.title}.`,
    lida: false,
  });
  if (principal.clients.phone) {
    const groups = new Map<string, { agenda: any; count: number }>();
    for (const row of reservations || []) {
      if (!row.agendas) continue;
      const key = String(row.agenda_id || row.agendas.id);
      const entry = groups.get(key);
      if (entry) entry.count++;
      else groups.set(key, {agenda: row.agendas, count: 1});
    }
    const clean = (v: unknown) => String(v ?? "").trim().slice(0, 1800);
    const details = Array.from(groups.values()).map(({agenda: a, count}) => {
      const date = clean(a.date).slice(0,10);
      const formatted = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.split("-").reverse().join("/") : "A confirmar";
      return [
        "🏞️ *" + clean(a.title) + "*",
        "🎟️ Vagas: " + count,
        "📅 Data: " + formatted,
        a.distance_km != null ? "🥾 Distância: " + clean(a.distance_km) + " km" : "",
        a.duration_hours != null ? "⏱️ Duração: " + clean(a.duration_hours) + " h" : "",
        a.difficulty ? "⛰️ Dificuldade: " + (({ easy: "Fácil", medium: "Moderada", hard: "Difícil", extreme: "Extrema", difficult: "Difícil" } as Record<string,string>)[clean(a.difficulty).toLowerCase()] || clean(a.difficulty)) : "",
        "📍 *Embarque:*\n" + (clean(a.meeting_point) || "A equipe confirmará os pontos e horários."),
        a.requirements ? "🎒 *Orientações dos guias:*\n" + clean(a.requirements) : "",
      ].filter(Boolean).join("\n");
    }).join("\n\n");
    const message = [
      "🎉 *Pagamento confirmado!*",
      "Olá, " + (clean(principal.clients.full_name).split(" ")[0] || "aventureiro").replace(/^./u, ch => ch.toLocaleUpperCase("pt-BR")) + "! Aqui é a Nivi, do Mais Trilha Menos Estresse. 🧡",
      "Obrigada por escolher viver essa aventura com a gente! Sua reserva está confirmada.",
      "💰 Total pago: " + customerChargedValue.toLocaleString("pt-BR",{style:"currency",currency:"BRL"}),
      "💳 Pagamento: " + (String(principal.metodo_pagamento || "").includes("PIX") ? "Pix" : String(principal.metodo_pagamento || "").includes("CARD") ? "Cartão" : providerLabel(provider)),
      details,
      "🎒 *Dicas gerais:* leve água, lanche leve, calçado adequado, protetor solar e repelente. Respeite as orientações específicas dos guias.",
      "Se tiver dúvidas sobre o embarque ou a preparação, fale comigo por aqui. Nos vemos na trilha! 🌿",
      "*Nivi — Mais Trilha Menos Estresse*"
    ].join("\n\n");
    try {
      const bookingPhone=await cloudBookingReceiptPhone(principal.checkout_batch_id,principal.clients.id);
      if(cloudPurchaseTarget(bookingPhone||principal.clients.phone)){
        await enqueueCloudPurchase({paymentId,phone:bookingPhone||principal.clients.phone,text:message});
      }else{
        await enqueueIvaOutbox({key:"purchase-confirmed:"+paymentId,channel:"whatsapp",target:principal.clients.phone,payload:{type:"text",text:message.slice(0,12000)}});
      }
    } catch (error) { console.error("[Nivi] Falha ao enfileirar confirmação de compra", error instanceof Error ? error.message : "erro"); }
  }
  try { await sendPurchaseEmail(principal.clients, principal.agendas, reservations || []); }
  catch (error) { console.error("Falha no e-mail de confirmação", error instanceof Error ? error.message : "erro"); }

  try {
    const titles=[...new Set((reservations||[]).map((r:any)=>String(r.agendas?.title||"")).filter(Boolean))];
    await enqueueGuidePaymentAlert({kind:"trail",id:paymentId,client:principal.clients.full_name,description:titles.join(", "),quantity:reservationIds.length+" vaga(s)",baseCents:Math.round(paidValue*100),chargedCents:Math.round(customerChargedValue*100),method:provider==="INTERNAL"?"Saldo e pontos":String(principal.metodo_pagamento||"").includes("PIX")?"Pix":String(principal.metodo_pagamento||"").includes("CARD")?"Cartão":"InfinitePay",paidAt:new Date().toISOString()});
  } catch { console.warn("[Nivi] Aviso de pagamento aos guias não registrado"); }
  await recordOperationalEvent({ source: "checkout", event_type: "purchase.completed", external_id: paymentId, actor_id: principal.clients.phone || principal.clients.id, actor_name: principal.clients.full_name, content: principal.agendas.title, metadata: { reservationIds, paidValue, customerChargedValue, provider } });
  return "completed";
}

function providerLabel(provider: PaymentProvider) {
  return provider === "INTERNAL" ? "saldo e pontos" : "InfinitePay";
}
