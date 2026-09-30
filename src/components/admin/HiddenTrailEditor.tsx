"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Compass, Loader2, Save, Sparkles, X } from "lucide-react";

type Props = { agendas: Array<{ id: string; title: string; date: string }> };
type Campaign = { agenda_id: string; active: boolean; redemption_limit: number; discount_label: string; discount_percent: number; contact_name: string; whatsapp_number: string; whatsapp_message: string };
type Claim = { id: string; claim_code: string; status: string; person_name: string | null; created_at: string };

const fieldClass = "mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100";
const emptyCampaign: Campaign = { agenda_id: "", active: false, redemption_limit: 10, discount_label: "desconto especial", discount_percent: 10, contact_name: "Nívia", whatsapp_number: "5531998793939", whatsapp_message: "Achei a trilha escondida e quero meu desconto!" };

export function HiddenTrailEditor({ agendas }: Props) {
  const [open, setOpen] = useState(false);
  const [campaign, setCampaign] = useState<Campaign>(emptyCampaign);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    fetch("/api/admin/hidden-trail", { cache: "no-store" }).then(async (response) => {
      if (!response.ok) return;
      const data = await response.json();
      if (data.campaign) setCampaign({ ...emptyCampaign, ...data.campaign });
      setClaims(data.claims || []);
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!open || window.innerWidth >= 768) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [open]);

  const save = async () => {
    setLoading(true); setMessage("");
    try {
      const response = await fetch("/api/admin/hidden-trail", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(campaign) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Não foi possível salvar.");
      setCampaign(data.campaign); setMessage("Configuração salva com sucesso.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Erro ao salvar."); }
    finally { setLoading(false); }
  };

  return <section className="overflow-hidden rounded-2xl border border-orange-200 bg-white shadow-sm">
    <button type="button" onClick={() => setOpen(true)} className="flex w-full items-center gap-3 p-4 text-left sm:p-5" aria-expanded={open}>
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#071829] text-orange-400"><Compass className="h-6 w-6" /></span>
      <span className="min-w-0 flex-1"><strong className="block text-base font-black text-[#071829]">Editar trilha escondida</strong><small className="hidden text-xs text-slate-500 sm:block">Configure a descoberta da bússola, o cupom e o WhatsApp.</small></span>
      <span className={`rounded-full px-2.5 py-1 text-[10px] font-black ${campaign.active ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{campaign.active ? "ATIVA" : "INATIVA"}</span>
      <ChevronDown className="h-5 w-5" />
    </button>
    {open && <div className="fixed inset-0 z-[100] overflow-y-auto overscroll-contain bg-[#F7F5EF] p-4 md:static md:z-auto md:overflow-visible md:border-t md:border-slate-100 md:bg-white md:p-5">
      <div className="mb-5 flex items-center justify-between"><div><p className="text-[10px] font-black uppercase tracking-[.2em] text-orange-600">Configuração</p><h2 className="text-xl font-black text-[#071829]">Trilha escondida</h2></div><button type="button" onClick={() => setOpen(false)} aria-label="Fechar configuração" className="grid h-11 w-11 place-items-center rounded-full bg-white shadow md:bg-slate-100"><X /></button></div>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="text-xs font-black text-slate-600">Trilha cadastrada *<select value={campaign.agenda_id} onChange={(e) => setCampaign({ ...campaign, agenda_id: e.target.value })} className={fieldClass}><option value="">Selecione uma trilha</option>{agendas.map((agenda) => <option key={agenda.id} value={agenda.id}>{agenda.title} — {new Date(`${agenda.date}T12:00:00`).toLocaleDateString("pt-BR")}</option>)}</select></label>
        <label className="text-xs font-black text-slate-600">Quantidade máxima de resgates *<input type="number" min="1" value={campaign.redemption_limit} onChange={(e) => setCampaign({ ...campaign, redemption_limit: Number(e.target.value) })} className={fieldClass} /></label>
        <label className="text-xs font-black text-slate-600">Porcentagem de desconto *<div className="relative"><input type="number" min="1" max="99" step="0.5" value={campaign.discount_percent} onChange={(e) => setCampaign({ ...campaign, discount_percent: Number(e.target.value) })} className={`${fieldClass} pr-10`} /><span className="absolute right-4 top-5 text-sm font-black text-orange-600">%</span></div></label>
        <label className="text-xs font-black text-slate-600">Descrição do desconto *<input value={campaign.discount_label} onChange={(e) => setCampaign({ ...campaign, discount_label: e.target.value })} className={fieldClass} /></label>
        <label className="text-xs font-black text-slate-600">Atendente *<select value={campaign.contact_name} onChange={(e) => setCampaign({ ...campaign, contact_name: e.target.value })} className={fieldClass}><option value="Nívia">Nívia</option><option value="Wellington">Guia Wellington</option></select></label>
        <label className="text-xs font-black text-slate-600">WhatsApp com DDD e país *<input inputMode="tel" value={campaign.whatsapp_number} onChange={(e) => setCampaign({ ...campaign, whatsapp_number: e.target.value })} className={fieldClass} /></label>
        <label className="text-xs font-black text-slate-600 md:col-span-2">Mensagem automática *<input value={campaign.whatsapp_message} onChange={(e) => setCampaign({ ...campaign, whatsapp_message: e.target.value })} className={fieldClass} /></label>
      </div>
      <div className="mt-4 flex flex-col gap-3 rounded-xl bg-white p-3 shadow-sm md:flex-row md:items-center md:justify-between md:bg-slate-50 md:shadow-none">
        <label className="flex items-center gap-2 text-sm font-black text-[#071829]"><input type="checkbox" checked={campaign.active} onChange={(e) => setCampaign({ ...campaign, active: e.target.checked })} className="h-5 w-5" /> Campanha ativa</label>
        <button type="button" onClick={() => void save()} disabled={loading} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#D96224] px-5 text-sm font-black text-white disabled:opacity-60">{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Salvar configuração</button>
      </div>
      {message && <p className="mt-3 text-sm font-bold text-[#D96224]">{message}</p>}
      <div className="mt-5"><h3 className="flex items-center gap-2 text-sm font-black text-[#071829]"><Sparkles className="h-4 w-4 text-orange-500" /> Descobertas registradas ({claims.length})</h3>
        {claims.length ? <div className="mt-3 max-h-56 overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-white">{claims.map((claim) => <div key={claim.id} className="grid gap-1 border-b border-slate-100 p-3 text-xs last:border-0 sm:grid-cols-[auto_1fr_auto] sm:items-center sm:gap-3"><strong>{claim.claim_code}</strong><span className="text-slate-500">{claim.person_name || "Identificado pelo código no WhatsApp"}</span><time className="text-slate-400">{new Date(claim.created_at).toLocaleString("pt-BR")}</time></div>)}</div> : <p className="mt-2 text-xs text-slate-500">Nenhuma descoberta registrada nesta campanha.</p>}
      </div>
    </div>}
  </section>;
}
