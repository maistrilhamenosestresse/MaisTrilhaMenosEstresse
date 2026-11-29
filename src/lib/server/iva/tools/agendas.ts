import "server-only";

import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
import { normalizeIvaText } from "../library";

export type IvaAgenda = {
  id: string; title: string; date: string; description: string | null; meeting_point: string | null;
  price: number | null; max_capacity: number | null; duration_hours: number | null;
  distance_km: number | null; difficulty: string | null; images?: string[] | null;
};

const agendaSelect = "id,title,date,description,meeting_point,price,max_capacity,duration_hours,distance_km,difficulty,images";
const ignored = new Set("comprar compra reservar reserva agendar pagar incluso inclusos inclusa inclusas incluido inclui qual quais quanto quantos como onde quando que essa esta desta dessa trilha trilhas passeio aventura expedicao valor preco custa vaga vagas ainda existe tem dificuldade duracao horas distancia km detalhes sobre quero queria preciso saber me fala fale manda mande envie enviar relatorio financeiro receita lucro prejuizo lista van passageiros passageiro pessoas participantes quem embarque proxima passado passada foi foram na no em da do de das dos para com".split(" "));

function searchTerms(reference: string) {
  return [...new Set(normalizeIvaText(reference).split(" ").filter((term) => term.length >= 3 && !ignored.has(term)))];
}

export async function listPastAgendas(limit = 8) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const { data, error } = await createSupabaseAdmin().from("agendas").select(agendaSelect).lt("date", today).order("date", { ascending: false }).limit(limit);
  if (error) throw error;
  return (data || []) as IvaAgenda[];
}

export async function listUpcomingAgendas(limit = 8) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const { data, error } = await createSupabaseAdmin().from("agendas").select(agendaSelect)
    .gte("date", today).order("date", { ascending: true }).limit(Math.max(1, Math.min(20, limit)));
  if (error) throw error;
  return (data || []) as IvaAgenda[];
}

export async function findAgendaById(id: string) {
  if (!/^[a-z0-9-]{8,80}$/i.test(id)) return null;
  const { data, error } = await createSupabaseAdmin().from("agendas").select(agendaSelect).eq("id", id).maybeSingle();
  if (error) throw error;
  return data as IvaAgenda | null;
}

export async function findAgendaCandidates(reference: string, includePast = true) {
  const terms = searchTerms(reference);
  if (!terms.length) return [];
  let query = createSupabaseAdmin().from("agendas").select(agendaSelect);
  if(includePast){
    const {data,error}=await query.order("date",{ascending:false}).limit(1000);
    if(error)throw error;
    const normalize=(s:string)=>normalizeIvaText(s).replace(/\bthome\b/g,"tome").replace(/\bthomas\b/g,"tomas");
    const wanted=terms.map(normalize);
    return ((data||[]) as IvaAgenda[]).filter(a=>wanted.every(t=>normalize(a.title).includes(t))).slice(0,20);
  }
  for (const term of terms.slice(0, 4)) query = query.ilike("title", `%${term}%`);
  if (!includePast) {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
    query = query.gte("date", today);
  }
  const { data, error } = await query.order("date", { ascending: includePast ? false : true }).limit(6);
  if (error) throw error;
  return (data || []) as IvaAgenda[];
}

export async function agendaAvailability(agendaId: string, capacity: number | null) {
  const { count, error } = await createSupabaseAdmin().from("reservas")
    .select("id", { count: "exact", head: true }).eq("agenda_id", agendaId)
    .in("status_pagamento", ["pago", "pendente"]);
  if (error) throw error;
  const reserved = Number(count || 0);
  return { reserved, capacity, available: capacity == null ? null : Math.max(0, Number(capacity) - reserved) };
}

export function formatAgendaChoices(agendas: IvaAgenda[]) {
  return agendas.map((agenda, index) => `${index + 1}. *${agenda.title}* — ${new Date(`${agenda.date}T12:00:00`).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}`).join("\n");
}
