import Link from "next/link";
import {Users,MessageCircle,Mountain,ShoppingBag,ArrowRight} from "lucide-react";
import "../corrida.css";
const invite="https://chat.whatsapp.com/KNXbACKaKtN8CubdE62jrD?s=hd&p=i&iam=2";
export default async function Grupo({searchParams}:{searchParams:Promise<{status?:string}>}){
 const {status}=await searchParams;
 return <main className="race-page"><div className="race-wrap" style={{maxWidth:720,paddingTop:24,paddingBottom:48}}><section className="race-panel" style={{padding:"clamp(20px,5vw,36px)"}}>
 <span className="race-section-kicker">BEM-VINDO À COMUNIDADE</span>
 <h1 className="mt-3 text-3xl font-black leading-tight sm:text-4xl">Sua próxima aventura começa aqui!</h1>
 <p className="mt-4 leading-relaxed text-slate-700">Seu cadastro foi concluído. Venha fazer parte do nosso grupo, conhecer novos destinos, encontrar companhia para viajar e participar da Corrida Mais Trilha.</p>
 {status==="pending_group_join"&&<p className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">Seu cadastro já gera pontos para quem convidou você! Ao entrar no grupo com o mesmo WhatsApp, você ajuda essa pessoa a ganhar mais pontos.</p>}
 <a href={invite} target="_blank" rel="noopener noreferrer" className="race-primary mt-5 w-full !bg-[#16854b] !text-white"><MessageCircle size={20}/> Entrar no grupo oficial <ArrowRight size={18}/></a>
 <h2 className="mt-7 text-xl font-bold">Como conquistar pontos</h2>
 <div className="mt-3 divide-y divide-slate-100">
 {([{Icon:MessageCircle,pts:"+1",label:"Interaja com a comunidade",detail:"Mensagens e reações válidas no grupo."},{Icon:Users,pts:"+10",label:"Convide seus amigos",detail:"Novo cadastro pelo seu link, mesmo sem entrar no grupo."},{Icon:Users,pts:"+10",label:"Entrada no grupo",detail:"Entrada confirmada do indicado no grupo oficial."},{Icon:ShoppingBag,pts:"+10",label:"Compre sua trilha",detail:"Sua compra confirmada após a inscrição na Corrida."},{Icon:ShoppingBag,pts:"+10",label:"Indique novas aventuras",detail:"Compra confirmada de um amigo indicado, conforme as regras."},{Icon:Mountain,pts:"+30",label:"Viva a aventura",detail:"Trilha realizada com presença confirmada."}]).map(({Icon,pts,label,detail})=><div key={label} className="flex items-center gap-3 py-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-orange-50 text-[#a84c17]"><Icon size={20}/></span><div className="min-w-0 flex-1"><h3 className="text-sm font-bold">{label}</h3><p className="mt-1 text-xs leading-relaxed text-slate-600">{detail}</p></div><strong className="shrink-0 text-lg text-[#18653b]">{pts}</strong></div>)}
 </div>
 <p className="mt-4 text-sm leading-relaxed text-slate-700">Você também pode participar da Corrida e gerar seu próprio link de indicação. Inscreva-se, aceite as regras, compartilhe com seus amigos e acompanhe o ranking.</p>
 <div className="mt-5 grid gap-3 sm:grid-cols-2"><Link href="/corrida/participar" className="race-primary">Minha Corrida / indicar amigos</Link><Link href="/agenda" className="flex items-center justify-center rounded-xl border border-slate-300 px-4 py-3 text-sm font-bold">Escolher minha aventura</Link></div>
 <p className="mt-4 text-xs text-slate-500">Use o mesmo WhatsApp do cadastro para que suas interações sejam reconhecidas. Não pontuam interações duplicadas ou artificiais. <Link href="/termos-de-uso" className="underline">Consulte as regras.</Link></p>
 </section></div></main>
}
