import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Heart, Leaf, Map, Mountain, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { siteAssets } from "@/components/site/site-data";
import InteractiveBoot from "@/components/site/InteractiveBoot";

const milestones: Array<[LucideIcon, string, string]> = [
  [Mountain, "O primeiro passo", "Uma trilha, uma conversa e a certeza de que havia mais por viver."],
  [Users, "Novos encontros", "Mais pessoas, mais histórias e a natureza como ponto de união."],
  [Leaf, "Uma comunidade", "Caminhamos juntos, criando experiências que inspiram novos começos."],
];

const values: Array<[LucideIcon, string, string]> = [
  [Heart, "Natureza", "Um convite para desacelerar, respirar e se conectar com o que importa."],
  [Map, "Superação", "Cada percurso é vivido no seu ritmo, com preparo e respeito aos seus limites."],
  [Users, "Comunidade", "A aventura ganha outro sentido quando há cuidado e pessoas caminhando juntas."],
];

export default function SobrePage() {
  return <main className="site-page site-about">
    <section className="site-about-hero">
      <Image src={siteAssets.group} alt="Comunidade Mais Trilha reunida diante da Cachoeira do Tabuleiro" fill priority sizes="100vw" />
      <div className="site-container site-about-hero-copy">
        <p className="site-eyebrow">Nossa história</p>
        <h1>Uma trilha.<br />Cinco mulheres.<br />Um novo começo.</h1>
        <span className="site-about-divider" aria-hidden="true" />
        <p>Mais do que destinos,<br />conexões para a vida.</p>
      </div>
      <p className="site-about-note" aria-hidden="true">Trilhas.<br />Mulheres.<br />Horizontes reais.<i /></p>
    </section>

    <section className="site-container site-about-origin">
      <div className="site-about-origin-copy"><h2>Tudo começou com a Nívea.</h2><p>Uma ida à Cachoeira do Tabuleiro se transformou em um convite para viver mais perto da natureza.</p></div>
      <p>Daquele dia em diante, outras pessoas chegaram, novas trilhas foram percorridas e um propósito comum ganhou força: tornar a vida ao ar livre mais acessível, humana e conectada.</p>
      <div className="site-about-milestones">{milestones.map(([Icon,title,text]) => <article key={title}><span><Icon size={32} /></span><h3>{title}</h3><p>{text}</p></article>)}</div>
    </section>

    <section className="site-about-values-band site-topo">
      <div className="site-container site-values">
        <header><p className="site-eyebrow">Nossos valores</p><h2>O que nos move<br />em cada trilha.</h2></header>
        <div>{values.map(([Icon, title, text]) => <article key={title}><span><Icon size={29} /></span><h3>{title}</h3><p>{text}</p></article>)}</div>
      </div>
      <div className="site-container"><InteractiveBoot /></div>
    </section>

    <section className="site-about-cta-visual">
      <Image src={siteAssets.heroLandscape} alt="Montanhas ao amanhecer" fill sizes="100vw" />
      <div className="site-container"><p className="site-eyebrow">Seguir juntos</p><h2>Tem lugar para você<br />nessa história.</h2><Link className="site-button" href="/agenda">Conhecer as aventuras <ArrowRight size={18} /></Link></div>
      <p className="site-about-cta-note" aria-hidden="true">Mais natureza.<br />Mais presença.<br />Menos estresse.<i /></p>
    </section>
  </main>;
}
