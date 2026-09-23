/* Mais Trilha Menos Estresse — Wellington Ferreira de Oliveira. */
"use client";
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Camera, Loader2, LockKeyhole, Mail } from 'lucide-react';
import { createClient } from '@/utils/supabase/client';
import { AdventureInvitation, PhotoStack } from '@/components/site/Editorial';
import { whatsappUrl } from '@/components/site/site-data';

export default function AlbumLoginPage() {
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [step, setStep] = useState<1|2>(1);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{type:'success'|'error';text:string}|null>(null);
  const router = useRouter();
  async function submit(event: React.FormEvent) {
    event.preventDefault(); if (loading) return;
    setLoading(true); setMessage(null);
    const normalizedEmail = email.trim().toLowerCase();
    try {
      const supabase = createClient();
      if (step === 1) {
        const { error } = await supabase.auth.signInWithOtp({ email: normalizedEmail });
        if (error) throw error;
        setEmail(normalizedEmail); setToken(''); setStep(2);
        setMessage({type:'success',text:'Código enviado. Use o código mais recente recebido no seu e-mail.'});
      } else {
        const normalizedToken = token.replace(/\D/g,'');
        if (normalizedToken.length !== 8) { setMessage({type:'error',text:'Digite os 8 dígitos do código recebido por e-mail.'}); return; }
        const { data, error } = await supabase.auth.verifyOtp({ email: normalizedEmail, token: normalizedToken, type:'email' });
        if (error || !data.user) { setMessage({type:'error',text:'Código inválido, expirado ou já utilizado. Solicite um novo código.'}); return; }
        router.push('/album/dashboard');
      }
    } catch { setMessage({type:'error',text:'Não foi possível concluir o acesso. Confira sua conexão e tente novamente.'}); }
    finally { setLoading(false); }
  }
  return <main className="site-page">
    <section className="site-section site-topo"><div className="site-container site-album-layout">
      <div className="site-album-art"><p className="site-eyebrow">Mais aventuras para lembrar sempre</p><p className="site-album-note" aria-hidden="true">Mais aventuras<br />para lembrar<br />sempre.<i /></p><PhotoStack landscapeOnly /></div>
      <div className="site-album-access site-card">
        <Camera size={32} className="text-[#B94912] mb-5" />
        <h1>{step === 1 ? 'Encontre suas fotos' : 'Confirme seu e-mail'}</h1>
        <p className="site-description">{step === 1 ? 'Acesse os álbuns das suas aventuras.' : 'Um passo para proteger suas memórias.'}</p>
        <form onSubmit={submit} className="mt-7">
          {step === 1 ? <label className="site-field">E-mail usado na reserva<input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="voce@exemplo.com" /></label> : <><label className="site-field">Código recebido por e-mail<input type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{8}" maxLength={8} required value={token} onChange={(event) => setToken(event.target.value.replace(/\D/g,'').slice(0,8))} placeholder="00000000" /></label><p className="mt-3 text-sm break-all">Enviado para {email}</p><button type="button" onClick={() => {setStep(1);setMessage(null);}} className="my-3 text-sm underline">Trocar e-mail ou solicitar outro código</button></>}
          <button type="submit" className="site-button w-full mt-5" disabled={loading || (step === 2 && token.length !== 8)}>{loading ? <Loader2 className="animate-spin" size={20} /> : <>{step === 1 ? 'Acessar meus álbuns' : 'Verificar código'} <ArrowRight size={18} /></>}</button>
          {message && <p role={message.type === 'error' ? 'alert' : 'status'} className={`mt-4 rounded-lg p-3 text-sm ${message.type === 'error' ? 'site-error' : 'bg-[#e8eedf] text-[#385034]'}`}>{message.text}</p>}
        </form>
        <a href={whatsappUrl} target="_blank" rel="noreferrer" className="block text-center text-sm underline mt-6">Preciso de ajuda</a>
        <p className="flex items-start gap-2 mt-8 text-xs leading-relaxed text-[#53615D]"><LockKeyhole size={16} className="shrink-0" />O acesso às fotos privadas é liberado após a verificação do seu e-mail e da sua participação.</p>
      </div>
    </div></section>
    <section className="site-album-steps site-container">{[[Mail,'Entre com seu e-mail','Use o e-mail da reserva e confirme o código recebido.'],[Camera,'Escolha sua aventura','Encontre os álbuns disponíveis para você.'],[ArrowRight,'Reviva cada momento','Visualize e baixe suas fotos e vídeos autorizados.']].map(([Icon,title,text],index) => { const StepIcon = Icon as typeof Mail; return <article key={index}><span>{index+1}</span><div><StepIcon size={24} /><h2>{String(title)}</h2><p>{String(text)}</p></div></article>; })}</section>
    <AdventureInvitation title="A aventura passa. As memórias ficam." />
  </main>;
}
