"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  Clipboard,
  Download,
  FileCheck2,
  FileDown,
  Landmark,
  Link2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Users,
} from "lucide-react";
import { PinModal } from "@/components/PinModal";

type Agenda = { id: string; title: string; date: string; meeting_point?: string | null };
type Signature = {
  id: string; full_name: string; email: string; rg: string; cpf: string; phone: string;
  signed_at: string; document_hash: string; signed_pdf_sha256: string;
};
type Campaign = {
  id: string; agenda_id?: string | null; title: string; guide_name: string;
  guide_registration?: string | null; visit_date: string; max_signatures: number;
  active: boolean; expires_at: string; created_at: string; signatures: Signature[];
};

export default function AdminIneaPage() {
  const router = useRouter();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [agendas, setAgendas] = useState<Agenda[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [links, setLinks] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState("");
  const [expanded, setExpanded] = useState("");
  const [pinOpen, setPinOpen] = useState(false);
  const [pinAction, setPinAction] = useState<{ name: string; run: () => void } | null>(null);
  const [form, setForm] = useState({
    agendaId: "", title: "", guideName: "", guideRegistration: "", visitDate: "",
    maxSignatures: "19", expiresAt: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/inea/campaigns", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Falha ao carregar");
      setCampaigns(result.campaigns || []);
      setAgendas(result.agendas || []);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível carregar os termos");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const totals = useMemo(() => ({
    campaigns: campaigns.length,
    signatures: campaigns.reduce((sum, item) => sum + item.signatures.length, 0),
    open: campaigns.filter((item) => item.active && new Date(item.expires_at) > new Date()).length,
  }), [campaigns]);

  const selectAgenda = (agendaId: string) => {
    const agenda = agendas.find((item) => item.id === agendaId);
    const expiry = agenda ? new Date(`${agenda.date}T23:59:59`) : null;
    if (expiry) expiry.setDate(expiry.getDate() + 1);
    setForm((current) => ({
      ...current,
      agendaId,
      title: agenda?.title || current.title,
      visitDate: agenda?.date || current.visitDate,
      expiresAt: expiry ? toLocalDateTime(expiry) : current.expiresAt,
    }));
  };

  const createCampaign = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/admin/inea/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, maxSignatures: Number(form.maxSignatures) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível criar o link");
      setLinks((current) => ({ ...current, [result.id]: result.signingUrl }));
      setCopied(result.id);
      await navigator.clipboard.writeText(result.signingUrl);
      setForm((current) => ({ ...current, agendaId: "", title: "", visitDate: "", expiresAt: "" }));
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível criar o link");
    } finally {
      setSaving(false);
    }
  };

  const rotateAndCopy = async (campaignId: string) => {
    try {
      const response = await fetch("/api/admin/inea/campaigns", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: campaignId, action: "rotate" }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível gerar o link");
      setLinks((current) => ({ ...current, [campaignId]: result.signingUrl }));
      await navigator.clipboard.writeText(result.signingUrl);
      setCopied(campaignId);
      window.setTimeout(() => setCopied(""), 2500);
      await load();
    } catch (reason) {
      alert(reason instanceof Error ? reason.message : "Não foi possível gerar o link");
    }
  };

  const toggleCampaign = async (campaign: Campaign) => {
    const response = await fetch("/api/admin/inea/campaigns", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: campaign.id, action: "active", active: !campaign.active }),
    });
    const result = await response.json();
    if (!response.ok) return alert(result.error || "Não foi possível alterar o status");
    await load();
  };

  const withPin = (name: string, run: () => void) => {
    setPinAction({ name, run });
    setPinOpen(true);
  };

  const download = async (url: string, filename: string) => {
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error || "Não foi possível preparar o arquivo");
      }
      const objectUrl = URL.createObjectURL(await response.blob());
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(objectUrl);
    } catch (reason) {
      alert(reason instanceof Error ? reason.message : "Falha no download");
    }
  };

  return (
    <main className="min-h-screen bg-[#F3F6F8] pb-20 text-[#10243A]">
      <header className="bg-[#10243A] px-4 pb-20 pt-6 text-white sm:px-6 sm:pt-10">
        <div className="mx-auto max-w-6xl">
          <button onClick={() => router.push("/admin")} className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2 text-sm font-bold text-white/80 transition hover:bg-white/15"><ArrowLeft className="h-4 w-4" /> Voltar ao painel</button>
          <div className="mt-7 flex flex-col gap-4 md:flex-row md:items-end md:justify-between"><div><p className="text-xs font-black uppercase tracking-[0.2em] text-[#F3A36F]">Gestão documental</p><h1 className="mt-2 flex items-center gap-3 text-3xl font-black sm:text-4xl"><Landmark className="h-9 w-9" /> Termos do INEA</h1><p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">Crie um link por saída para o Saco Bravo, acompanhe as assinaturas e baixe o pacote completo para encaminhamento.</p></div><a href="/documentos/inea/resolucao-inea-192-2019.pdf" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/20 px-4 text-sm font-black"><FileCheck2 className="h-4 w-4" /> Ver documento oficial</a></div>
        </div>
      </header>

      <div className="mx-auto -mt-12 max-w-6xl px-4 sm:px-6">
        <section className="grid grid-cols-3 gap-2 rounded-3xl border border-white bg-white p-4 shadow-xl sm:gap-6 sm:p-6">
          <Metric value={totals.campaigns} label="saídas" icon={CalendarDays} />
          <Metric value={totals.signatures} label="assinaturas" icon={Users} />
          <Metric value={totals.open} label="links abertos" icon={Link2} />
        </section>

        <section className="mt-6 grid gap-6 lg:grid-cols-[0.82fr_1.18fr]">
          <form onSubmit={createCampaign} className="h-fit rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-xl font-black">Nova saída</h2><p className="mt-1 text-sm text-slate-500">O link será exclusivo e copiado ao concluir.</p>
            <div className="mt-5 space-y-4">
              <AdminField label="Trilha agendada"><select value={form.agendaId} onChange={(event) => selectAgenda(event.target.value)} className={inputClass}><option value="">Saída avulsa / selecionar depois</option>{agendas.map((agenda) => <option key={agenda.id} value={agenda.id}>{formatDate(agenda.date)} · {agenda.title}</option>)}</select></AdminField>
              <AdminField label="Nome da saída"><input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} className={inputClass} placeholder="Ex.: Saco Bravo - grupo de setembro" required /></AdminField>
              <div className="grid gap-4 sm:grid-cols-2"><AdminField label="Data da visita"><input type="date" value={form.visitDate} onChange={(event) => setForm({ ...form, visitDate: event.target.value })} className={inputClass} required /></AdminField><AdminField label="Limite de visitantes"><input type="number" min="1" max="19" value={form.maxSignatures} onChange={(event) => setForm({ ...form, maxSignatures: event.target.value })} className={inputClass} required /></AdminField></div>
              <AdminField label="Guia responsável"><input value={form.guideName} onChange={(event) => setForm({ ...form, guideName: event.target.value })} className={inputClass} placeholder="Nome completo" required /></AdminField>
              <AdminField label="Credencial do guia (opcional)"><input value={form.guideRegistration} onChange={(event) => setForm({ ...form, guideRegistration: event.target.value })} className={inputClass} placeholder="Número da credencial" /></AdminField>
              <AdminField label="Validade do link"><input type="datetime-local" value={form.expiresAt} onChange={(event) => setForm({ ...form, expiresAt: event.target.value })} className={inputClass} required /></AdminField>
            </div>
            {error ? <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm font-bold text-red-700">{error}</p> : null}
            <button disabled={saving} className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#D96224] font-black text-white shadow-lg transition hover:bg-[#bd501b] disabled:opacity-60">{saving ? <Loader2 className="h-5 w-5 animate-spin" /> : <Link2 className="h-5 w-5" />} Criar e copiar link</button>
            <p className="mt-3 text-center text-[11px] text-slate-400">Por segurança, o endereço completo aparece apenas ao criar ou renovar o link.</p>
          </form>

          <section>
            <div className="mb-4 flex items-center justify-between"><div><h2 className="text-xl font-black">Saídas e assinaturas</h2><p className="text-sm text-slate-500">Até 19 participantes por saída.</p></div><button onClick={() => void load()} aria-label="Atualizar" className="grid h-11 w-11 place-items-center rounded-xl bg-white shadow-sm"><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /></button></div>
            {loading ? <div className="grid min-h-64 place-items-center rounded-3xl bg-white"><Loader2 className="h-8 w-8 animate-spin text-[#D96224]" /></div> : campaigns.length === 0 ? <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center"><FileCheck2 className="mx-auto h-12 w-12 text-slate-300" /><p className="mt-3 font-black">Nenhuma saída criada</p></div> : <div className="space-y-4">{campaigns.map((campaign) => {
              const isOpen = campaign.active && new Date(campaign.expires_at) > new Date();
              const full = campaign.signatures.length >= campaign.max_signatures;
              return <article key={campaign.id} className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
                <div className="p-5"><div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className={`rounded-full px-2.5 py-1 text-[10px] font-black uppercase ${isOpen ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{full ? "Completo" : isOpen ? "Recebendo" : "Encerrado"}</span><span className="text-xs font-bold text-slate-400">{formatDate(campaign.visit_date)}</span></div><h3 className="mt-2 text-lg font-black">{campaign.title}</h3><p className="mt-1 text-xs text-slate-500">Guia: {campaign.guide_name}{campaign.guide_registration ? ` · ${campaign.guide_registration}` : ""}</p></div><div className="shrink-0 text-left sm:text-right"><p className="text-3xl font-black">{campaign.signatures.length}<span className="text-base text-slate-400">/{campaign.max_signatures}</span></p><p className="text-[10px] font-black uppercase text-slate-400">assinados</p></div></div>
                  <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[#D96224]" style={{ width: `${Math.min(100, campaign.signatures.length / campaign.max_signatures * 100)}%` }} /></div>
                  {links[campaign.id] ? <div className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-50 p-3"><Check className="h-4 w-4 shrink-0 text-emerald-700" /><p className="min-w-0 flex-1 truncate text-xs font-bold text-emerald-900">{links[campaign.id]}</p><button onClick={() => navigator.clipboard.writeText(links[campaign.id])} className="rounded-lg bg-white p-2" aria-label="Copiar link"><Clipboard className="h-4 w-4" /></button></div> : null}
                  <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4"><button onClick={() => void rotateAndCopy(campaign.id)} className="col-span-2 flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#10243A] px-3 text-xs font-black text-white sm:col-span-1">{copied === campaign.id ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4" />} {copied === campaign.id ? "Copiado" : "Novo link"}</button><button onClick={() => setExpanded(expanded === campaign.id ? "" : campaign.id)} className="min-h-10 rounded-xl bg-slate-100 px-3 text-xs font-black">{expanded === campaign.id ? "Ocultar" : "Ver pessoas"}</button><button onClick={() => toggleCampaign(campaign)} className="min-h-10 rounded-xl border border-slate-200 px-3 text-xs font-black">{campaign.active ? "Encerrar" : "Reabrir"}</button><button disabled={!campaign.signatures.length} onClick={() => withPin(`Baixar ${campaign.signatures.length} termos do INEA`, () => void download(`/api/admin/inea/campaigns/${campaign.id}/download`, `termos-inea-${campaign.id}.zip`))} className="flex min-h-10 items-center justify-center gap-1 rounded-xl bg-[#D96224] px-3 text-xs font-black text-white disabled:opacity-40"><FileDown className="h-4 w-4" /> ZIP</button></div>
                </div>
                {expanded === campaign.id ? <div className="border-t bg-slate-50 p-4"><h4 className="mb-3 text-xs font-black uppercase tracking-wider text-slate-500">Participantes</h4>{campaign.signatures.length ? <div className="space-y-2">{campaign.signatures.map((signature, index) => <div key={signature.id} className="flex items-center gap-3 rounded-xl bg-white p-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#E9F0F5] text-xs font-black">{index + 1}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-black">{signature.full_name}</p><p className="truncate text-[11px] text-slate-500">{signature.cpf} · {new Date(signature.signed_at).toLocaleString("pt-BR")}</p></div><button onClick={() => withPin(`Baixar o termo de ${signature.full_name}`, () => void download(`/api/inea/signatures/${signature.id}/pdf`, `termo-inea-${signature.id}.pdf`))} className="grid h-9 w-9 place-items-center rounded-lg bg-slate-100" aria-label={`Baixar termo de ${signature.full_name}`}><Download className="h-4 w-4" /></button></div>)}</div> : <p className="rounded-xl bg-white p-4 text-sm text-slate-500">Nenhuma assinatura recebida.</p>}</div> : null}
              </article>;
            })}</div>}
          </section>
        </section>
      </div>

      <PinModal isOpen={pinOpen} actionName={pinAction?.name} onClose={() => setPinOpen(false)} onSuccess={() => pinAction?.run()} />
    </main>
  );
}

const inputClass = "min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold outline-none focus:border-[#D96224] focus:ring-4 focus:ring-orange-100";
function AdminField({ label, children }: { label: string; children: React.ReactNode }) { return <label><span className="mb-1.5 block text-xs font-black text-slate-600">{label}</span>{children}</label>; }
function Metric({ value, label, icon: Icon }: { value: number; label: string; icon: typeof ShieldCheck }) { return <div className="flex flex-col items-center gap-2 text-center sm:flex-row sm:text-left"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#E9F0F5] text-[#10243A]"><Icon className="h-5 w-5" /></span><div><p className="text-xl font-black sm:text-2xl">{value}</p><p className="text-[9px] font-black uppercase tracking-wider text-slate-400 sm:text-[10px]">{label}</p></div></div>; }
function formatDate(value: string) { return new Date(`${value}T12:00:00`).toLocaleDateString("pt-BR"); }
function toLocalDateTime(value: Date) { const offset = value.getTimezoneOffset(); return new Date(value.getTime() - offset * 60_000).toISOString().slice(0, 16); }
