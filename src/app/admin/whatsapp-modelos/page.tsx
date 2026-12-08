"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, CheckCheck, Clock, Loader2, RefreshCw, Search, Send, Users, User, Megaphone, X } from "lucide-react";

type Param = { key: string; label: string; auto?: string };
type Template = { name: string; category: "UTILITY" | "MARKETING"; group: string; title: string; body: string; params: Param[]; external?: string; needsAgenda?: boolean; contractButton?: boolean };
type Agenda = { id: string; title: string; date: string; departure_time: string | null; meeting_point: string | null };
type Row = { id: string; template: string; state: string; error_code: string | null; source: string; created_at: string; client_name: string | null };
type Client = { id: string; full_name: string; has_phone: boolean };
type Data = { enabled: boolean; templates: Template[]; agendas: Agenda[]; rows: Row[]; pending: number };
type Target = "client" | "agenda" | "marketing";
type Tab = "enviar" | "embarque" | "historico";

const groups: [string, string][] = [["reserva", "Reservas"], ["pagamento", "Pagamentos"], ["viagem", "Viagem"], ["conta", "Conta"], ["contratos", "Contratos"], ["atendimento", "Atendimento"], ["corrida", "Corrida"], ["marketing", "Marketing"], ["equipe", "Equipe"]];

// Quando cada modelo sai sozinho (para o admin saber que não precisa mandar à mão).
const automatic: Record<string, string> = {
  nivi_reserva_criada: "30 min depois da reserva, se ainda não paga",
  nivi_pagamento_confirmado: "quando o pagamento é confirmado",
  nivi_reserva_confirmada: "para acompanhantes, quando o pagamento é confirmado",
  nivi_reserva_cancelada: "quando uma reserva paga é cancelada",
  nivi_reserva_expirada: "quando o prazo de pagamento acaba",
  nivi_reembolso_concluido: "quando a reserva é estornada",
  nivi_parcelamento_criado: "quando o plano é criado",
  nivi_parcela_paga: "a cada parcela paga",
  nivi_quitacao_confirmada: "na última parcela",
  nivi_cobranca_cancelada: "quando a cobrança é cancelada",
  nivi_checklist_aventura: "5 dias antes da viagem",
  nivi_instrucoes_embarque: "2 dias antes da viagem",
  nivi_lembrete_embarque: "1 dia antes da viagem",
  nivi_agradecimento_viagem: "1 dia depois da viagem",
  nivi_avaliacao_experiencia: "3 dias depois da viagem",
  nivi_album_disponivel: "quando a expedição ganha fotos",
  nivi_boas_vindas: "no cadastro",
  nivi_atualizacao_cadastral: "quando telefone ou e-mail mudam",
  nivi_lembrete_assinatura: "3 dias depois de um convite sem assinatura",
  nivi_corrida_inscricao: "na inscrição da Corrida",
  nivi_pontos_creditados: "quando entram pontos",
  nivi_guia_pagamento_confirmado: "para os guias, a cada pagamento",
};
const noButton = new Set(["nivi_aniversario", "nivi_convite_grupo", "nivi_atendimento_aberto", "nivi_retorno_atendimento", "nivi_atendimento_encerrado", "nivi_avaliacao_atendimento", "nivi_privacidade_solicitacao", "nivi_guia_pagamento_confirmado", "nivi_retorno_viagem", "nivi_alerta_climatico"]);
const buttons: Record<string, string> = {
  nivi_reativacao_cliente: "Ver aventuras", nivi_oferta_especial: "Ver aventuras", nivi_ultimas_vagas: "Ver aventuras", nivi_nova_aventura: "Ver aventuras",
  nivi_recuperacao_carrinho: "Ver meu carrinho", nivi_premio_conquistado: "Consultar prêmio", nivi_corrida_resultado: "Ver resultado",
  nivi_corrida_inscricao: "Ver minha participação", nivi_avaliacao_experiencia: "Avaliar minha viagem", nivi_recuperacao_acesso: "Acessar minha conta",
  nivi_cadastro_pendente: "Concluir cadastro", nivi_renovacao_contratos: "Ler e assinar termos", nivi_lembrete_assinatura: "Ler e assinar termos",
};
const states: Record<string, { label: string; tone: string }> = {
  pending: { label: "Na fila", tone: "bg-slate-100 text-slate-700" },
  retry: { label: "Tentando de novo", tone: "bg-amber-100 text-amber-800" },
  sending: { label: "Enviando", tone: "bg-sky-100 text-sky-800" },
  accepted: { label: "Enviada", tone: "bg-emerald-100 text-emerald-800" },
  rejected: { label: "Recusada", tone: "bg-red-100 text-red-800" },
  skipped: { label: "Não enviada", tone: "bg-slate-100 text-slate-500" },
  uncertain: { label: "Conferir", tone: "bg-orange-100 text-orange-800" },
};
const skipReasons: Record<string, string> = {
  no_marketing_consent: "sem autorização de marketing", refused_marketing: "recusou ofertas", no_whatsapp: "sem WhatsApp", status_changed: "situação mudou",
  stale: "ficou velha na fila", pausado_pelo_admin: "pausada", agenda_changed: "data da viagem mudou", client_missing: "cliente apagado",
};
const brDate = (d: string) => (d ? d.slice(8, 10) + "/" + d.slice(5, 7) + "/" + d.slice(0, 4) : "");
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export default function NiviTemplatesPage() {
  const [data, setData] = useState<Data | null>(null);
  const [tab, setTab] = useState<Tab>("enviar");
  const [error, setError] = useState(""); const [notice, setNotice] = useState(""); const [busy, setBusy] = useState(false);
  const [find, setFind] = useState(""); const [group, setGroup] = useState("");
  const [name, setName] = useState(""); const [target, setTarget] = useState<Target>("client");
  const [agendaId, setAgendaId] = useState(""); const [includePending, setIncludePending] = useState(false);
  const [vars, setVars] = useState<Record<string, string>>({});
  const [query, setQuery] = useState(""); const [clients, setClients] = useState<Client[]>([]); const [client, setClient] = useState<Client | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [timeAgenda, setTimeAgenda] = useState(""); const [time, setTime] = useState("");

  const load = useCallback(async () => {
    try { const r = await fetch("/api/admin/nivi-templates", { cache: "no-store" }); const j = await r.json(); if (!r.ok) throw Error(j.error || "Não foi possível carregar os modelos."); setData(j); setError(""); }
    catch (e) { setError(e instanceof Error ? e.message : "Não foi possível carregar os modelos."); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const template = useMemo(() => data?.templates.find(t => t.name === name), [data, name]);
  const agenda = data?.agendas.find(a => a.id === agendaId);
  const upcoming = useMemo(() => (data?.agendas || []).filter(a => a.date >= new Date().toISOString().slice(0, 10)), [data]);

  function pick(t: Template) {
    setName(t.name); setVars({}); setConfirming(false); setNotice("");
    if (t.category !== "MARKETING" && target === "marketing") setTarget("client");
  }
  async function post(body: Record<string, unknown>) {
    const r = await fetch("/api/admin/nivi-templates", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw Error(j.error || "Não foi possível concluir."); return j;
  }
  async function search(q: string) {
    setQuery(q); setClient(null); setConfirming(false);
    if (q.trim().length < 2) { setClients([]); return; }
    try { setClients((await post({ action: "search_clients", query: q })).clients || []); } catch { setClients([]); }
  }
  async function send() {
    if (!template) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const j = await post({ action: "send", confirmed: true, template: template.name, agendaId: agendaId || null, vars,
        target: target === "client" ? { kind: "client", clientId: client?.id } : target === "agenda" ? { kind: "agenda", agendaId, includePending } : { kind: "marketing" } });
      const repeated = j.total - j.queued;
      setNotice(j.queued === 0 ? "Nenhuma mensagem nova: essas pessoas já estavam na fila." : `${j.queued === 1 ? "Mensagem enviada para a fila" : `${j.queued} mensagens enviadas para a fila`}${repeated > 0 ? ` (${repeated} já estavam na fila)` : ""}.${j.enabled ? "" : " O envio está desligado na Vercel: elas saem quando NIVI_TEMPLATES_ENABLED for ligado."}`);
      setConfirming(false); setVars({}); setClient(null); setQuery(""); setClients([]);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível enviar."); } finally { setBusy(false); }
  }
  async function drain() { setBusy(true); setError(""); try { const j = await post({ action: "drain" }); setNotice(`Fila processada: ${j.result?.processed ?? 0} mensagem(ns).`); await load(); } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível processar a fila."); } finally { setBusy(false); } }
  async function saveTime() { setBusy(true); setError(""); try { await post({ action: "set_departure", agendaId: timeAgenda, time }); setNotice("Horário de embarque salvo."); await load(); } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível salvar."); } finally { setBusy(false); } }

  // Texto exatamente como o cliente vai ver, com o que já dá para preencher.
  const preview = useMemo(() => {
    if (!template) return null;
    const firstName = (client?.full_name || "").trim().split(/\s+/)[0] || "Maria";
    const auto = (p: Param) => p.auto === "first_name" ? firstName : p.auto === "agenda_title" ? agenda?.title : p.auto === "agenda_date" ? brDate(agenda?.date || "")
      : p.auto === "departure_time" ? agenda?.departure_time?.slice(0, 5) : p.auto === "meeting_point" ? agenda?.meeting_point : p.auto === "today" ? new Date().toLocaleDateString("pt-BR") : undefined;
    const parts: { text: string; missing?: boolean }[] = [];
    let rest = template.body;
    template.params.forEach((p, i) => {
      const [before, after = ""] = rest.split(`{{${i + 1}}}`);
      parts.push({ text: before });
      // Igual ao envio: a Meta não aceita quebra de linha dentro de um campo.
      const value = String((vars[p.key] || "").trim() || auto(p) || "").replace(/[\r\n\t]+/g, " ").replace(/ {2,}/g, " ").trim();
      parts.push(value ? { text: value } : { text: p.label, missing: true });
      rest = after;
    });
    parts.push({ text: rest });
    return parts;
  }, [template, vars, agenda, client]);

  const missing = (preview || []).filter(s => s.missing).map(s => s.text);
  const needsAgendaPick = !!template && (target === "agenda" || template.params.some(p => p.auto && p.auto !== "first_name" && p.auto !== "today"));
  const ready = !!template && missing.length === 0 && (target !== "client" || !!client) && (target !== "agenda" || !!agendaId);
  const who = target === "client" ? client?.full_name : target === "agenda" ? `quem tem reserva ${includePending ? "paga ou pendente" : "paga"} em ${agenda?.title || "?"}` : "todos que autorizaram ofertas";

  if (!data) return <main className="flex min-h-screen items-center justify-center bg-[#F3F5F8] text-slate-600">{error ? <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">{error}</p> : <Loader2 className="h-6 w-6 animate-spin" aria-label="Carregando" />}</main>;

  const manual = data.templates.filter(t => !t.external);
  const visible = manual.filter(t => (!group || t.group === group) && (!find || plain(t.title + " " + t.body).includes(plain(find))));

  return <main className="min-h-screen bg-[#F3F5F8] pb-16 text-slate-800">
    <header className="bg-[#1B2B48] text-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-5 py-6">
        <a href="/admin" className="rounded-full p-2 text-white/70 hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-white" aria-label="Voltar ao painel"><ArrowLeft className="h-5 w-5" /></a>
        <div className="flex-1">
          <h1 className="text-2xl font-bold tracking-tight">Mensagens da Nivi</h1>
          <p className="text-sm text-white/70">{data.templates.length} modelos aprovados no WhatsApp oficial · {Object.keys(automatic).length} saem sozinhos</p>
        </div>
        <span className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold ${data.enabled ? "bg-emerald-400/15 text-emerald-200" : "bg-amber-400/15 text-amber-200"}`}>
          <span className={`h-2 w-2 rounded-full ${data.enabled ? "bg-emerald-300" : "bg-amber-300"}`} />{data.enabled ? "Envio ligado" : "Envio desligado"}
        </span>
      </div>
      <nav className="mx-auto flex max-w-6xl gap-1 px-5" aria-label="Seções">
        {([["enviar", "Enviar mensagem"], ["embarque", "Horários de embarque"], ["historico", `Histórico${data.pending ? ` (${data.pending} na fila)` : ""}`]] as [Tab, string][]).map(([k, l]) =>
          <button key={k} type="button" onClick={() => setTab(k)} aria-current={tab === k ? "page" : undefined}
            className={`rounded-t-xl px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${tab === k ? "bg-[#F3F5F8] text-[#1B2B48]" : "text-white/75 hover:text-white"}`}>{l}</button>)}
      </nav>
    </header>

    <div className="mx-auto max-w-6xl px-5 pt-6">
      {error && <p role="alert" className="mb-4 flex items-start justify-between gap-3 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}<button type="button" onClick={() => setError("")} aria-label="Fechar"><X className="h-4 w-4" /></button></p>}
      {notice && <p role="status" className="mb-4 flex items-start justify-between gap-3 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900"><span className="flex gap-2"><Check className="h-5 w-5 shrink-0" />{notice}</span><button type="button" onClick={() => setNotice("")} aria-label="Fechar"><X className="h-4 w-4" /></button></p>}

      {tab === "enviar" && <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-5">
          <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            <h2 className="mb-3 text-lg font-bold text-[#1B2B48]"><span className="mr-2 text-[#F17B37]">1</span>Escolha a mensagem</h2>
            <label className="relative block">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input value={find} onChange={e => setFind(e.target.value)} type="search" autoComplete="off" placeholder="Procurar: embarque, pagamento, aniversário…" className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm focus:border-[#F17B37] focus:outline-none focus:ring-2 focus:ring-[#F17B37]/30" />
            </label>
            <div className="mt-3 flex flex-wrap gap-2">
              {[["", "Todas"], ...groups].map(([k, l]) => <button key={k} type="button" onClick={() => setGroup(k)} aria-pressed={group === k}
                className={`rounded-full px-3 py-1 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F17B37] ${group === k ? "bg-[#1B2B48] text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>{l}</button>)}
            </div>
            <ul className="mt-4 max-h-[340px] space-y-1 overflow-y-auto pr-1">
              {visible.length === 0 && <li className="p-4 text-sm text-slate-500">Nenhum modelo com “{find}”. Tente outra palavra.</li>}
              {visible.map(t => <li key={t.name}>
                <button type="button" onClick={() => pick(t)} aria-pressed={name === t.name}
                  className={`w-full rounded-xl px-3 py-2.5 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F17B37] ${name === t.name ? "bg-[#FFF1E8] ring-2 ring-[#F17B37]" : "hover:bg-slate-50"}`}>
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900">{t.title}</span>
                    {t.category === "MARKETING" && <span className="rounded-md bg-violet-100 px-1.5 py-0.5 text-xs font-medium text-violet-800">só quem autorizou</span>}
                    {automatic[t.name] && <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-xs font-medium text-emerald-800">sai sozinha</span>}
                  </span>
                  <span className="mt-0.5 block truncate text-sm text-slate-500">{t.body.replace(/\{\{\d+\}\}/g, "…")}</span>
                </button>
              </li>)}
            </ul>
          </section>

          {template && <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            <h2 className="mb-3 text-lg font-bold text-[#1B2B48]"><span className="mr-2 text-[#F17B37]">2</span>Para quem</h2>
            {automatic[template.name] && <p className="mb-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">Esta mensagem já sai sozinha {automatic[template.name]}. Envie à mão só se precisar repetir ou corrigir.</p>}
            <div className="grid gap-2 sm:grid-cols-3">
              {([["client", "Um cliente", User], ["agenda", "Uma expedição", Users], ...(template.category === "MARKETING" ? [["marketing", "Toda a base", Megaphone]] : [])] as [Target, string, typeof User][]).map(([k, l, Icon]) =>
                <button key={k} type="button" onClick={() => { setTarget(k); setConfirming(false); }} aria-pressed={target === k}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-3 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F17B37] ${target === k ? "border-[#F17B37] bg-[#FFF1E8] text-[#B4501C]" : "border-slate-200 text-slate-600 hover:border-slate-300"}`}><Icon className="h-4 w-4" />{l}</button>)}
            </div>
            {target === "client" && <div className="mt-3">
              {client ? <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5"><span className="font-semibold">{client.full_name}</span><button type="button" onClick={() => { setClient(null); setQuery(""); }} className="text-sm text-slate-500 underline">trocar</button></div>
                : <><input value={query} onChange={e => void search(e.target.value)} autoComplete="off" placeholder="Nome, telefone ou CPF" className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-[#F17B37] focus:outline-none focus:ring-2 focus:ring-[#F17B37]/30" />
                  {clients.length > 0 && <ul className="mt-1 max-h-52 overflow-y-auto rounded-xl border border-slate-200">{clients.map(c => <li key={c.id}><button type="button" disabled={!c.has_phone} onClick={() => setClient(c)} className="w-full px-3 py-2 text-left text-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40">{c.full_name}{c.has_phone ? "" : " · sem WhatsApp"}</button></li>)}</ul>}</>}
            </div>}
            {target === "marketing" && <p className="mt-3 text-sm text-slate-600">Vai só para quem autorizou ofertas no WhatsApp. Quem não autorizou é pulado automaticamente.</p>}
            {needsAgendaPick && <label className="mt-3 block text-sm font-semibold text-slate-700">Expedição
              <select value={agendaId} onChange={e => { setAgendaId(e.target.value); setConfirming(false); }} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-normal focus:border-[#F17B37] focus:outline-none focus:ring-2 focus:ring-[#F17B37]/30">
                <option value="">Escolha…</option>
                {data.agendas.map(a => <option key={a.id} value={a.id}>{brDate(a.date)} · {a.title}</option>)}
              </select>
            </label>}
            {target === "agenda" && <label className="mt-2 flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={includePending} onChange={e => setIncludePending(e.target.checked)} className="h-4 w-4 accent-[#F17B37]" />Incluir quem ainda não pagou</label>}
          </section>}

          {template && template.params.some(p => p.auto !== "first_name" && p.auto !== "today") && <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            <h2 className="mb-1 text-lg font-bold text-[#1B2B48]"><span className="mr-2 text-[#F17B37]">3</span>Complete a mensagem</h2>
            <p className="mb-3 text-sm text-slate-500">Os campos com dados da expedição se preenchem sozinhos. Escreva só para mudar.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {template.params.filter(p => p.auto !== "first_name" && p.auto !== "today").map(p => {
                const filled = p.auto && agenda;
                return <label key={p.key} className={`block text-sm font-semibold text-slate-700 ${p.key === "orientacoes" || p.key === "alerta" || p.key === "mudanca" || p.key === "atualizacao" ? "sm:col-span-2" : ""}`}>{p.label}
                  <input value={vars[p.key] || ""} onChange={e => { setVars(v => ({ ...v, [p.key]: e.target.value })); setConfirming(false); }} maxLength={p.key === "orientacoes" ? 500 : 200} autoComplete="off"
                    placeholder={filled ? "Preenchido pela expedição" : p.auto ? "Escolha a expedição ou escreva" : ""}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-normal focus:border-[#F17B37] focus:outline-none focus:ring-2 focus:ring-[#F17B37]/30" />
                </label>;
              })}
            </div>
          </section>}
        </div>

        <aside className="min-w-0 lg:sticky lg:top-6 lg:self-start">
          <div className="overflow-hidden rounded-[28px] bg-[#1B2B48] p-2 shadow-xl">
            <div className="flex items-center gap-3 px-3 py-2.5 text-white">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F17B37] text-sm font-bold">N</span>
              <span className="leading-tight"><span className="block text-sm font-semibold">Mais Trilha Menos Estresse</span><span className="block text-xs text-white/60">conta comercial</span></span>
            </div>
            <div className="min-h-[360px] rounded-[22px] bg-[#ECE5DD] p-3">
              {!template ? <p className="mt-32 text-center text-sm text-slate-500">Escolha uma mensagem para ver como o cliente recebe.</p> :
                <div className="max-w-[92%] rounded-xl rounded-tl-sm bg-white text-[15px] shadow-sm">
                  <div className="px-3 pt-2.5">
                    <p className="font-bold text-slate-900">{template.title}</p>
                    <p className="mt-1 whitespace-pre-line leading-snug text-slate-800">{preview?.map((s, i) => s.missing ? <mark key={i} className="rounded bg-[#FFE0CC] px-1 text-[#B4501C]">{s.text}</mark> : <span key={i}>{s.text}</span>)}</p>
                    <p className="mt-2 text-xs text-slate-400">Mais Trilha Menos Estresse</p>
                    <p className="flex justify-end gap-1 pb-1.5 text-[11px] text-slate-400">{new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}<CheckCheck className="h-3.5 w-3.5 text-sky-500" /></p>
                  </div>
                  {!noButton.has(template.name) && <p className="border-t border-slate-100 py-2 text-center text-sm font-semibold text-[#0B84C7]">{buttons[template.name] || "Ver meu perfil"}</p>}
                </div>}
            </div>
          </div>
          {template && <div className="mt-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
            {missing.length > 0 ? <p className="text-sm text-slate-600">Falta: <span className="font-semibold text-[#B4501C]">{missing.join(", ")}</span></p>
              : target === "client" && !client ? <p className="text-sm text-slate-600">Escolha o cliente.</p>
              : target === "agenda" && !agendaId ? <p className="text-sm text-slate-600">Escolha a expedição.</p>
              : !confirming ? <button type="button" onClick={() => setConfirming(true)} disabled={!ready} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#F17B37] py-3 font-bold text-white transition-colors hover:bg-[#D9662A] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F17B37] disabled:opacity-40"><Send className="h-4 w-4" />Revisar e enviar</button>
              : <div><p className="text-sm text-slate-700">Enviar <b>{template.title}</b> para <b>{who}</b>?</p>
                <div className="mt-3 flex gap-2"><button type="button" onClick={() => setConfirming(false)} className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-semibold text-slate-600">Voltar</button>
                  <button type="button" onClick={() => void send()} disabled={busy} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#1B2B48] py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}Enviar agora</button></div></div>}
          </div>}
        </aside>
      </div>}

      {tab === "embarque" && <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <h2 className="text-lg font-bold text-[#1B2B48]">Horários de embarque</h2>
        <p className="mt-1 max-w-2xl text-sm text-slate-600">Com horário e local preenchidos, a Nivi manda as instruções de embarque 2 dias antes e o lembrete 1 dia antes, sem você precisar fazer nada.</p>
        <ul className="mt-4 divide-y divide-slate-100">
          {upcoming.length === 0 && <li className="py-6 text-sm text-slate-500">Nenhuma expedição futura na agenda.</li>}
          {upcoming.map(a => {
            const editing = timeAgenda === a.id;
            const ok = a.departure_time && a.meeting_point;
            return <li key={a.id} className="flex flex-wrap items-center gap-3 py-3">
              <span className="w-24 text-sm font-semibold text-slate-500">{brDate(a.date)}</span>
              <span className="min-w-[180px] flex-1 font-semibold text-slate-900">{a.title}</span>
              {editing ? <span className="flex items-center gap-2">
                <input type="time" value={time} onChange={e => setTime(e.target.value)} aria-label={`Horário de embarque de ${a.title}`} className="rounded-xl border border-slate-200 px-3 py-2 focus:border-[#F17B37] focus:outline-none focus:ring-2 focus:ring-[#F17B37]/30" />
                <button type="button" disabled={!time || busy} onClick={() => void saveTime().then(() => setTimeAgenda(""))} className="rounded-xl bg-[#F17B37] px-4 py-2 text-sm font-bold text-white disabled:opacity-40">Salvar</button>
                <button type="button" onClick={() => setTimeAgenda("")} className="text-sm text-slate-500 underline">cancelar</button>
              </span> : <>
                <span className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${ok ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
                  <Clock className="h-3.5 w-3.5" />{a.departure_time ? a.departure_time.slice(0, 5) : "sem horário"}{!a.meeting_point && " · sem local"}
                </span>
                <button type="button" onClick={() => { setTimeAgenda(a.id); setTime(a.departure_time?.slice(0, 5) || ""); }} className="rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:border-slate-300">{a.departure_time ? "Alterar" : "Definir horário"}</button>
              </>}
            </li>;
          })}
        </ul>
      </section>}

      {tab === "historico" && <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-[#1B2B48]">Últimos envios</h2>
          <div className="flex gap-2">
            <button type="button" onClick={() => void load()} className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700"><RefreshCw className="h-4 w-4" />Atualizar</button>
            {data.pending > 0 && <button type="button" disabled={busy || !data.enabled} onClick={() => void drain()} className="rounded-xl bg-[#1B2B48] px-3 py-2 text-sm font-semibold text-white disabled:opacity-40">Enviar os {data.pending} da fila agora</button>}
          </div>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead><tr className="text-left text-slate-500"><th className="pb-2 font-medium">Quando</th><th className="pb-2 font-medium">Mensagem</th><th className="pb-2 font-medium">Cliente</th><th className="pb-2 font-medium">Situação</th></tr></thead>
            <tbody>{data.rows.map(r => { const s = states[r.state] || { label: r.state, tone: "bg-slate-100" }; const why = r.error_code ? skipReasons[r.error_code] || r.error_code : "";
              return <tr key={r.id} className="border-t border-slate-100"><td className="py-2.5 text-slate-500">{new Date(r.created_at).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</td><td className="py-2.5 font-medium text-slate-800">{data.templates.find(t => t.name === r.template)?.title || r.template}</td><td className="py-2.5 text-slate-600">{r.client_name || "—"}</td><td className="py-2.5"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${s.tone}`}>{s.label}</span>{why && <span className="ml-2 text-xs text-slate-500">{why}</span>}</td></tr>; })}</tbody>
          </table>
        </div>
      </section>}
    </div>
  </main>;
}
