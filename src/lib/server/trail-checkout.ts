/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

import "server-only";
import { checkoutMaintenanceEnabled, CHECKOUT_MAINTENANCE_MESSAGE } from "@/lib/checkout-maintenance";

import { randomUUID } from "node:crypto";
import { NextResponse, after } from "next/server";
import { sendCloudCheckoutCard, cloudPurchaseTarget } from "@/lib/server/iva/cloud-purchase";
import {
  createInfinitePayCheckout,
  failInfinitePayCheckout,
} from "@/lib/server/infinitepay-checkout";
import { parseSaleOptions } from "@/lib/infinitepay-sale-options";
import { processConfirmedProviderPayment } from "@/lib/server/provider-payment-processing";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";


export type CheckoutBody = {
  reserva_ids?: string[];
  payment_method?: "INFINITEPAY" | "PIX" | "CREDIT_CARD" | "PIX_PARCELADO";
  monthly_count?: number;
  monthly_day?: string;
  monthly_deadline?: string;
  monthly_total_cents?: number;
  monthly_terms?: string;
  checkout_source?: "site" | "app";
  use_cashback?: boolean;
  use_points?: boolean;
  coupon_code?: string;
  whatsapp_payment_card?: boolean;
};

type ReservationCheckoutRow = {
  id: string;
  agenda_id: string;
  status_pagamento: string;
  checkout_owner_id: string | null;
  checkout_batch_id: string | null;
  checkout_claimed_at: string | null;
  nsu_transacao: string | null;
  purchase_channel: string | null;
};

// Trusted server-only entry point; callers must verify their own identity.
export async function executeTrailCheckout(principal:{id:string;full_name:string;email:string;phone:string}, data:CheckoutBody, expectedBaseCents?:number){
  if (checkoutMaintenanceEnabled()) return NextResponse.json({error:CHECKOUT_MAINTENANCE_MESSAGE},{status:503,headers:{"Cache-Control":"no-store"}});
  const reservationIds = [...new Set(data.reserva_ids || [])];
  const requestedMethod = data.payment_method;
  const isAppCheckout = data.checkout_source === "app";
  if (
    !reservationIds.length ||
    reservationIds.length > 20 ||
    reservationIds.some((id) => !isUuid(id)) ||
    !requestedMethod ||
    !["INFINITEPAY", "PIX", "CREDIT_CARD"].includes(requestedMethod)
  ) {
    return NextResponse.json(
      { error: "Dados do pagamento inválidos" },
      { status: 400 },
    );
  }

  const supabase = createSupabaseAdmin();
  const { data: reservations, error: reservationError } = await supabase
    .from("reservas")
    .select("id, agenda_id, status_pagamento, checkout_owner_id, checkout_batch_id, checkout_claimed_at, nsu_transacao, purchase_channel")
    .in("id", reservationIds);
  if (reservationError || !reservations || reservations.length !== reservationIds.length) {
    return NextResponse.json({ error: "Reservas não encontradas" }, { status: 404 });
  }

  if (reservations.some((item) =>
    item.checkout_owner_id !== principal.id || item.status_pagamento !== "pendente"
  )) {
    return NextResponse.json(
      { error: "Lote de reservas já processado ou não autorizado" },
      { status: 409 },
    );
  }
  if (isAppCheckout && reservations.some((item) => item.purchase_channel !== "app")) {
    return NextResponse.json(
      { error: "Os benefícios só podem ser usados em reservas iniciadas pelo aplicativo" },
      { status: 409 },
    );
  }

  const activePaymentIds = [...new Set(
    reservations
      .map((item) => activeReservationPaymentId(item))
      .filter((value): value is string => Boolean(value)),
  )];
  if (activePaymentIds.length) {
    const resumed = await resumeInfinitePayTrailCheckout({
      supabase,
      principalId: principal.id,
      reservations: reservations as ReservationCheckoutRow[],
      paymentIds: activePaymentIds,
      isAppCheckout,
    });
    if (resumed && "rotated" in resumed) {
      // Stale provider link was retired; fall through and create a fresh checkout.
    } else if (resumed) {
      if(expectedBaseCents!==undefined&&Math.round(Number(resumed.netAmount)*100)!==expectedBaseCents)return NextResponse.json({error:"Existe uma cobrança com valor diferente. Consulte a equipe."},{status:409});
      return NextResponse.json(resumed);
    } else {

    return NextResponse.json(
      {
        error: activePaymentIds.some((value) => value.startsWith("CREATING:"))
          ? "O pagamento destas vagas já está sendo preparado. Aguarde alguns instantes e tente novamente."
          : "Já existe um pagamento em andamento para estas vagas. Continue pela mesma forma de pagamento.",
      },
      { status: 409 },
    );
    }
  }

  const batchIds = new Set(reservations.map((item) => item.checkout_batch_id).filter(Boolean));
  if (batchIds.size !== 1) {
    return NextResponse.json(
      { error: "As vagas selecionadas pertencem a carrinhos diferentes. Refaça o carrinho." },
      { status: 409 },
    );
  }

  const agendaIds = [...new Set(reservations.map((item) => item.agenda_id))];
  const { data: agendas, error: agendaError } = await supabase
    .from("agendas")
    .select("*")
    .in("id", agendaIds);
  if (agendaError || !agendas || agendas.length !== agendaIds.length) {
    return NextResponse.json({ error: "Trilhas não encontradas" }, { status: 404 });
  }
  if (agendas.some((agenda) => {
    const accepted = Array.isArray(agenda.accepted_payment_methods) &&
      agenda.accepted_payment_methods.length
      ? agenda.accepted_payment_methods
      : ["PIX"];
    return !accepted.some((method: string) => ["PIX", "CREDIT_CARD"].includes(method));
  })) {
    return NextResponse.json(
      { error: "Forma de pagamento não aceita para uma das trilhas" },
      { status: 400 },
    );
  }

  const configured = agendas.map(agenda=>agenda.infinitepay_options == null ? null : parseSaleOptions(agenda.infinitepay_options));
  const saleOptions = configured[0];
  if (configured.some(option=>JSON.stringify(option)!==JSON.stringify(saleOptions))) return NextResponse.json({error:"Estas aventuras possuem condições de pagamento diferentes. Finalize separadamente."},{status:400});
  if (saleOptions && !process.env.INFINITEPAY_API_KEY?.trim()) return NextResponse.json({error:"Condições personalizadas indisponíveis no momento."},{status:503});
  if (isAppCheckout && saleOptions && (saleOptions.pix_discount || saleOptions.card_discount)) return NextResponse.json({error:"Esta oferta promocional deve ser comprada pelo site."},{status:409});
  const grossTotal = reservations.reduce((sum, reservation) => {
    const agenda = agendas.find((item) => item.id === reservation.agenda_id);
    return sum + Number(agenda?.price || 0);
  }, 0);
  if (!Number.isFinite(grossTotal) || grossTotal <= 0) {
    return NextResponse.json({ error: "Preço inválido" }, { status: 400 });
  }

  if(expectedBaseCents!==undefined&&Math.round(grossTotal*100)!==expectedBaseCents)return NextResponse.json({error:"O valor mudou. Revise a reserva."},{status:409});
  let couponAgendaId: string | null = null;
  let couponPercent = 0;
  let couponClaimId: string | null = null;
  const couponCode = String(data.coupon_code || "").trim().toUpperCase();
  if (couponCode && !/^MT-[A-Z0-9]{8}$/.test(couponCode)) {
    const {data:promo,error} = await supabase.from("sale_coupons").select("*").eq("code",couponCode).eq("active",true).maybeSingle();
    if (error || !promo || (promo.expires_at && Date.parse(promo.expires_at)<=Date.now()) || !agendaIds.includes(promo.agenda_id)) return NextResponse.json({error:"Cupom inválido, vencido ou não aplicável."},{status:409});
    if (saleOptions && (saleOptions.pix_discount || saleOptions.card_discount) && !promo.stackable) return NextResponse.json({error:"Este cupom não acumula com a promoção da aventura."},{status:409});
    couponAgendaId=promo.agenda_id; couponPercent=Number(promo.discount_percent);
  } else if (couponCode) {
    let redeemed = await supabase.rpc("redeem_hidden_trail_coupon", { p_claim_code: couponCode, p_agenda_ids: agendaIds, p_client_id: principal.id });
    // Compatibilidade durante a homologação: o RPC antigo continua aceitando
    // apenas cupons públicos legados até a migration 014 ser aplicada.
    if (redeemed.error && /function|schema cache|p_client_id/i.test(redeemed.error.message || "")) {
      redeemed = await supabase.rpc("redeem_hidden_trail_coupon", { p_claim_code: couponCode, p_agenda_ids: agendaIds });
    }
    if (redeemed.error || !redeemed.data?.valid) {
      const reason = redeemed.data?.reason;
      return NextResponse.json({ error: reason === "redeemed" ? "Este cupom já foi utilizado." : reason === "wrong_trail" ? "Este cupom não pertence às trilhas deste carrinho." : "Cupom inválido." }, { status: 409 });
    }
    couponAgendaId = String(redeemed.data.agendaId);
    couponPercent = Number(redeemed.data.discountPercent);
    couponClaimId = String(redeemed.data.claimId);
  }

  const reservationSaleValue = (reservation: ReservationCheckoutRow) => {
    const agenda = agendas.find((item) => item.id === reservation.agenda_id);
    const price = Number(agenda?.price || 0);
    return reservation.agenda_id === couponAgendaId ? Math.round(price * (100 - couponPercent)) / 100 : price;
  };
  const netTotal = reservations.reduce((sum, reservation) => sum + reservationSaleValue(reservation as ReservationCheckoutRow), 0);
  if (!Number.isFinite(netTotal) || netTotal <= 0) return NextResponse.json({ error: "O desconto resultou em um valor inválido." }, { status: 400 });

  const originalValueUpdates = await Promise.all(reservations.map((reservation) => {
    return supabase
      .from("reservas")
      .update({ valor_original: reservationSaleValue(reservation as ReservationCheckoutRow) })
      .eq("id", reservation.id)
      .eq("status_pagamento", "pendente");
  }));
  if (originalValueUpdates.some((result) => result.error)) {
    if (couponClaimId) await supabase.rpc("release_hidden_trail_coupon", { p_claim_id: couponClaimId });
    return NextResponse.json(
      { error: "Não foi possível registrar o valor da venda" },
      { status: 500 },
    );
  }

  const attemptId = randomUUID();
  let claimed = false;
  let benefitId: string | null = null;
  let infinitePayOrderNsu: string | null = null;

  try {
    let netAmountDue = netTotal;
    let benefitSummary: Record<string, unknown> | null = null;
    if (isAppCheckout) {
      const prepared = await supabase.rpc("prepare_app_trail_checkout", {
        p_reservation_ids: reservationIds,
        p_owner_id: principal.id,
        p_gross_amount: netTotal,
        p_use_cashback: data.use_cashback === true,
        p_use_points: data.use_points === true,
      });
      if (prepared.error) {
        console.error("Falha ao preparar benefícios do checkout:", prepared.error);
        return NextResponse.json(
          { error: "Não foi possível preparar seus benefícios para esta compra" },
          { status: 409 },
        );
      }
      benefitSummary = prepared.data as Record<string, unknown>;
      benefitId = String(benefitSummary.benefit_id);
      netAmountDue = Number(benefitSummary.amount_due || 0);
    }

    const claim = await supabase.rpc("claim_reservation_checkout", {
      p_reservation_ids: reservationIds,
      p_owner_id: principal.id,
      p_attempt_id: attemptId,
    });
    if (claim.error) {
      if (benefitId) {
        await supabase.rpc("release_app_trail_checkout", { p_benefit_id: benefitId });
      }
      console.error("Falha ao reservar checkout:", claim.error);
      return NextResponse.json(
        { error: "Estas reservas não estão mais disponíveis para pagamento" },
        { status: 409 },
      );
    }
    claimed = true;

    const trailReference = benefitId
      ? `TRILHA_APP:${benefitId}`
      : `TRILHA:${claim.data}`;

    if (benefitId && netAmountDue <= 0) {
      const internalPaymentId = `INTERNAL:${benefitId}`;
      await processConfirmedProviderPayment(supabase, {
        paymentId: internalPaymentId,
        reference: trailReference,
        paidValue: 0,
        customerChargedValue: 0,
        billingType: "SALDO_E_PONTOS",
        provider: "INTERNAL",
      });
      claimed = false;
      return NextResponse.json({
        success: true,
        provider: "INTERNAL",
        type: "INTERNAL",
        paymentId: internalPaymentId,
        status: "CONFIRMED",
        benefits: benefitSummary,
      });
    }

    const checkout = await createInfinitePayCheckout({
      kind: "trail",
      saleOptions: saleOptions || undefined,
      reference: trailReference,
      clientId: principal.id,
      netAmount: netAmountDue,
      description: `Mais Trilha - ${reservations.length} vaga(s)`,
      customer: principal,
    });
    infinitePayOrderNsu = checkout.orderNsu;
    const pendingPaymentId = `IP:${checkout.orderNsu}`;

    const reservationUpdate = await supabase
      .from("reservas")
      .update({
        nsu_transacao: pendingPaymentId,
        metodo_pagamento: "INFINITEPAY",
        checkout_claimed_at: null,
      })
      .in("id", reservationIds)
      .eq("nsu_transacao", `CREATING:${attemptId}`);
    if (reservationUpdate.error) throw reservationUpdate.error;

    if (benefitId) {
      const attached = await supabase.rpc("attach_app_trail_payment", {
        p_benefit_id: benefitId,
        p_payment_id: pendingPaymentId,
      });
      if (attached.error) throw attached.error;
    }
    claimed = false;
    if(!isAppCheckout&&data.whatsapp_payment_card===true&&principal.phone&&cloudPurchaseTarget(principal.phone)){
      const grouped=new Map<string,{id:string;name:string;unitCents:number;quantity:number}>();
      for(const reservation of reservations){
        const a=agendas.find(item=>item.id===reservation.agenda_id);
        const cents=Math.round(reservationSaleValue(reservation as ReservationCheckoutRow)*100);
        const key=reservation.agenda_id+":"+cents;
        const previous=grouped.get(key);
        if(previous)previous.quantity++;
        else grouped.set(key,{id:reservation.agenda_id,name:String(a?.title||"Reserva Mais Trilha"),unitCents:cents,quantity:1});
      }
      let cardItems=[...grouped.values()];
      if(cardItems.length>10||cardItems.some(item=>item.quantity>16||item.unitCents<=0)||cardItems.reduce((sum,item)=>sum+item.quantity*item.unitCents,0)!==checkout.expectedAmountCents)
        cardItems=[{id:"reserva-"+checkout.orderNsu,name:"Mais Trilha - "+reservations.length+" vaga(s)",unitCents:checkout.expectedAmountCents,quantity:1}];
      after(async()=>{try{await sendCloudCheckoutCard({phone:principal.phone,orderNsu:checkout.orderNsu,clientId:principal.id,items:cardItems});}catch{console.error("[Nivi] Falha ao enviar cartão de checkout");}});
    }

    return NextResponse.json({
      success: true,
      provider: "INFINITEPAY",
      type: "INFINITEPAY",
      redirectUrl: checkout.redirectUrl,
      orderNsu: checkout.orderNsu,
      netAmount: checkout.netAmount,
      benefits: benefitSummary,
      coupon: couponCode ? { code: couponCode, discountPercent: couponPercent, discountValue: grossTotal - netTotal } : null,
    });
  } catch (error: any) {
    if (claimed) {
      await supabase.rpc("release_reservation_checkout_claim", {
        p_reservation_ids: reservationIds,
        p_attempt_id: attemptId,
      });
    }
    if (benefitId) {
      await supabase.rpc("release_app_trail_checkout", { p_benefit_id: benefitId });
    }
    if (couponClaimId) {
      await supabase.rpc("release_hidden_trail_coupon", { p_claim_id: couponClaimId });
    }
    await failInfinitePayCheckout(infinitePayOrderNsu);
    console.error("Erro no checkout InfinitePay:", error);
    return NextResponse.json(
      { error: "Falha ao processar pagamento" },
      { status: 502 },
    );
  }
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function activeReservationPaymentId(reservation: ReservationCheckoutRow) {
  const paymentId = String(reservation.nsu_transacao || "");
  if (!paymentId) return null;
  if (!paymentId.startsWith("CREATING:")) return paymentId;

  const claimedAt = reservation.checkout_claimed_at
    ? new Date(reservation.checkout_claimed_at).getTime()
    : 0;
  const claimIsStale = !Number.isFinite(claimedAt) || claimedAt <= Date.now() - 15 * 60 * 1000;
  return claimIsStale ? null : paymentId;
}

async function resumeInfinitePayTrailCheckout(input: {
  supabase: ReturnType<typeof createSupabaseAdmin>;
  principalId: string;
  reservations: ReservationCheckoutRow[];
  paymentIds: string[];
  isAppCheckout: boolean;
}) {
  if (input.paymentIds.length !== 1 || !input.paymentIds[0].startsWith("IP:")) {
    return null;
  }

  const paymentId = input.paymentIds[0];
  if (input.reservations.some((item) => item.nsu_transacao !== paymentId)) {
    return null;
  }

  const orderNsu = paymentId.slice(3);
  const { data: checkout, error: checkoutError } = await input.supabase
    .from("infinitepay_checkouts")
    .select("order_nsu, reference, client_id, expected_amount_cents, status, checkout_url, transaction_nsu, created_at")
    .eq("order_nsu", orderNsu)
    .maybeSingle();
  if (checkoutError) throw checkoutError;
  // InfinitePay links stop working after a while. Never hand an old link back to
  // the customer: retire it (only if nothing was paid) and let the caller create a new one.
  if (
    checkout &&
    checkout.client_id === input.principalId &&
    ["creating", "pending"].includes(checkout.status) &&
    !checkout.transaction_nsu &&
    isStaleInfinitePayCheckout(checkout.created_at)
  ) {
    const { data: retired, error: retireError } = await input.supabase
      .from("infinitepay_checkouts")
      .update({ status: "expired", updated_at: new Date().toISOString() })
      .eq("order_nsu", orderNsu)
      .in("status", ["creating", "pending"])
      .is("transaction_nsu", null)
      .select("order_nsu");
    if (retireError) throw retireError;
    if (!retired?.length) return null;
    const { error: releaseError } = await input.supabase
      .from("reservas")
      .update({ nsu_transacao: null, checkout_claimed_at: null })
      .in("id", input.reservations.map((item) => item.id))
      .eq("nsu_transacao", paymentId)
      .eq("status_pagamento", "pendente");
    if (releaseError) throw releaseError;
    await input.supabase.from("audit_logs").insert({
      action: "checkout.expired_rotated",
      resource_type: "infinitepay_checkout",
      resource_id: orderNsu,
      metadata: { reservationIds: input.reservations.map((item) => item.id) },
    });
    return { rotated: true as const };
  }
  if (
    !checkout ||
    checkout.client_id !== input.principalId ||
    !["creating", "pending"].includes(checkout.status) ||
    checkout.transaction_nsu ||
    !isTrustedInfinitePayCheckoutUrl(checkout.checkout_url)
  ) {
    return null;
  }

  const isAppReference = String(checkout.reference || "").startsWith("TRILHA_APP:");
  const isSiteReference = String(checkout.reference || "").startsWith("TRILHA:");
  if (
    (input.isAppCheckout && !isAppReference) ||
    (!input.isAppCheckout && !isSiteReference)
  ) {
    return null;
  }

  const { data: linkedReservations, error: linkedError } = await input.supabase
    .from("reservas")
    .select("id")
    .eq("nsu_transacao", paymentId)
    .eq("status_pagamento", "pendente");
  if (linkedError) throw linkedError;

  const requestedIds = input.reservations.map((item) => item.id).sort();
  const linkedIds = (linkedReservations || []).map((item) => item.id).sort();
  if (
    requestedIds.length !== linkedIds.length ||
    requestedIds.some((id, index) => id !== linkedIds[index])
  ) {
    return null;
  }

  if (isSiteReference) {
    const originalBatchId = String(checkout.reference).slice("TRILHA:".length);
    if (!isUuid(originalBatchId)) return null;
    const { error: repairError } = await input.supabase
      .from("reservas")
      .update({
        checkout_batch_id: originalBatchId,
        checkout_owner_id: input.principalId,
      })
      .in("id", requestedIds)
      .eq("nsu_transacao", paymentId)
      .eq("status_pagamento", "pendente");
    if (repairError) throw repairError;
  }

  await input.supabase.from("audit_logs").insert({
    action: "checkout.resume",
    resource_type: "infinitepay_checkout",
    resource_id: orderNsu,
    metadata: {
      reservationIds: requestedIds,
      checkoutSource: input.isAppCheckout ? "app" : "site",
    },
  });

  return {
    success: true,
    provider: "INFINITEPAY",
    type: "INFINITEPAY",
    redirectUrl: checkout.checkout_url,
    orderNsu,
    netAmount: Number(checkout.expected_amount_cents || 0) / 100,
    resumed: true,
  };
}

export const INFINITEPAY_LINK_MAX_AGE_MS = 12 * 60 * 60 * 1000;
export function isStaleInfinitePayCheckout(createdAt: unknown, now = Date.now()) {
  const created = Date.parse(String(createdAt || ""));
  return !Number.isFinite(created) || now - created > INFINITEPAY_LINK_MAX_AGE_MS;
}

function isTrustedInfinitePayCheckoutUrl(value: unknown) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" && [
      "checkout.infinitepay.com.br",
      "checkout.infinitepay.io",
    ].includes(url.hostname);
  } catch {
    return false;
  }
}
