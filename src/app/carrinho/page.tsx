/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { supabase } from "@/lib/supabase";
import { parseSaleOptions, type SaleOptions } from "@/lib/infinitepay-sale-options";
import { useCartStore } from "@/store/cartStore";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { whatsappUrl } from "@/components/site/site-data";
import { ShoppingCart, Trash2, ChevronLeft, ShieldCheck, MapPin, Users, ChevronDown, ChevronUp, Backpack, TicketPercent, Loader2, X } from "lucide-react";

export default function CarrinhoPage() {
  const router = useRouter();
  const { items, coupon, setCoupon, updateQuantity, removeItem, updateDependent, getTotalPrice, getTotalQuantity } = useCartStore();
  const [liveOptions, setLiveOptions] = useState<Record<string, SaleOptions | null>>({});
  const agendaKey = [...new Set(items.map(item => item.agendaId))].sort().join(",");
  useEffect(() => {
    let active = true;
    setLiveOptions({});
    if (agendaKey) void supabase.from("agendas").select("id, infinitepay_options").in("id", agendaKey.split(",")).then(({data,error}) => {
      if (!active || error) return;
      const next: Record<string, SaleOptions | null> = {};
      for (const agenda of data || []) {
        try { next[agenda.id] = agenda.infinitepay_options == null ? null : parseSaleOptions(agenda.infinitepay_options); } catch { next[agenda.id] = null; }
      }
      setLiveOptions(next);
    });
    return () => { active = false; };
  }, [agendaKey]);
  const [mounted, setMounted] = useState(false);
  const [expandedDeps, setExpandedDeps] = useState<Record<string, boolean>>({});
  const [couponInput, setCouponInput] = useState("");
  const [couponMessage, setCouponMessage] = useState("");
  const [couponLoading, setCouponLoading] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const toggleDeps = (agendaId: string) => {
    setExpandedDeps(prev => ({ ...prev, [agendaId]: !prev[agendaId] }));
  };

  const handleCpfChange = (agendaId: string, idx: number, val: string) => {
    const formatted = formatCPF(val);
    updateDependent(agendaId, idx, 'cpf', formatted);
  };

  const formatCPF = (v: string) => {
    v = v.replace(/\D/g, "");
    if (v.length <= 11) {
      v = v.replace(/(\d{3})(\d)/, "$1.$2");
      v = v.replace(/(\d{3})(\d)/, "$1.$2");
      v = v.replace(/(\d{3})(\d{1,2})$/, "$1-$2");
    }
    return v;
  };

  const formatPhone = (v: string) => {
    v = v.replace(/\D/g, "");
    if (v.length <= 11) {
      v = v.replace(/^(\d{2})(\d)/g, "($1) $2");
      v = v.replace(/(\d)(\d{4})$/, "$1-$2");
    }
    return v;
  };

  const handlePhoneChange = (agendaId: string, idx: number, val: string) => {
    const formatted = formatPhone(val);
    updateDependent(agendaId, idx, 'phone', formatted);
  };

  if (!mounted) return null;

  const hasMissingDependents = items.some(item => 
    item.quantity > 1 && item.dependents?.some(dep => !dep.name || !dep.cpf || dep.cpf.length < 14 || !dep.phone || dep.phone.length < 14)
  );

  const cartNetTotal = getTotalPrice();
  const couponBase = coupon ? items.filter((item) => item.agendaId === coupon.agendaId).reduce((sum, item) => sum + item.price * item.quantity, 0) : 0;
  const couponDiscount = Math.round(couponBase * (coupon?.discountPercent || 0)) / 100;
  const cartTotalGross = Math.max(0, cartNetTotal - couponDiscount);

  const options = items.length ? liveOptions[items[0].agendaId] : null;
  const sameOptions = !!options && items.every(item => JSON.stringify(liveOptions[item.agendaId]) === JSON.stringify(options));
  const installments = sameOptions && options && !coupon ? options.assured_installments : 0;
  const cardTotal = options ? Math.round(cartTotalGross * (100 - options.card_discount)) / 100 : cartTotalGross;
  const money = (value: number) => value.toLocaleString("pt-BR", {style:"currency",currency:"BRL"});
  const applyCoupon = async () => {
    setCouponLoading(true); setCouponMessage("");
    try {
      const response = await fetch("/api/hidden-trail/coupon", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: couponInput, agendaIds: items.map((item) => item.agendaId) }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Não foi possível aplicar o cupom.");
      setCoupon({ code: data.code, agendaId: data.agendaId, trailTitle: data.trailTitle, discountPercent: data.discountPercent });
      setCouponInput(""); setCouponMessage("Cupom aplicado com sucesso.");
    } catch (error) { setCoupon(null); setCouponMessage(error instanceof Error ? error.message : "Cupom inválido."); }
    finally { setCouponLoading(false); }
  };

  return (
    <div className="site-page site-cart min-h-screen bg-[#F4F1E9] text-[#132431] font-sans pb-20">
      
      <header className="site-cart-header px-6 pt-12 pb-6 relative">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-8">
          <div className="flex items-center gap-4">
            <button onClick={() => router.push('/agenda')} className="bg-white p-3 rounded-xl border border-[#DEDCD4] hover:bg-[#EBE8E0] transition group">
              <ChevronLeft className="h-5 w-5 text-[#53615D] group-hover:text-[#132431] transition" />
            </button>
            <div>
              <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight flex items-center gap-3">
                Sua próxima aventura está aqui.
              </h1>
              <p className="text-[#53615D] text-sm mt-4">{items.length} {items.length === 1 ? 'aventura' : 'aventuras'} · {getTotalQuantity()} {getTotalQuantity() === 1 ? 'vaga selecionada' : 'vagas selecionadas'}</p>
            </div>
          </div>
          <ol className="site-commerce-steps" aria-label="Etapas da reserva">
            <li aria-current="step"><span>1</span><small>Carrinho</small></li>
            <li><span>2</span><small>Identificação</small></li>
            <li><span>3</span><small>Pagamento</small></li>
          </ol>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-6 mt-8 relative z-10">
        {items.length === 0 ? (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="bg-white border border-[#DEDCD4] rounded-3xl p-12 text-center shadow-sm  max-w-2xl mx-auto">
            <ShoppingCart className="h-16 w-16 text-gray-500 mx-auto mb-6 opacity-50" />
            <h2 className="text-2xl font-bold mb-3 text-[#132431]">Sua mochila está vazia</h2>
            <p className="text-[#53615D] mb-8 max-w-sm mx-auto">Adicione algumas trilhas ao carrinho para começar sua próxima grande aventura.</p>
            <button 
              onClick={() => router.push('/agenda')}
              className="bg-[#F17B37] text-[#132431] px-8 py-4 rounded-xl font-bold hover:bg-[#d9682b] transition shadow-[0_0_20px_rgba(241,123,55,0.3)] hover:shadow-[0_0_30px_rgba(241,123,55,0.5)] active:scale-95"
            >
              Explorar Trilhas
            </button>
          </motion.div>
        ) : (
          <div className="site-cart-grid grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
            
            {/* Coluna da Esquerda (Itens) */}
            <div className="lg:col-span-2 space-y-6">
              {items.map((item) => (
                <motion.div 
                  key={item.agendaId}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="site-cart-item bg-white border border-[#DEDCD4] rounded-3xl p-5 md:p-8 shadow-sm flex flex-col gap-6 relative overflow-hidden"
                >
                  {item.imageUrl && <Image src={item.imageUrl} alt={item.title} width={640} height={260} className="h-40 w-full rounded-xl object-cover" />}
                  
                  <div className="flex flex-col md:flex-row gap-6 items-start md:items-center justify-between">
                    <div className="flex-1">
                      <span className="bg-[#EBE8E0] text-[#53615D] text-[10px] font-bold px-3 py-1 rounded-full uppercase tracking-widest mb-3 inline-block">Trilha</span>
                      <h3 className="font-extrabold text-xl md:text-2xl text-[#132431] mb-2 leading-tight">{item.title}</h3>
                      <p className="text-sm text-[#53615D] flex items-center gap-2">
                        <MapPin className="h-4 w-4 text-[#F17B37]" /> {item.date}
                      </p>
                    </div>
                    
                    <div className="flex items-center gap-6 w-full md:w-auto justify-between md:justify-end">
                      <div className="flex items-center gap-1 bg-[#F4F1E9] p-1.5 rounded-2xl border border-[#DEDCD4] shadow-inner">
                        <button 
                          onClick={() => updateQuantity(item.agendaId, Math.max(1, item.quantity - 1))}
                          aria-label={`Diminuir participantes de ${item.title}`}
                          disabled={item.quantity <= 1}
                          className="p-3 text-[#53615D] hover:text-[#132431] hover:bg-white rounded-xl transition"
                        >
                          -
                        </button>
                        <span className="font-black w-8 text-center text-lg">{item.quantity}</span>
                        <button 
                          onClick={() => updateQuantity(item.agendaId, item.quantity + 1)}
                          aria-label={`Aumentar participantes de ${item.title}`}
                          disabled={item.quantity >= item.availableSpots}
                          className="p-3 text-[#53615D] hover:text-[#132431] hover:bg-white rounded-xl transition disabled:opacity-30 disabled:cursor-not-allowed"
                        >
                          +
                        </button>
                      </div>
                      
                      <div className="text-right min-w-[100px]">
                        <p className="text-[10px] text-gray-500 uppercase tracking-widest font-bold mb-1">Valor da trilha</p>
                        <p className="font-black text-[#132431] text-xl">R$ {(item.price * item.quantity).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                      </div>
                      
                      <button 
                        onClick={() => removeItem(item.agendaId)}
                        className="p-3 text-gray-500 hover:text-red-400 hover:bg-red-500/10 rounded-xl transition"
                        title="Remover Item"
                        aria-label={`Remover ${item.title} do carrinho`}
                      >
                        <Trash2 className="h-5 w-5" />
                      </button>
                    </div>
                  </div>

                  {item.quantity > 1 && (
                    <div className="bg-[#F4F1E9]/50 border border-[#DEDCD4] rounded-2xl overflow-hidden transition-all mt-2">
                      <button 
                        onClick={() => toggleDeps(item.agendaId)}
                        className="w-full flex items-center justify-between p-4 hover:bg-white transition"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-[#F17B37]/10 flex items-center justify-center">
                            <Users className="text-[#F17B37] h-5 w-5" />
                          </div>
                          <div className="text-left">
                            <h4 className="font-bold text-sm text-[#132431]">Acompanhantes ({item.quantity - 1})</h4>
                            <p className="text-xs text-red-400 font-medium">
                              {item.dependents?.some(dep => !dep.name || !dep.cpf || dep.cpf.length < 14) ? '⚠ Preenchimento pendente' : '✅ Todos preenchidos'}
                            </p>
                          </div>
                        </div>
                        {expandedDeps[item.agendaId] ? <ChevronUp className="text-[#53615D]" /> : <ChevronDown className="text-[#53615D]" />}
                      </button>

                      <AnimatePresence>
                        {expandedDeps[item.agendaId] && (
                          <motion.div 
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            className="px-4 pb-4 space-y-4 border-t border-[#DEDCD4] pt-4"
                          >
                            <p className="text-xs text-[#53615D] mb-2">1 vaga é sua (Titular). Preencha os dados abaixo para gerar os tickets dos amigos.</p>
                            {item.dependents?.map((dep, idx) => (
                              <div key={idx} className="flex flex-col md:flex-row gap-3 bg-white p-4 rounded-xl border border-[#DEDCD4]">
                                <div className="flex-1 relative">
                                  <label className="block text-[10px] font-bold text-[#53615D] mb-1.5 uppercase tracking-wider">CPF</label>
                                  <input 
                                    type="text" 
                                    value={dep.cpf || ''}
                                    maxLength={14}
                                    onChange={(e) => handleCpfChange(item.agendaId, idx, e.target.value)}
                                    placeholder="000.000.000-00"
                                    className="w-full p-3 bg-[#F4F1E9] border border-[#DEDCD4] rounded-lg focus:ring-1 focus:ring-[#F17B37] outline-none text-sm transition"
                                  />
                                </div>
                                <div className="flex-[1.5]">
                                  <label className="block text-[10px] font-bold text-[#53615D] mb-1.5 uppercase tracking-wider">Nome Completo</label>
                                  <input 
                                    type="text" 
                                    value={dep.name || ''}
                                    onChange={(e) => updateDependent(item.agendaId, idx, 'name', e.target.value)}
                                    placeholder="Nome do acompanhante"
                                    className="w-full p-3 bg-[#F4F1E9] border border-[#DEDCD4] rounded-lg focus:ring-1 focus:ring-[#F17B37] outline-none text-sm transition"
                                  />
                                </div>
                                <div className="flex-1">
                                  <label className="block text-[10px] font-bold text-[#53615D] mb-1.5 uppercase tracking-wider">WhatsApp</label>
                                  <input 
                                    type="text" 
                                    value={dep.phone || ''}
                                    maxLength={15}
                                    onChange={(e) => handlePhoneChange(item.agendaId, idx, e.target.value)}
                                    placeholder="(00) 00000-0000"
                                    className="w-full p-3 bg-[#F4F1E9] border border-[#DEDCD4] rounded-lg focus:ring-1 focus:ring-[#F17B37] outline-none text-sm transition"
                                  />
                                </div>
                              </div>
                            ))}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  )}
                </motion.div>
              ))}
              
              <div>
                 <button 
                    onClick={() => router.push('/agenda')}
                    className="mt-4 px-6 py-4 bg-white text-[#132431] rounded-2xl font-bold hover:bg-[#EBE8E0] transition border border-[#DEDCD4] inline-block"
                  >
                    + Adicionar mais trilhas
                  </button>
              </div>
            </div>

            {/* Coluna da Direita (Sidebar Desktop / Rodapé Mobile) */}
            <div className="lg:col-span-1">
              <div className="site-order-summary">
                <h3 className="text-xl font-bold mb-6">Resumo da reserva</h3>
                <div className="mb-5 rounded-2xl border border-dashed border-orange-300 bg-orange-50/60 p-4">
                  <label className="mb-2 flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#132431]"><TicketPercent className="h-4 w-4 text-[#F47C2C]" /> Cupom de desconto</label>
                  {coupon ? <div className="flex items-center justify-between gap-3 rounded-xl bg-white p-3"><div><strong className="block text-sm">{coupon.code} · {coupon.discountPercent}% OFF</strong><small className="text-[#53615D]">Válido para {coupon.trailTitle}</small></div><button type="button" onClick={() => setCoupon(null)} aria-label="Remover cupom" className="p-2 text-slate-500"><X className="h-4 w-4" /></button></div> : <div className="flex gap-2"><input value={couponInput} onChange={(e) => setCouponInput(e.target.value.toUpperCase())} placeholder="MT-XXXXXXXX" className="min-w-0 flex-1 rounded-xl border border-[#DEDCD4] bg-white px-3 py-3 text-sm font-bold uppercase outline-none focus:border-[#F47C2C]" /><button type="button" onClick={() => void applyCoupon()} disabled={couponLoading || !couponInput.trim()} className="rounded-xl bg-[#132431] px-4 text-sm font-bold text-white disabled:opacity-50">{couponLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Aplicar"}</button></div>}
                  {couponMessage && <p className="mt-2 text-xs font-bold text-[#D96224]">{couponMessage}</p>}
                </div>
                
                <div className="hidden lg:flex justify-between items-center mb-4 text-[#53615D] text-sm">
                  <span>Valor das trilhas ({getTotalQuantity()} itens)</span>
                  <span>R$ {cartNetTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                </div>
                
                <div className="hidden lg:block border-t border-[#DEDCD4] my-4"></div>
                {couponDiscount > 0 && <div className="mb-4 flex justify-between text-sm font-bold text-emerald-700"><span>Desconto ({coupon?.discountPercent}%)</span><span>− R$ {couponDiscount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span></div>}

                <div className="flex items-center justify-between gap-8 mb-6">
                  <div>
                    <span className="text-xs text-[#53615D] uppercase tracking-widest font-bold block mb-1">Total da reserva</span>
                    <p className="text-2xl md:text-4xl font-black text-[#132431] leading-none">R$ {cartTotalGross.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                  </div>
                  <div className="lg:hidden">
                    {hasMissingDependents && (
                      <div className="text-xs text-red-400 font-bold leading-tight text-right">
                        Preencha os acompanhantes.
                      </div>
                    )}
                  </div>
                </div>

                {installments > 1 && <p className="mb-5 text-sm font-semibold text-[#F4F1E9]">ou até {installments}x de {money(cardTotal / installments)} sem juros no cartão{options && options.card_discount > 0 ? " (com desconto no cartão)" : ""}</p>}
                {hasMissingDependents && (
                  <div className="hidden lg:flex items-center gap-2 text-xs text-red-400 bg-red-500/10 border border-red-500/20 p-3 rounded-xl font-bold mb-6">
                    ⚠ É necessário preencher os dados de todos os acompanhantes antes de seguir.
                  </div>
                )}
                
                <div className="flex lg:flex-col gap-3">
                  <button 
                    onClick={() => router.push('/agenda')}
                    className="flex-1 lg:hidden px-4 py-4 bg-white text-[#132431] rounded-2xl font-bold hover:bg-[#EBE8E0] transition border border-[#DEDCD4] text-sm"
                  >
                    Voltar
                  </button>
                  <button 
                    onClick={() => router.push('/checkout')}
                    disabled={hasMissingDependents}
                    className="flex-[2] lg:w-full bg-[#F47C2C] text-[#132431] p-4 rounded-2xl font-bold flex items-center justify-center gap-2 hover:scale-[1.02] shadow-[0_0_20px_rgba(37,211,102,0.2)] hover:shadow-[0_0_30px_rgba(37,211,102,0.4)] transition disabled:opacity-50 disabled:grayscale disabled:cursor-not-allowed text-lg"
                  >
                    <ShieldCheck className="h-6 w-6" />
                    Continuar reserva
                  </button>
                </div>
                <a href={whatsappUrl} target="_blank" rel="noreferrer" className="site-button site-button-secondary mt-4 w-full">Dúvidas? Fale com a equipe</a>
              </div>
            </div>
            
            {/* O painel fixo no rodapé do mobile agora está integrado na estrutura acima via classes LG */}
            {/* Num celular (onde LG não aplica), essa sidebar vira o bloco inferior, mas sem position fixed pra não bugar teclados */}
            
          </div>
        )}
      </div>
      
      <div className="site-cart-backpack" aria-hidden="true"><Backpack /><p>Pronto para<br />a próxima história.<i /></p></div>
      
    </div>
  );
}
