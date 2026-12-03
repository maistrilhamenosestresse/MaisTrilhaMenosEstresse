"use client";
import Link from "next/link";
import { Trophy, CalendarDays, Flag, Sparkles, Users, MessageCircle, Mountain, ShoppingBag, ChevronRight } from "lucide-react";

export function RaceRules() {
  return <section className="mt-race-rules" aria-label="Como funciona a corrida">
    <h2>Como conquistar pontos</h2>
    <div className="mt-race-rule-grid">
      {[{Icon:Users,pts:"+10",title:"Indique amigos",detail:"Novo cadastro pelo seu link, mesmo sem entrar no grupo."},{Icon:Users,pts:"+10",title:"Entrada no grupo",detail:"Entrada confirmada do indicado."},{Icon:ShoppingBag,pts:"+10",title:"Compre sua trilha",detail:"Sua compra confirmada após inscrição na Corrida."},{Icon:MessageCircle,pts:"+1",title:"Participe do grupo",detail:"Por mensagem válida ou reação no grupo oficial, sem limite diário."},{Icon:ShoppingBag,pts:"+10",title:"Indique aventuras",detail:"Compra confirmada de um amigo indicado."},{Icon:Mountain,pts:"+30",title:"Viva a aventura",detail:"Trilha realizada com presença confirmada."}].map(({Icon,pts,title,detail})=><article key={title}><Icon size={22}/><strong>{pts} <small>pts</small></strong><h3>{title}</h3><p>{detail}</p></article>)}
    </div>
    <p className="mt-race-note">Somente novos participantes geram pontos por indicação. Use o mesmo WhatsApp do cadastro no grupo oficial. Cadastros duplicados, números falsos, spam e mensagens artificiais não pontuam. Seus indicados também podem convidar amigos.</p>
    <Link href="/termos-de-uso" target="_blank" rel="noopener noreferrer" className="mt-race-text-link">Consultar os Termos de Uso</Link>
  </section>;
}

export default function RaceCampaign({onParticipate,registered=false}:{onParticipate?:()=>void;registered?:boolean}){
  const action=registered?"Meu painel de aventureiro":"Quero participar";
  return <div className="mt-race-content">
    <section className="mt-race-campaign-hero">
      <div className="mt-race-campaign-copy">
        <span className="mt-race-kicker"><Sparkles size={15}/> DESAFIO MAIS TRILHA 2027</span>
        <h2>CORRIDA <em>MAIS TRILHA</em></h2>
        <p>Convide amigos, participe da comunidade e concorra a um prêmio especial na nossa próxima aventura.</p>
        <div className="mt-race-dates"><span><CalendarDays size={17}/> Resultado <b>15 JAN</b></span><span><Flag size={17}/> Viagem <b>29 JAN</b></span></div>
        {onParticipate?<button className="mt-race-primary" type="button" onClick={onParticipate}>{action}<ChevronRight size={18}/></button>:<Link href="/corrida/entrar" className="mt-race-primary">{action}<ChevronRight size={18}/></Link>}
      </div>
      <div className="mt-race-prize">
        <span><Trophy size={25}/> PRÊMIO DO CAMPEÃO</span>
        <strong>50<small>%</small></strong><b>DE DESCONTO</b><p>Viagem de 29 de janeiro de 2027</p><footer>1º LUGAR · CORRIDA MAIS TRILHA</footer>
      </div>
    </section>
    <RaceRules/>
  </div>;
}