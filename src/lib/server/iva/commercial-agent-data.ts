import "server-only";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
import { resolveMemoryIdentity } from "./memory";
import type { PurchaseJourneySnapshot } from "./purchase-journey";

async function clientId(jid: string) {
  const identity = await resolveMemoryIdentity(jid);
  if (!identity) throw new Error("Identidade WhatsApp não verificada");
  return identity.clientId;
}
export async function ownPostSaleReservations(jid: string) {
  const id = await clientId(jid);
  const { data, error } = await createSupabaseAdmin().from("reservas")
    .select("id,status_pagamento,agenda_id,created_at,agendas(title,date)")
    .eq("client_id", id).eq("status_pagamento", "pago").order("created_at", { ascending: false }).limit(10);
  if (error) throw error;
  return data || [];
}
export async function ownLoyaltySnapshot(jid: string) {
  const id = await clientId(jid);
  const { data, error } = await createSupabaseAdmin().from("clients")
    .select("pontos,experiencia,cashback_saldo,membro_vip").eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? { points: Number(data.pontos || 0), xp: Number(data.experiencia || 0),
    balance: Number(data.cashback_saldo || 0), vip: Boolean(data.membro_vip) } : null;
}
export async function ownReferralCode(jid: string) {
  const id = await clientId(jid);
  const { data, error } = await createSupabaseAdmin().from("referral_codes")
    .select("code").eq("client_id", id).maybeSingle();
  if (error) throw error;
  return typeof data?.code === "string" ? data.code : null;
}
export async function ownPurchaseJourneySnapshot(jid: string, agendaId: string): Promise<PurchaseJourneySnapshot> {
  const id = await clientId(jid);
  const db = createSupabaseAdmin();
  const [{ data: client, error: clientError }, { data: contracts, error: contractError }, { data: reservation, error: reservationError }] = await Promise.all([
    db.from("clients").select("id,rg,birth_date,emergency_contact_name,accepted_terms_at").eq("id", id).maybeSingle(),
    db.from("client_contracts").select("contract_type").eq("client_id", id).in("contract_type", ["responsibility", "insurance"]),
    db.from("reservas").select("status_pagamento,checkout_batch_id,nsu_transacao,created_at").eq("client_id", id).eq("agenda_id", agendaId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (clientError) throw clientError;
  if (contractError) throw contractError;
  if (reservationError) throw reservationError;
  let checkout: { status?: string } | null = null;
  if (reservation?.nsu_transacao?.startsWith("IP:")) {
    const result = await db.from("infinitepay_checkouts").select("status").eq("client_id", id).eq("order_nsu", reservation.nsu_transacao.slice(3)).maybeSingle();
    if (result.error) throw result.error;
    checkout = result.data;
  } else if (reservation?.checkout_batch_id) {
    const result = await db.from("infinitepay_checkouts").select("status").eq("client_id", id).eq("reference", `TRILHA:${reservation.checkout_batch_id}`).maybeSingle();
    if (result.error) throw result.error;
    checkout = result.data;
  }
  const signed = new Set((contracts || []).map((item: { contract_type: string }) => item.contract_type));
  return {
    registered: Boolean(client?.id),
    profileComplete: Boolean(client?.rg && client?.birth_date && client?.emergency_contact_name && client?.accepted_terms_at),
    responsibilitySigned: signed.has("responsibility"),
    insuranceSigned: signed.has("insurance"),
    reservationStatus: reservation?.status_pagamento || null,
    paymentStatus: checkout?.status || null,
  };
}
export async function commercialPerformanceSnapshot() {
  const db = createSupabaseAdmin();
  const [{ data: reservations, error: reservationError }, { data: leads, error: leadError }] = await Promise.all([
    db.from("reservas").select("valor_pago,status_pagamento").limit(5000),
    db.from("iva_commercial_leads").select("stage").limit(5000),
  ]);
  if (reservationError) throw reservationError;
  if (leadError) throw leadError;
  const paid = (reservations || []).filter((row) => row.status_pagamento === "pago");
  const revenue = paid.reduce((sum, row) => sum + Number(row.valor_pago || 0), 0);
  const stages = (leads || []).reduce<Record<string, number>>((result, row) => {
    const stage = String(row.stage || "unknown"); result[stage] = (result[stage] || 0) + 1; return result;
  }, {});
  return { paidReservations: paid.length, confirmedRevenue: revenue, leadStages: stages,
    caveat: "Receita confirmada pelas reservas; não representa lucro e não inclui custos." };
}
