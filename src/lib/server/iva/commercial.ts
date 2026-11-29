import "server-only";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
import { resolveMemoryIdentity } from "./memory";
import { agendaAvailability, findAgendaCandidates } from "@/lib/server/iva/tools/agendas";

export async function findSellableTrail(query: string) {
  const candidates = await findAgendaCandidates(query, false);
  if (!candidates.length) return null;
  const agenda = candidates[0];
  const availability = await agendaAvailability(agenda.id, agenda.max_capacity);
  return { id: agenda.id, title: agenda.title, date: agenda.date, price: agenda.price,
    available: availability.available, meetingPoint: agenda.meeting_point };
}

export async function recordInboundInterest(jid: string, agendaId: string, followupConsent = false) {
  const identity = await resolveMemoryIdentity(jid);
  if (!identity) throw new Error("Identidade WhatsApp não verificada");
  if (!/^[0-9a-f-]{36}$/i.test(agendaId)) throw new Error("Trilha inválida");
  const db = createSupabaseAdmin();
  const { data: agenda, error: agendaError } = await db.from("agendas").select("id,date").eq("id", agendaId).maybeSingle();
  if (agendaError) throw agendaError;
  if (!agenda?.id) throw new Error("Trilha não encontrada");
  const { data, error } = await db.rpc("iva_record_inbound_interest", {
    p_client_id: identity.clientId, p_agenda_id: agendaId, p_followup: followupConsent,
  });
  if (error) throw error;
  return data as string;
}

export async function listOwnInterests(jid: string) {
  const identity = await resolveMemoryIdentity(jid);
  if (!identity) throw new Error("Identidade WhatsApp não verificada");
  const { data, error } = await createSupabaseAdmin().from("iva_commercial_leads")
    .select("id,agenda_id,stage,consented_followup,updated_at")
    .eq("client_id", identity.clientId).order("updated_at", { ascending: false }).limit(20);
  if (error) throw error;
  return data || [];
}
