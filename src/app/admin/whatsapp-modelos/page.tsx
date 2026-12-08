"use client";
import { useCallback, useEffect, useMemo, useState } from "react";

type Param = { key: string; label: string; auto?: string };
type Template = { name: string; category: "UTILITY" | "MARKETING"; group: string; title: string; body: string; params: Param[]; external?: string; needsAgenda?: boolean; contractButton?: boolean };
type Agenda = { id: string; title: string; date: string; departure_time: string | null; meeting_point: string | null };
type Row = { id: string; template: string; state: string; error_code: string | null; source: string; created_at: string; client_name: string | null };
type Client = { id: string; full_name: string; has_phone: boolean };

const groups: Record<string, string> = { reserva: "Reservas", pagamento: "Pagamentos", viagem: "Viagem", conta: "Conta", contratos: "Contratos", atendimento: "Atendimento", corrida: "Corrida", marketing: "Marketing", equipe: "Equipe" };
const states: Record<string, string> = { pending: "Na fila", retry: "Nova tentativa", sending: "Enviando", accepted: "Enviada", rejected: "Recusada", skipped: "Não enviada", uncertain: "Conferir na Meta" };
const autoLabel: Record<string, string> = { first_name: "nome do cliente", agenda_title: "nome da expedição", agenda_date: "data da expedição", departure_time: "horário de embarque da expedição", meeting_point: "local de embarque da expedição", requirements: "orientações da expedição", today: "data de hoje" };
const fmtDate = (d: string) => d ? d.slice(8, 10) + "/" + d.slice(5, 7) + "/" + d.slice(0, 4) : "";

export default function NiviTemplatesPage() {
  const [data, setData] = useState<{ enabled: boolean; templates: Template[]; agendas: Agenda[]; rows: Row[]; pending: number } | null>(null);
  const [error, setError] = useState(""); const [notice, setNotice] = useState(""); const [busy, setBusy] = useState(false);
  const [name, setName] = useState(""); const [target, setTarget] = useState<"client" | "agenda" | "marketing">("client");
  const [agendaId, setAgendaId] = useState(""); const [includePending, setIncludePending] = useState(false);
  const [vars, setVars] = useState<Record<string, string>>({});
  const [query, setQuery] = useState(""); const [clients, setClients] = useState<Client[]>([]); const [client, setClient] = useState<Client | null>(null);
  const [time, setTime] = useState("");

  const load = useCallback(async () => {
    try { const r = await fetch("/api/admin/nivi-templates", { cache: "no-store" }); const j = await r.json(); if (!r.ok) throw Error(j.error || "Falha ao carregar."); setData(j); setError(""); }
    catch (e) { setError(e instanceof Error ? e.message : "Falha ao carregar."); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const template = useMemo(() => data?.templates.find(t => t.name === name), [data, name]);
  const agenda = data?.agendas.find(a => a.id === agendaId);
  useEffect(() => { setVars({}); if (template?.category !== "MARKETING" && target === "marketing") setTarget("client"); }, [name, template, target]);
  useEffect(() => { setTime(agenda?.departure_time?.slice(0, 5) || ""); }, [agenda]);

  async function post(body: Record<string, unknown>) {
    const r = await fetch("/api/admin/nivi-templates", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw Error(j.error || "Falha."); return j;
  }
  async function search(q: string) {
    setQuery(q); setClient(null);
    if (q.trim().length < 2) { setClients([]); return; }
    try { setClients((await post({ action: "search_clients", query: q })).clients || []); } catch { setClients([]); }
  }
  async function send() {
    if (!template) return;
    const who = target === "client" ? client?.full_name : target === "agenda" ? `todos os participantes ${includePending ? "(pagos e pendentes) " : "pagos "}de ${agenda?.title || "?"}` : "todos os clientes que autorizaram ofertas";
    if (!window.confirm(`Enviar "${template.title}" para ${who}?`)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const j = await post({ action: "send", confirmed: true, template: template.name, agendaId: agendaId || null, vars,
        target: target === "client" ? { kind: "client", clientId: client?.id } : target === "agenda" ? { kind: "agenda", agendaId, includePending } : { kind: "marketing" } });
      setNotice(`${j.queued} mensagem(ns) na fila${j.total > j.queued ? ` (${j.total - j.queued} já estavam na fila)` : ""}.${j.enabled ? "" : " O envio está desligado: ative NIVI_TEMPLATES_ENABLED na Vercel."}`);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Falha."); } finally { setBusy(false); }
  }
  async function drain() { setBusy(true); try { const j = await post({ action: "drain" }); setNotice("Fila processada: " + JSON.stringify(j.result)); await load(); } catch (e) { setError(e instanceof Error ? e.message : "Falha."); } finally { setBusy(false); } }
  async function saveTime() { setBusy(true); try { await post({ action: "set_departure", agendaId, time }); setNotice("Horário de embarque salvo."); await load(); } catch (e) { setError(e instanceof Error ? e.message : "Falha."); } finally { setBusy(false); } }

  if (!data) return <main className="mx-auto max-w-5xl p-6">{error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p> : "Carregando…"}</main>;
  const manual = data.templates.filter(t => !t.external);
  const ready = template && (target !== "client" || client) && (target !== "agenda" || agendaId);
  return <main className="mx-auto max-w-5xl space-y-6 p-6 text-slate-900">
    <header>
      <h1 className="text-2xl font-semibold">Modelos de WhatsApp da Nivi</h1>
      <p className="mt-1 text-sm text-slate-600">{data.templates.length} modelos aprovados na Meta. Os automáticos saem sozinhos; aqui você envia qualquer um manualmente.</p>
      {!data.enabled && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Envio desligado. As mensagens ficam na fila até você criar <b>NIVI_TEMPLATES_ENABLED=true</b> na Vercel.</p>}
    </header>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
    {notice && <p className="rounded-lg bg-emerald-50 p-3 text-emerald-900">{notice}</p>}

    <section className="space-y-4 rounded-2xl border p-5">
      <h2 className="text-lg font-semibold">Enviar mensagem</h2>
      <label className="block text-sm font-medium">Modelo
        <select value={name} onChange={e => setName(e.target.value)} className="mt-1 w-full rounded-lg border p-2">
          <option value="">Escolha…</option>
          {Object.keys(groups).map(g => <optgroup key={g} label={groups[g]}>{manual.filter(t => t.group === g).map(t => <option key={t.name} value={t.name}>{t.title}{t.category === "MARKETING" ? " (marketing)" : ""}</option>)}</optgroup>)}
        </select>
      </label>
      {template && <>
        <p className="rounded-lg bg-slate-50 p-3 text-sm whitespace-pre-line">{template.body}</p>
        {template.category === "MARKETING" && <p className="text-xs text-amber-800">Marketing: só chega a quem autorizou ofertas no WhatsApp. Os demais são ignorados.</p>}
        <div className="flex flex-wrap gap-4 text-sm">
          {(["client", "agenda", ...(template.category === "MARKETING" ? ["marketing"] : [])] as ("client" | "agenda" | "marketing")[]).map(k => <label key={k} className="flex items-center gap-2"><input type="radio" checked={target === k} onChange={() => setTarget(k)} />{k === "client" ? "Um cliente" : k === "agenda" ? "Participantes de uma expedição" : "Toda a base autorizada"}</label>)}
        </div>
        {target === "client" && <div>
          <input value={client ? client.full_name : query} onChange={e => void search(e.target.value)} placeholder="Nome, telefone ou CPF" className="w-full rounded-lg border p-2" />
          {!client && clients.length > 0 && <ul className="mt-1 max-h-48 overflow-auto rounded-lg border">{clients.map(c => <li key={c.id}><button type="button" disabled={!c.has_phone} onClick={() => setClient(c)} className="w-full p-2 text-left hover:bg-slate-50 disabled:opacity-40">{c.full_name}{c.has_phone ? "" : " (sem WhatsApp)"}</button></li>)}</ul>}
        </div>}
        {(target === "agenda" || template.needsAgenda) && <label className="block text-sm font-medium">Expedição{target !== "agenda" && " (preenche os dados da viagem)"}
          <select value={agendaId} onChange={e => setAgendaId(e.target.value)} className="mt-1 w-full rounded-lg border p-2">
            <option value="">Escolha…</option>
            {data.agendas.map(a => <option key={a.id} value={a.id}>{fmtDate(a.date)} — {a.title}</option>)}
          </select>
        </label>}
        {target === "agenda" && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={includePending} onChange={e => setIncludePending(e.target.checked)} />Incluir reservas pendentes</label>}
        {template.params.map(p => p.auto === "first_name" ? null : <label key={p.key} className="block text-sm font-medium">{p.label}
          <input value={vars[p.key] || ""} onChange={e => setVars(v => ({ ...v, [p.key]: e.target.value }))} maxLength={p.key === "orientacoes" ? 500 : 200}
            placeholder={p.auto ? `Automático: ${autoLabel[p.auto]}` : ""} className="mt-1 w-full rounded-lg border p-2" />
        </label>)}
        {template.contractButton && <p className="text-xs text-slate-600">O botão leva um link novo e individual de assinatura (válido por 14 dias).</p>}
        <button type="button" disabled={!ready || busy} onClick={() => void send()} className="rounded-lg bg-[#F17B37] px-5 py-2 font-semibold text-white disabled:opacity-40">Enviar</button>
      </>}
    </section>

    <section className="space-y-3 rounded-2xl border p-5">
      <h2 className="text-lg font-semibold">Horário de embarque</h2>
      <p className="text-sm text-slate-600">Com horário e local de embarque preenchidos, a Nivi envia sozinha as instruções 2 dias antes e o lembrete 1 dia antes.</p>
      <div className="flex flex-wrap items-end gap-3">
        <select value={agendaId} onChange={e => setAgendaId(e.target.value)} className="rounded-lg border p-2"><option value="">Expedição…</option>{data.agendas.map(a => <option key={a.id} value={a.id}>{fmtDate(a.date)} — {a.title}{a.departure_time ? " · " + a.departure_time.slice(0, 5) : ""}</option>)}</select>
        <input type="time" value={time} onChange={e => setTime(e.target.value)} className="rounded-lg border p-2" />
        <button type="button" disabled={!agendaId || !time || busy} onClick={() => void saveTime()} className="rounded-lg border px-4 py-2 disabled:opacity-40">Salvar</button>
      </div>
      {agenda && !agenda.meeting_point && <p className="text-xs text-amber-800">Esta expedição não tem local de embarque cadastrado.</p>}
    </section>

    <section className="space-y-3 rounded-2xl border p-5">
      <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">Últimos envios</h2>
        <div className="flex gap-2"><span className="text-sm text-slate-600">{data.pending} na fila</span>
          <button type="button" onClick={() => void load()} className="rounded-lg border px-3 py-1 text-sm">Atualizar</button>
          <button type="button" disabled={busy || !data.enabled} onClick={() => void drain()} className="rounded-lg border px-3 py-1 text-sm disabled:opacity-40">Processar fila agora</button></div></div>
      <table className="w-full text-sm"><thead><tr className="text-left text-slate-500"><th>Quando</th><th>Modelo</th><th>Cliente</th><th>Situação</th></tr></thead>
        <tbody>{data.rows.map(r => <tr key={r.id} className="border-t"><td className="py-1">{new Date(r.created_at).toLocaleString("pt-BR")}</td><td>{data.templates.find(t => t.name === r.template)?.title || r.template}</td><td>{r.client_name || "—"}</td><td>{states[r.state] || r.state}{r.error_code ? ` (${r.error_code})` : ""}</td></tr>)}</tbody></table>
    </section>
  </main>;
}
