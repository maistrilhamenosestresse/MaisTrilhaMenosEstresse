/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

"use client";

import { useState, useEffect, useMemo, Suspense } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { supabase } from "@/lib/supabase";
import { useRouter } from "next/navigation";
import { Mail, KeyRound, CheckCircle2, Loader2, ArrowRight, User as UserIcon, ArrowLeft, Save, QrCode, CreditCard } from "lucide-react";
import { useCartStore } from "@/store/cartStore";
import Image from "next/image";
import { CancellationAcceptance } from "@/components/legal/CancellationAcceptance";
import { parseSaleOptions, type SaleOptions } from "@/lib/infinitepay-sale-options";
import OrderSummary from "@/components/site/OrderSummary";
import Link from "next/link";
import { monthlyTrailQuote, monthlyTrailSchedule, monthlyMoney, monthlyDate, MONTHLY_TRAIL_TERMS, MONTHLY_TRAIL_NOTICE } from "@/lib/monthly-trail";

function CheckoutAuthContent() {
  const router = useRouter();
  const { items, coupon, clearCart } = useCartStore();

  const cartGrossTotal = items.reduce((acc, item) => acc + (item.price * item.quantity), 0);
  const couponBase = coupon ? items.filter((item) => item.agendaId === coupon.agendaId).reduce((sum, item) => sum + item.price * item.quantity, 0) : 0;
  const couponDiscount = Math.round(couponBase * (coupon?.discountPercent || 0)) / 100;
  const cartNetTotal = Math.max(0, cartGrossTotal - couponDiscount);
  const [acceptedCancellation, setAcceptedCancellation] = useState(false);
  
  const [step, setStep] = useState<'email' | 'otp' | 'cart' | 'edit' | 'success'>('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isInitializing, setIsInitializing] = useState(true);
  const [authError, setAuthError] = useState('');
  const [clientData, setClientData] = useState<any>(null);
  const [editForm, setEditForm] = useState<any>({});
  
  const [liveOptions, setLiveOptions] = useState<Record<string, SaleOptions | null>>({});
  const options = items.length ? liveOptions[items[0].agendaId] : null;
  const installments = options && !coupon && items.every(item => JSON.stringify(liveOptions[item.agendaId]) === JSON.stringify(options)) ? options.assured_installments : 0;
  const cardTotal = options ? Math.round(cartNetTotal * (100 - options.card_discount)) / 100 : cartNetTotal;
  const [livePaymentMethods, setLivePaymentMethods] = useState<Record<string, string[]>>({});
  const [monthlyAgendas, setMonthlyAgendas] = useState<Record<string,{date:string;price:number;enabled:boolean}>>({});
  const [paymentMode,setPaymentMode]=useState<"standard"|"monthly">("standard");
  const [monthlyCount,setMonthlyCount]=useState(2);
  const monthlyItem=items.length===1?items[0]:null;
  const monthlyAgenda=monthlyItem?monthlyAgendas[monthlyItem.agendaId]:undefined;
  const monthlyTotal=monthlyItem&&monthlyAgenda?Math.round(monthlyAgenda.price*100)*monthlyItem.quantity:0;
  const quote=monthlyAgenda?.enabled&&monthlyItem&&!coupon&&monthlyTotal===Math.round(cartGrossTotal*100)?monthlyTrailQuote(monthlyAgenda.date,monthlyTotal):null;
  const monthlyAvailable=Boolean(quote&&quote.max>=2);
  const countValid=Boolean(quote&&monthlyCount>=2&&monthlyCount<=quote.max);
  const schedule=quote&&countValid?monthlyTrailSchedule(quote.day,monthlyTotal,monthlyCount):[];
  
  // Calculate allowed payment methods (intersection of all items in cart)
  const acceptedLegacyMethods = useMemo(() => items.reduce<string[]>((acc, item) => {
    const methods = livePaymentMethods[item.agendaId] || item.acceptedPaymentMethods || ['PIX'];
    const normalized = methods.length > 0 ? methods : ['PIX'];
    return acc.filter((method) => normalized.includes(method));
  }, ['PIX', 'CREDIT_CARD']), [items, livePaymentMethods]);
  const infinitePayAccepted = acceptedLegacyMethods.some(
    (method) => method === 'PIX' || method === 'CREDIT_CARD',
  );

  useEffect(() => {
    const agendaIds = [...new Set(items.map((item) => item.agendaId))];
    if (!agendaIds.length) return;
    supabase
      .from('agendas')
      .select('id, accepted_payment_methods, monthly_pix_enabled, date, price, infinitepay_options')
      .in('id', agendaIds)
      .then(({ data }) => {
        const current = Object.fromEntries((data || []).map((agenda: any) => [
          agenda.id,
          Array.isArray(agenda.accepted_payment_methods) && agenda.accepted_payment_methods.length
            ? agenda.accepted_payment_methods
            : ['PIX'],
        ]));
        setLivePaymentMethods(current);
        const next: Record<string, SaleOptions | null> = {};
        for (const agenda of data || []) {
          try { next[agenda.id] = agenda.infinitepay_options == null ? null : parseSaleOptions(agenda.infinitepay_options); } catch { next[agenda.id] = null; }
        }
        setLiveOptions(next);
        setMonthlyAgendas(Object.fromEntries((data||[]).map((a:any)=>[a.id,{date:a.date,price:Number(a.price),enabled:a.monthly_pix_enabled===true}])));
      });
  }, [items]);

  const [paymentResult, setPaymentResult] = useState<any>(null);

  useEffect(() => {
    if (items.length === 0 && step !== 'success') {
      router.push('/');
      return;
    }
    const checkSession = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user?.email) {
        const response = await fetch('/api/clients/me', { cache: 'no-store' });
        if (response.ok) {
          const { client } = await response.json();
          setClientData(client);
          setStep((prev) => prev === 'email' ? 'cart' : prev);
        }
      }
      setIsInitializing(false);
    };
    checkSession();
  }, [items.length, router, step]);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setAuthError('');
    const normalizedEmail = email.trim().toLowerCase();
    try {
      const eligibilityResponse = await fetch('/api/auth/client-registration-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: normalizedEmail }),
      });
      const eligibility = await eligibilityResponse.json().catch(() => ({}));

      if (!eligibilityResponse.ok) {
        throw new Error(
          eligibility.error ||
          'Não foi possível consultar seu cadastro agora. Aguarde alguns instantes e tente novamente.',
        );
      }

      if (eligibility.registered !== true) {
        router.push(`/cadastro?email=${encodeURIComponent(normalizedEmail)}`);
        return;
      }

      const { error } = await supabase.auth.signInWithOtp({ email: normalizedEmail });
      if (error) throw new Error(`Erro ao enviar código: ${error.message}`);
      setStep('otp');
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Não foi possível continuar agora. Tente novamente.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    let { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: otp, type: 'email' });
    if (error) {
      const retry1 = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: otp, type: 'magiclink' });
      error = retry1.error;
    }
    setIsLoading(false);
    if (error) {
      alert("Código inválido ou expirado.");
    } else {
      const response = await fetch('/api/clients/me', { cache: 'no-store' });
      if (!response.ok) {
        alert("Não foi possível carregar seu cadastro.");
        return;
      }
      const { client } = await response.json();
      setClientData(client);
      setStep('cart');
    }
  };

  const openEdit = () => {
    setEditForm({ ...clientData });
    setStep('edit');
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      const response = await fetch('/api/clients/me', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editForm),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Falha ao atualizar cadastro');
      setClientData(result.client);
      setStep('cart');
    } catch {
      alert("Erro ao salvar os dados.");
    }
    setIsLoading(false);
  };

  const processPayment = async () => {
    if(paymentMode==="monthly"&&(!quote||!countValid||!acceptedCancellation))return;
    setIsLoading(true);
    try {
      const resReserva = await fetch('/api/create-reserva', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: items.map((item) => ({
            agendaId: item.agendaId,
            dependents: item.dependents || [],
          })),
        }),
      });
      const reservaJson = await resReserva.json();
      if (!resReserva.ok) throw new Error(reservaJson.error || "Erro ao criar reserva");
      const reservaIds = reservaJson.reservas.map((r: any) => r.id);

      const reqCheckout = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reserva_ids: reservaIds,
          payment_method: paymentMode==='monthly'?'PIX_PARCELADO':'INFINITEPAY',
          coupon_code: coupon?.code || undefined,
          ...(paymentMode==='monthly'&&quote?{monthly_count:monthlyCount,monthly_day:quote.day,monthly_deadline:quote.deadline,monthly_total_cents:monthlyTotal,monthly_terms:MONTHLY_TRAIL_TERMS}:{}),
        })
      });

      const resCheckout = await reqCheckout.json();
      
      if (resCheckout.success) {
        if(resCheckout.provider==="MONTHLY_PIX"){
          setPaymentResult({...resCheckout,invitations:reservaJson.invitations||[]});
          setStep("success");clearCart();
          if(resCheckout.redirectUrl){window.location.assign(resCheckout.redirectUrl);return;}
          return;
        }
        if (resCheckout.provider === "INFINITEPAY" && resCheckout.redirectUrl && resCheckout.orderNsu) {
          window.sessionStorage.setItem(
            `infinitepay:${resCheckout.orderNsu}:returnTo`,
            "/",
          );
          window.sessionStorage.setItem(
            `infinitepay:${resCheckout.orderNsu}:invitations`,
            JSON.stringify(reservaJson.invitations || []),
          );
          clearCart();
          window.location.assign(resCheckout.redirectUrl);
          return;
        }
        if (resCheckout.provider !== "INTERNAL" || !resCheckout.paymentId) {
          throw new Error("Resposta inválida do pagamento.");
        }
        setPaymentResult({
          ...resCheckout,
          invitations: reservaJson.invitations || [],
        });
        clearCart();
        setStep('success');
      } else {
        throw new Error(resCheckout.error || "Pagamento recusado.");
      }
    } catch (err: any) {
      console.error(err);
      alert("Ocorreu um erro no pagamento: " + err.message);
    }
    setIsLoading(false);
  };

  if (isInitializing) {
    return <div className="site-page min-h-screen bg-[#F4F1E9] flex items-center justify-center"><Loader2 className="animate-spin text-[#F17B37] w-8 h-8" /></div>;
  }

  return (
    <main className="site-page site-checkout">
      <div className="site-container site-section">
        <header className="site-checkout-header mb-10"><div><p className="site-eyebrow">Sua reserva</p><h1>Falta pouco para a sua aventura.</h1><p className="site-description">Preencha as informações para garantir sua experiência.</p></div><p className="site-checkout-note" aria-hidden="true">Mais um passo<br />e a trilha começa.<i /></p></header>
        <div className="site-checkout-grid">
        <div className="min-w-0">
        <ol className="site-steps" aria-label="Etapas da reserva">{['Identificação', 'Resumo e pagamento'].map((label, index) => {
          const current = step === 'email' || step === 'otp' ? 0 : 1;
          return <li key={label} aria-current={current === index ? 'step' : undefined}><span>{index + 1}</span>{label}</li>;
        })}</ol>
        <AnimatePresence mode="wait">
          
          {/* Email Step */}
          {step === 'email' && (
            <motion.form key="email" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -20 }} onSubmit={handleSendOtp} className="bg-white border border-[#DEDCD4] p-8 rounded-3xl  shadow-sm relative">
              <button type="button" onClick={() => router.push('/carrinho')} className="absolute top-6 left-6 text-[#53615D] hover:text-[#132431] transition">
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div className="text-center mb-8 mt-4">
                <div className="w-16 h-16 bg-[#F17B37]/10 text-[#F17B37] rounded-full flex items-center justify-center mx-auto mb-4 border border-[#F17B37]/20"><UserIcon className="h-7 w-7" /></div>
                <h2 className="text-2xl font-bold mb-2">Vamos começar pelo seu e-mail.</h2>
                <p className="text-[#53615D] text-sm">Insira seu e-mail para continuar com a sua reserva.</p>
              </div>
              <div className="mb-6">
                <label htmlFor="checkout-email" className="mb-2 block text-sm font-semibold">Seu e-mail</label>
                <div className="relative">
                  <Mail className="absolute left-4 top-4 h-5 w-5 text-[#53615D]" />
                  <input id="checkout-email" autoComplete="email" type="email" required value={email} onChange={e => { setEmail(e.target.value); setAuthError(''); }} className="w-full pl-12 p-4 bg-[#F4F1E9]/50 border border-[#DEDCD4] rounded-2xl focus:ring-1 focus:ring-[#F17B37] outline-none transition-all placeholder-gray-600" placeholder="voce@exemplo.com" />
                </div>
              </div>
              {authError && (
                <div role="alert" aria-live="polite" className="mb-5 rounded-2xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm text-red-800">
                  {authError}
                </div>
              )}
              <button type="submit" disabled={isLoading || !email} className="w-full bg-[#F17B37] text-[#132431] p-4 rounded-2xl font-bold flex items-center justify-center gap-2 hover:bg-[#d9682b] transition disabled:opacity-50">
                {isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : <>Continuar <ArrowRight className="h-5 w-5" /></>}
              </button>
              <Link href="/termos-de-uso" className="mt-5 block text-center text-sm underline">Privacidade e condições</Link>
            </motion.form>
          )}

          {/* OTP Step */}
          {step === 'otp' && (
            <motion.form key="otp" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} onSubmit={handleVerifyOtp} className="bg-white border border-[#DEDCD4] p-8 rounded-3xl  shadow-sm relative">
              <button type="button" onClick={() => setStep('email')} className="absolute top-6 left-6 text-[#53615D] hover:text-[#132431] transition">
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div className="text-center mb-8 mt-4">
                <div className="w-16 h-16 bg-[#25D366]/10 text-[#132431] rounded-full flex items-center justify-center mx-auto mb-4 border border-[#25D366]/20"><KeyRound className="h-7 w-7" /></div>
                <h1 className="text-2xl font-bold mb-2">Código Enviado!</h1>
                <p className="text-[#53615D] text-sm">Enviamos um código para o e-mail <strong>{email}</strong>.</p>
              </div>
              <div className="mb-6">
                <input type="text" required maxLength={8} value={otp} onChange={e => setOtp(e.target.value)} className="w-full p-4 bg-[#F4F1E9]/50 border border-[#DEDCD4] rounded-2xl focus:ring-1 focus:ring-[#F17B37] outline-none transition-all text-center tracking-[1em] text-xl font-bold" placeholder="00000000" />
              </div>
              <button type="submit" disabled={isLoading || otp.length < 8} className="w-full bg-[#F17B37] text-[#132431] p-4 rounded-2xl font-bold flex items-center justify-center gap-2 hover:bg-[#d9682b] transition disabled:opacity-50">
                {isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : <>Verificar Código</>}
              </button>
            </motion.form>
          )}

          {/* Cart Confirmation Step */}
          {step === 'cart' && clientData && (
            <motion.div key="cart" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white border border-[#DEDCD4] p-6 md:p-8 rounded-3xl  shadow-sm relative w-full">
              <button type="button" onClick={() => router.push('/carrinho')} className="absolute top-6 left-6 text-[#53615D] hover:text-[#132431] transition">
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div className="text-center mb-6 mt-4">
                <h1 className="text-2xl font-bold mb-1">Sua reserva</h1>
                <p className="text-[#53615D] text-sm">Tudo pronto para reservar, {clientData?.full_name?.split(' ')[0] || 'Aventureiro'}!</p>
              </div>

              <div className="bg-[#F4F1E9]/50 border border-[#DEDCD4] p-4 rounded-2xl mb-6 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  {clientData?.photo_url ? (
                    <Image
                      src={clientData.photo_url}
                      alt="Cliente"
                      width={48}
                      height={48}
                      unoptimized
                      className="h-12 w-12 rounded-full border border-white/20 object-cover"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-[#F17B37]/20 flex items-center justify-center text-[#F17B37]"><UserIcon /></div>
                  )}
                  <div>
                    <p className="font-bold text-sm leading-tight text-[#132431]">{clientData?.full_name || 'Sem nome'}</p>
                    <p className="text-xs text-[#53615D] mt-1">{clientData?.cpf || 'CPF não cadastrado'}</p>
                  </div>
                </div>
                <button onClick={openEdit} className="text-xs text-[#F17B37] hover:underline font-bold bg-white px-3 py-2 rounded-xl border border-[#DEDCD4]">Editar</button>
              </div>

              <div className="flex justify-between items-center mb-6">
                <span className="font-bold text-[#53615D]">
                  Total da reserva
                </span>
                <span className="text-2xl font-black text-[#132431]">
                  R$ {cartNetTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>

              <div className="site-fast-payment">
                <div className="site-fast-methods"><QrCode size={21}/><CreditCard size={21}/><strong>{acceptedLegacyMethods.includes('PIX') ? 'Pix' : ''}{acceptedLegacyMethods.length > 1 ? ' ou ' : ''}{acceptedLegacyMethods.includes('CREDIT_CARD') ? 'Cartão' : ''}</strong></div>
                <p className="text-sm text-[#53615D]">Escolha como deseja pagar a sua reserva.</p>
                <fieldset className="mt-4 space-y-3"><legend className="text-sm font-bold mb-2">Forma de pagamento</legend>
                  {infinitePayAccepted&&<label className="flex items-center gap-3 rounded-xl border border-[#DEDCD4] p-3 cursor-pointer"><input type="radio" name="payment-mode" checked={paymentMode==="standard"} onChange={()=>{setPaymentMode("standard");setAcceptedCancellation(false);}}/><span><strong>{acceptedLegacyMethods.includes("PIX") ? "Pix" : ""}{acceptedLegacyMethods.length > 1 ? " ou " : ""}{acceptedLegacyMethods.includes("CREDIT_CARD") ? "cartão" : ""}</strong><span className="block text-xs text-[#53615D]">{installments > 1 ? `Até ${installments}x de ${(cardTotal/installments).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})} sem juros no cartão.` : "Condições disponíveis no checkout InfinitePay."}</span></span></label>}
                  {monthlyAvailable&&<label className="flex items-center gap-3 rounded-xl border border-[#DEDCD4] p-3 cursor-pointer"><input type="radio" name="payment-mode" checked={paymentMode==="monthly"} onChange={()=>{setPaymentMode("monthly");setMonthlyCount(2);setAcceptedCancellation(false);}}/><span><strong>Pix parcelado mensal</strong><span className="block text-xs text-[#53615D]">Primeira parcela hoje e demais até um mês antes da viagem.</span></span></label>}
                  {paymentMode==="monthly"&&quote&&monthlyAvailable&&<section className="rounded-2xl bg-[#F4F1E9] p-4 space-y-3">
                    <label className="block text-sm font-bold" htmlFor="monthly-count">Quantidade de parcelas</label>
                    <select id="monthly-count" className="w-full rounded-xl border border-[#DEDCD4] bg-white p-3" value={monthlyCount} onChange={e=>{setMonthlyCount(Number(e.target.value));setAcceptedCancellation(false);}}>{Array.from({length:quote.max-1},(_,i)=>i+2).map(n=><option key={n} value={n}>{n} parcelas</option>)}</select>
                    <div className="flex justify-between font-bold"><span>Total da reserva</span><span>{monthlyMoney(monthlyTotal)}</span></div>
                    <div className="max-h-56 overflow-y-auto divide-y divide-[#DEDCD4]">{schedule.map(p=><div key={p.number} className="flex justify-between gap-2 py-2 text-sm"><span>{p.number}ª parcela · {monthlyDate(p.due)}{p.number===1?" (hoje)":""}</span><strong>{monthlyMoney(p.amount)}</strong></div>)}</div>
                    <p className="text-sm font-bold">Quitação até {monthlyDate(quote.deadline)}</p><p className="text-xs text-[#53615D]">{MONTHLY_TRAIL_NOTICE}</p>
                    <p className="text-xs text-[#53615D]">A cobrança é mensal, não um parcelamento único no cartão. O link da InfinitePay também pode exibir cartão, com suas taxas. As demais parcelas ficam no perfil, em Meus boletos.</p>
                  </section>}
                </fieldset>
                {!infinitePayAccepted&&!monthlyAvailable && <p role="alert">Revise as formas de pagamento no carrinho.</p>}
                <Link href="/carrinho" className="site-fast-edit">Editar reserva ou aplicar cupom</Link>
                <div className="site-fast-action">{paymentMode==="monthly"?<div className="site-compact-acceptance"><label><input type="checkbox" checked={acceptedCancellation} onChange={e=>setAcceptedCancellation(e.target.checked)}/><span>Li e aceito os vencimentos, os valores, a política de cancelamento do Pix parcelado acima e os <Link href="/termos-de-uso" target="_blank" rel="noopener noreferrer">termos de uso</Link>.</span></label></div>:<CancellationAcceptance checked={acceptedCancellation} onChange={setAcceptedCancellation} compact />}<button onClick={() => {
                  if (!clientData?.cpf || clientData.cpf.replace(/\D/g, '').length < 11) { openEdit(); return; }
                  if (items.some(item => item.dependents.length !== item.quantity - 1 || item.dependents.some(dep => !dep.name || !dep.cpf || dep.cpf.length < 14 || !dep.phone || dep.phone.length < 14))) { router.push('/carrinho'); return; }
                  void processPayment();
                }} disabled={isLoading || !acceptedCancellation || (paymentMode==="monthly"?!monthlyAvailable||!countValid:!infinitePayAccepted)} className="w-full bg-[#F17B37] text-[#132431] p-4 rounded-2xl font-bold flex items-center justify-center gap-2 disabled:opacity-50">{isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : <>{paymentMode==="monthly"?"Gerar primeira parcela":"Continuar para pagamento"} <ArrowRight className="h-5 w-5" /></>}</button><p className="text-center text-xs text-[#53615D] mt-2">Pagamento seguro via InfinitePay</p></div>
              </div>
            </motion.div>
          )}
          {/* Pagamento integral feito com benefícios internos. */}
          {step === 'success' && paymentResult && (
            <motion.div key="success" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white border border-[#DEDCD4] p-6 md:p-8 rounded-3xl  shadow-sm relative w-full text-center">
              
              <CheckCircle2 className="mx-auto h-16 w-16 text-emerald-400" />
              <h1 className="mt-4 text-2xl font-black">{paymentResult.provider==="MONTHLY_PIX"?"Parcelamento registrado":"Reserva confirmada"}</h1>
              <p className="mt-2 text-sm text-[#53615D]">{paymentResult.provider==="MONTHLY_PIX"?(paymentResult.notice||"A reserva aguarda a quitação. Acompanhe as parcelas em Meus boletos."):"O pagamento foi concluído com seus benefícios."}</p>
              {paymentResult.provider==="MONTHLY_PIX"&&<Link className="block mt-4 mb-4 font-bold underline" href="/perfil">Acessar Meus boletos</Link>}

              {paymentResult.invitations?.length > 0 && (
                <div className="bg-orange-500/10 border border-orange-500/20 rounded-2xl p-4 mb-6 text-left">
                  <h2 className="font-bold text-[#B94912] mb-2">Cadastro dos acompanhantes</h2>
                  <p className="text-xs text-[#53615D] mb-3">Envie cada link à pessoa correspondente. O convite expira em 14 dias.</p>
                  <div className="space-y-2">
                    {paymentResult.invitations.map((invite: any) => (
                      <button
                        key={invite.token}
                        onClick={() => {
                          const link = `${window.location.origin}/cadastro?invite=${encodeURIComponent(invite.token)}`;
                          navigator.clipboard.writeText(link);
                          alert(`Link de ${invite.name} copiado!`);
                        }}
                        className="w-full bg-[#EBE8E0] hover:bg-white/15 rounded-xl p-3 text-sm font-bold text-left"
                      >
                        Copiar link de {invite.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button onClick={() => router.push('/')} className="w-full bg-[#EBE8E0] text-[#132431] p-4 rounded-2xl font-bold hover:bg-white/20 transition">
                Voltar para o Início
              </button>
            </motion.div>
          )}

          {/* Edit Step */}
          {step === 'edit' && (
            <motion.form key="edit" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} onSubmit={saveEdit} className="bg-white border border-[#DEDCD4] p-6 md:p-8 rounded-3xl shadow-sm relative w-full">
              <button type="button" onClick={() => setStep('cart')} className="absolute top-6 left-6 text-[#53615D] hover:text-[#132431] transition z-20">
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div className="text-center mb-6 mt-4">
                <h1 className="text-2xl font-bold mb-1">Atualizar Dados</h1>
              </div>
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-[#53615D] mb-1">Nome Completo</label>
                  <input type="text" required value={editForm.full_name || ''} onChange={e => setEditForm({...editForm, full_name: e.target.value})} className="w-full p-3 bg-white border border-[#DEDCD4] rounded-xl outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#53615D] mb-1">E-mail</label>
                  <input type="email" readOnly value={editForm.email || ''} className="w-full p-3 bg-white border border-[#DEDCD4] rounded-xl outline-none opacity-50 cursor-not-allowed" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#53615D] mb-1">CPF (Obrigatório para Pagamento)</label>
                  <input type="text" required maxLength={14} value={editForm.cpf || ''} onChange={e => setEditForm({...editForm, cpf: e.target.value.replace(/\D/g, '').replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')})} placeholder="000.000.000-00" className="w-full p-3 bg-white border border-[#DEDCD4] rounded-xl outline-none focus:border-[#F17B37]" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#53615D] mb-1">Telefone / WhatsApp</label>
                  <input type="tel" required value={editForm.phone || ''} onChange={e => setEditForm({...editForm, phone: e.target.value})} className="w-full p-3 bg-white border border-[#DEDCD4] rounded-xl outline-none" />
                </div>
              </div>
              <button type="submit" disabled={isLoading} className="w-full mt-6 bg-[#F17B37] text-[#132431] p-4 rounded-2xl font-bold flex items-center justify-center gap-2">
                {isLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : <><Save className="h-5 w-5" /> Salvar Alterações</>}
              </button>
            </motion.form>
          )}

        </AnimatePresence>
        </div>
        {step !== 'success' && <OrderSummary installments={installments} cardTotal={cardTotal} />}
        </div>
      </div>
    </main>
  );
}

export default function CheckoutAuthPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F4F1E9] flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-[#F17B37]" /></div>}>
      <CheckoutAuthContent />
    </Suspense>
  );
}
