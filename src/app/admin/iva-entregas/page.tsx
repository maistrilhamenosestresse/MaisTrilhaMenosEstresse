"use client";
import { useCallback, useEffect, useState } from "react";

type Item = { id: string; idempotency_key: string; target: string; attempts: number; created_at: string; last_error: string | null; provider_message_id: string | null };
export default function IvaDeliveriesPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [disabled, setDisabled] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [decision, setDecision] = useState<"observed_sent" | "not_found">("observed_sent");
  const [note, setNote] = useState("");
  const [providerMessageId, setProviderMessageId] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/iva-outbox", { cache: "no-store" });
      if (!response.ok) throw new Error(response.status === 403 ? "Acesso administrativo necessário." : "Não foi possível consultar as entregas.");
      const body = await response.json();
      setItems(body.items || []); setDisabled(Boolean(body.disabled)); setError("");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Falha na consulta."); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  async function submit() {
    if (!selected || note.trim().length < 8) { setError("Descreva a evidência da revisão em pelo menos 8 caracteres."); return; }
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/admin/iva-outbox", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: selected, decision, note: note.trim(), providerMessageId: providerMessageId.trim() || undefined }) });
      if (!response.ok) throw new Error((await response.json()).error || "Falha ao registrar revisão.");
      setSelected(null); setNote(""); setProviderMessageId(""); await refresh();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Falha na revisão."); }
    finally { setBusy(false); }
  }
  return <main className="mx-auto max-w-4xl p-6 text-slate-900">
    <h1 className="text-2xl font-semibold">Entregas incertas da Nivi</h1>
    <p className="mt-2 text-sm text-slate-600">Confira o histórico no WA-AKG antes de decidir. Esta tela nunca reenvia mensagens.</p>
    {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
    {disabled ? <p className="mt-5 rounded-lg bg-amber-50 p-4">Revisão desativada. Aplique a migration de teste e configure IVA_OUTBOX_REVIEW_ENABLED apenas após validação.</p>
      : <><button type="button" onClick={() => void refresh()} className="mt-5 rounded-lg border px-4 py-2">Atualizar</button>
      <div className="mt-4 space-y-3">{items.length === 0 && <p>Nenhuma entrega incerta encontrada.</p>}
        {items.map((item) => <section key={item.id} className="rounded-xl border bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">Destino {item.target}</p><span className="text-xs text-slate-500">{new Date(item.created_at).toLocaleString("pt-BR")}</span></div>
          <p className="mt-2 break-all text-xs text-slate-600">Chave: {item.idempotency_key} · Tentativas: {item.attempts}</p>
          <p className="mt-1 text-sm text-slate-700">{item.last_error || "Resultado do provedor não confirmado"}</p>
          <button type="button" onClick={() => { setSelected(item.id); setError(""); }} className="mt-3 rounded-lg bg-slate-900 px-4 py-2 text-sm text-white">Investigar</button>
        </section>)}
      </div></>}
    {selected && <div className="mt-6 rounded-xl border border-amber-300 bg-amber-50 p-5">
      <h2 className="font-semibold">Registrar conclusão manual</h2>
      <label className="mt-3 block text-sm">Resultado<select value={decision} onChange={(event) => setDecision(event.target.value as typeof decision)} className="mt-1 block w-full rounded border p-2"><option value="observed_sent">Encontrei a mensagem no WA-AKG</option><option value="not_found">Não localizei — encerrar sem reenvio</option></select></label>
      <label className="mt-3 block text-sm">ID da mensagem no WA-AKG (se disponível)<input value={providerMessageId} onChange={(event) => setProviderMessageId(event.target.value)} className="mt-1 block w-full rounded border p-2" /></label>
      <label className="mt-3 block text-sm">Evidência / observações<textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={1000} className="mt-1 block min-h-24 w-full rounded border p-2" /></label>
      <div className="mt-4 flex gap-2"><button type="button" disabled={busy} onClick={() => void submit()} className="rounded-lg bg-amber-700 px-4 py-2 text-white disabled:opacity-50">Registrar revisão</button><button type="button" onClick={() => setSelected(null)} className="rounded-lg border px-4 py-2">Cancelar</button></div>
    </div>}
  </main>;
}
