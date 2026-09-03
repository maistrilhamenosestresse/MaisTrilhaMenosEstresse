"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Download,
  ExternalLink,
  FileCheck2,
  Loader2,
  MapPin,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import {
  ResponsiveSignaturePad,
  type ResponsiveSignaturePadHandle,
} from "@/components/contracts/ResponsiveSignaturePad";

type Campaign = {
  title: string;
  guideName: string;
  guideRegistration?: string | null;
  visitDate: string;
  maxSignatures: number;
  signedCount: number;
  active: boolean;
  expiresAt: string;
};

export default function IneaSignaturePage() {
  const { token } = useParams<{ token: string }>();
  const signatureRef = useRef<ResponsiveSignaturePadHandle | null>(null);
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [showDocument, setShowDocument] = useState(false);
  const [success, setSuccess] = useState<{ protocol: string; downloadUrl: string } | null>(null);
  const [form, setForm] = useState({
    fullName: "", email: "", rg: "", cpf: "", phone: "",
    acceptedRisks: false, acceptedRules: false, confirmedTruth: false,
  });

  useEffect(() => {
    let active = true;
    fetch(`/api/inea/saco-bravo/${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Convite indisponível");
        if (active) setCampaign(result.campaign);
      })
      .catch((reason) => active && setError(reason instanceof Error ? reason.message : "Convite indisponível"))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [token]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (signatureRef.current?.isEmpty()) {
      setError("Assine no quadro antes de finalizar.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const response = await fetch(`/api/inea/saco-bravo/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, signatureDataUrl: signatureRef.current?.toDataUrl() }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível concluir a assinatura");
      setSuccess(result);
      setCampaign((current) => current ? { ...current, signedCount: current.signedCount + 1 } : current);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível concluir a assinatura");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <main className="grid min-h-screen place-items-center bg-[#F4F7F5]"><Loader2 className="h-10 w-10 animate-spin text-[#D96224]" /></main>;
  }
  if (!campaign) {
    return <main className="grid min-h-screen place-items-center bg-[#F4F7F5] p-6"><div className="max-w-md rounded-3xl border border-red-200 bg-white p-8 text-center shadow-xl"><AlertTriangle className="mx-auto mb-4 h-12 w-12 text-red-500" /><h1 className="text-2xl font-black text-[#10243A]">Link indisponível</h1><p className="mt-2 text-slate-600">{error || "Solicite um novo link ao responsável pela trilha."}</p></div></main>;
  }

  const available = Math.max(0, campaign.maxSignatures - campaign.signedCount);
  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,#e7f1ec_0,#f7f9f8_45%,#eef2f5_100%)] px-4 py-6 text-[#10243A] sm:px-6 sm:py-10">
      <div className="mx-auto max-w-5xl">
        <header className="mb-5 flex items-center justify-between gap-4 rounded-2xl border border-white/80 bg-white/80 px-4 py-3 shadow-sm backdrop-blur sm:px-6">
          <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#10243A] text-white"><MapPin className="h-5 w-5" /></span><div><p className="text-sm font-black">Mais Trilha Menos Estresse</p><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#D96224]">Documento oficial INEA</p></div></div>
          <ShieldCheck className="h-6 w-6 text-emerald-600" />
        </header>

        {success ? (
          <section className="rounded-[2rem] border border-emerald-200 bg-white p-6 text-center shadow-xl sm:p-10">
            <CheckCircle2 className="mx-auto h-16 w-16 text-emerald-600" />
            <h1 className="mt-4 text-3xl font-black">Assinatura registrada</h1>
            <p className="mx-auto mt-3 max-w-xl text-slate-600">Seu termo foi preenchido sobre o documento oficial e armazenado com comprovante de integridade.</p>
            <div className="mx-auto mt-5 max-w-xl rounded-2xl bg-slate-50 p-4 text-left"><p className="text-xs font-black uppercase tracking-wider text-slate-500">Protocolo</p><p className="mt-1 break-all font-mono text-xs font-bold">{success.protocol}</p></div>
            <a href={success.downloadUrl} className="mt-6 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#10243A] px-6 font-black text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-[#173552]"><Download className="h-5 w-5" /> Baixar minha cópia assinada</a>
          </section>
        ) : (
          <>
            <section className="overflow-hidden rounded-[2rem] bg-[#10243A] text-white shadow-2xl">
              <div className="grid gap-6 p-6 sm:p-8 md:grid-cols-[1fr_auto] md:items-end">
                <div><p className="text-xs font-black uppercase tracking-[0.22em] text-[#F3A36F]">Cachoeira do Saco Bravo · REEJ</p><h1 className="mt-3 max-w-3xl text-3xl font-black leading-tight sm:text-4xl">Termo de Responsabilidade e Reconhecimento de Risco</h1><p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300">Anexo II da Resolução INEA nº 192/2019. Leia o documento oficial, confira seus dados e assine eletronicamente.</p></div>
                <div className="rounded-2xl border border-white/15 bg-white/10 px-5 py-4 backdrop-blur"><p className="text-xs font-bold text-slate-300">Vagas para assinatura</p><p className="mt-1 text-3xl font-black">{available}<span className="text-base text-slate-400">/{campaign.maxSignatures}</span></p></div>
              </div>
            </section>

            <div className="mt-5 grid gap-5 lg:grid-cols-[0.78fr_1.22fr]">
              <aside className="space-y-5">
                <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h2 className="font-black">Dados da saída</h2>
                  <dl className="mt-4 space-y-4 text-sm">
                    <Info icon={MapPin} label="Trilha" value={campaign.title} />
                    <Info icon={CalendarDays} label="Data" value={formatDate(campaign.visitDate)} />
                    <Info icon={UserRound} label="Guia responsável" value={`${campaign.guideName}${campaign.guideRegistration ? ` · ${campaign.guideRegistration}` : ""}`} />
                  </dl>
                </section>
                <section className="rounded-3xl border border-amber-200 bg-amber-50 p-5">
                  <h2 className="flex items-center gap-2 font-black text-amber-950"><AlertTriangle className="h-5 w-5" /> Regras essenciais</h2>
                  <ul className="mt-3 space-y-2 text-sm leading-relaxed text-amber-950/80"><li>Entrada somente com guia credenciado e dentro do horário autorizado.</li><li>É proibido acessar desacompanhado, acampar, fazer fogo, deixar resíduos ou retirar elementos naturais.</li><li>O acesso à piscina natural pode ser impedido por chuva, maré ou condições de segurança.</li><li>O visitante reconhece os riscos descritos no documento oficial.</li></ul>
                </section>
              </aside>

              <form onSubmit={submit} className="space-y-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-lg sm:p-7">
                <div><p className="text-xs font-black uppercase tracking-[0.18em] text-[#D96224]">Etapa única</p><h2 className="mt-1 text-2xl font-black">Confira, leia e assine</h2><p className="mt-1 text-sm text-slate-500">Use os mesmos dados do documento que será apresentado no passeio.</p></div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field className="sm:col-span-2" label="Nome completo" value={form.fullName} onChange={(value) => setForm({ ...form, fullName: value })} autoComplete="name" />
                  <Field label="CPF" value={form.cpf} onChange={(value) => setForm({ ...form, cpf: maskCpf(value) })} inputMode="numeric" autoComplete="off" />
                  <Field label="RG" value={form.rg} onChange={(value) => setForm({ ...form, rg: value })} autoComplete="off" />
                  <Field label="Telefone com DDD" value={form.phone} onChange={(value) => setForm({ ...form, phone: maskPhone(value) })} inputMode="tel" autoComplete="tel" />
                  <Field label="E-mail para comprovante" value={form.email} onChange={(value) => setForm({ ...form, email: value })} inputMode="email" autoComplete="email" />
                </div>

                <section className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h3 className="font-black">Documento oficial completo</h3><p className="text-xs text-slate-500">5 páginas · Resolução e Anexo II</p></div><div className="flex gap-2"><button type="button" onClick={() => setShowDocument((value) => !value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-black">{showDocument ? "Fechar leitura" : "Ler aqui"}</button><a href="/documentos/inea/resolucao-inea-192-2019.pdf" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-xl bg-[#10243A] px-3 py-2 text-xs font-black text-white"><ExternalLink className="h-3.5 w-3.5" /> Abrir PDF</a></div></div>
                  {showDocument ? <iframe title="Resolução INEA nº 192/2019" src="/documentos/inea/resolucao-inea-192-2019.pdf#page=1&view=FitH" className="mt-4 h-[65vh] min-h-[520px] w-full rounded-xl border bg-white" /> : null}
                </section>

                <div className="space-y-3">
                  <Consent checked={form.acceptedRisks} onChange={(value) => setForm({ ...form, acceptedRisks: value })}>Li o termo oficial e reconheço os riscos inerentes à visita e à atividade em ambiente natural.</Consent>
                  <Consent checked={form.acceptedRules} onChange={(value) => setForm({ ...form, acceptedRules: value })}>Comprometo-me a seguir a Resolução INEA nº 192/2019 e as orientações do guia responsável.</Consent>
                  <Consent checked={form.confirmedTruth} onChange={(value) => setForm({ ...form, confirmedTruth: value })}>Confirmo que os dados informados são verdadeiros e que esta assinatura é minha.</Consent>
                </div>

                <section><div className="mb-2 flex items-center justify-between"><label className="text-sm font-black">Assinatura do visitante</label><button type="button" onClick={() => signatureRef.current?.clear()} className="text-xs font-black text-[#D96224]">Limpar</button></div><div className="overflow-hidden rounded-2xl border-2 border-dashed border-slate-300 bg-white"><ResponsiveSignaturePad ref={signatureRef} height={210} /><p className="border-t bg-slate-50 px-3 py-2 text-center text-[11px] font-bold text-slate-500">Assine com o dedo ou com o mouse dentro do quadro</p></div></section>
                {error ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-700">{error}</p> : null}
                <button type="submit" disabled={submitting || !campaign.active || available === 0} className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#D96224] px-5 font-black text-white shadow-lg transition hover:bg-[#bf511b] disabled:cursor-not-allowed disabled:opacity-50">{submitting ? <><Loader2 className="h-5 w-5 animate-spin" /> Gerando documento...</> : <><FileCheck2 className="h-5 w-5" /> Assinar e gerar PDF</>}</button>
                <p className="text-center text-[11px] leading-relaxed text-slate-400">O sistema registra data, protocolo e hashes de integridade. O documento fica disponível apenas ao participante e à administração.</p>
              </form>
            </div>
          </>
        )}
      </div>
    </main>
  );
}

function Info({ icon: Icon, label, value }: { icon: typeof MapPin; label: string; value: string }) {
  return <div className="flex gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#E9F0F5] text-[#10243A]"><Icon className="h-4 w-4" /></span><div><dt className="text-[10px] font-black uppercase tracking-wider text-slate-400">{label}</dt><dd className="font-bold text-slate-800">{value}</dd></div></div>;
}

function Field({ label, value, onChange, className = "", ...props }: { label: string; value: string; onChange: (value: string) => void; className?: string; inputMode?: "text" | "numeric" | "tel" | "email"; autoComplete?: string }) {
  return <label className={className}><span className="mb-1.5 block text-xs font-black text-slate-600">{label}</span><input {...props} value={value} onChange={(event) => onChange(event.target.value)} required className="min-h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold outline-none transition focus:border-[#D96224] focus:ring-4 focus:ring-orange-100" /></label>;
}

function Consent({ checked, onChange, children }: { checked: boolean; onChange: (value: boolean) => void; children: React.ReactNode }) {
  return <label className="flex cursor-pointer gap-3 rounded-xl border border-slate-200 p-3 transition hover:bg-slate-50"><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} required className="mt-0.5 h-5 w-5 accent-[#D96224]" /><span className="text-sm font-medium leading-relaxed text-slate-700">{children}</span></label>;
}

function maskCpf(value: string) {
  return value.replace(/\D/g, "").slice(0, 11).replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}

function maskPhone(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 10) return digits.replace(/(\d{2})(\d)/, "($1) $2").replace(/(\d{4})(\d)/, "$1-$2");
  return digits.replace(/(\d{2})(\d)/, "($1) $2").replace(/(\d{5})(\d)/, "$1-$2");
}

function formatDate(value: string) {
  return new Date(`${value}T12:00:00`).toLocaleDateString("pt-BR", { dateStyle: "long" });
}
