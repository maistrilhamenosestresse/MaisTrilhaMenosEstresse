import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Leaf, Mountain, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import TeamJourney from "@/components/site/TeamJourney";

const milestones: Array<[LucideIcon, string, string]> = [
  [Mountain, "O primeiro passo", "Uma trilha, uma conversa e a certeza de que havia mais por viver."],
  [Users, "Novos encontros", "Mais pessoas, mais histórias e a natureza como ponto de união."],
  [Leaf, "Uma comunidade", "Caminhamos juntos, criando experiências que inspiram novos começos."],
];

const values: Array<[string, string, string]> = [
  ["/assets/sobre-valor-bussola.png", "Natureza", "Acreditamos no poder transformador do contato com o mundo natural."],
  ["/assets/sobre-valor-montanha.png", "Superação", "Valorizamos cada passo, por menor que pareça, como parte de uma grande conquista."],
  ["/assets/sobre-valor-bota.png", "Comunidade", "Caminhamos juntas, porque acreditamos que a jornada é mais significativa quando compartilhada."],
];

export default function SobrePage() {
  return <main className="site-page site-about">
    <section className="site-about-hero">
      <Image className="site-about-hero-background site-about-hero-background-desktop" src="/assets/mulheres-fundadorasPc.jpg" alt="Mulheres fundadoras do Mais Trilha em uma trilha" fill priority sizes="(min-width: 768px) 58vw, 0px" />
      <Image className="site-about-hero-background site-about-hero-background-mobile" src="/assets/mulheres-fundadoras.jpg" alt="Mulheres fundadoras do Mais Trilha em uma trilha" fill priority sizes="(max-width: 767px) 100vw, 0px" />
      <Image className="site-about-paper-image" src="/assets/fundo-sobre.png" alt="" width={1536} height={1024} aria-hidden="true" />
      <div className="site-about-paper" aria-hidden="true"><span>EXPLORAR<br />CONECTAR<br />TRANSFORMAR</span><svg viewBox="0 0 160 220"><path d="M22 4 C82 32 50 62 102 86 S91 138 132 166 S118 202 153 216" /><circle cx="22" cy="4" r="5" /><circle cx="91" cy="79" r="5" /><circle cx="112" cy="142" r="5" /><circle cx="145" cy="206" r="5" /></svg><b>Grandes histórias também nascem em trilhas.</b></div>
      <div className="site-container site-about-hero-copy">
        <p className="site-eyebrow">Nossa história</p>
        <h1>Uma trilha.<br />Cinco mulheres.<br />Um novo começo.</h1>
        <span className="site-about-divider" aria-hidden="true" />
        <p>Mais do que destinos,<br />conexões para a vida.</p>
      </div>
      <p className="site-about-note" aria-hidden="true">Trilhas.<br />Mulheres.<br />Horizontes reais.<i /></p>
    </section>

    <section className="site-container site-about-origin">
      <div className="site-about-origin-copy"><h2>Tudo começou com um sonho.</h2><p>Uma ida à Cachoeira do Tabuleiro se transformou em um convite para viver mais perto da natureza. Conheça <Link href="/equipe/nivia-maria">Nívea Maria, guia e fundadora do Mais Trilha Menos Estresse</Link>, e a história que deu origem à nossa comunidade.</p></div>
      <div className="site-about-full-story"><p>O Mais Trilha Menos Estresse nasceu de um propósito maior: guiar pessoas até lugares incríveis e transformar a vida de cada uma delas pelo caminho. Nós somos muito mais do que um grupo de trilhas ou uma agência de turismo; somos uma empresa dedicada ao seu bem-estar, onde a natureza é o nosso principal refúgio.</p><p>Acreditamos profundamente que o mundo foi feito para ser explorado por absolutamente todos. Aqui, cada passo é uma vitória e cada caminhada é uma chance de superar os próprios limites. O Mais Trilha foi feito para quem acredita na própria força: crianças, jovens, adultos e as nossas queridas “pessoas com experiência de vida” (afinal, a alma aventureira não tem idade e nós preferimos colecionar momentos a usar rótulos!).</p><p>Nossa maior conquista não são apenas os quilômetros que percorremos, mas a comunidade que criamos. Construímos uma verdadeira família, um lugar seguro onde nos apoiamos mutuamente, celebramos cada conquista e vivemos experiências que ficam marcadas para sempre no coração.</p><p>Essa é a nossa essência. Essa é a ideologia do Mais Trilha Menos Estresse: colecionar memórias, superar desafios e viver o melhor da vida, juntos.</p></div>
      <div className="site-about-milestones">{milestones.map(([Icon,title,text]) => <article key={title}><span><Icon size={32} /></span><h3>{title}</h3><p>{text}</p></article>)}</div>
    </section>

    <section className="site-about-values-band site-topo">
      <div className="site-container site-values">
        <header><p className="site-eyebrow">Nossos valores</p><h2>O que nos move<br />em cada trilha.</h2></header>
        <div>{values.map(([image, title, text]) => <article key={title}><Image className="site-about-value-object" src={image} alt="" width={512} height={512} /><h3>{title}</h3><p>{text}</p></article>)}</div>
      </div>
      <div className="site-container site-about-journey-strip" id="equipe">
        <div><p className="site-eyebrow">Sobre a nossa equipe</p><h3>Conheça um pouco<br />da nossa equipe.</h3></div>
        <TeamJourney />
      </div>
    </section>

    <section className="site-about-cta-visual">
      <Image src="/assets/sobre-cta-montanhas.png" alt="Montanhas ao nascer do sol" fill sizes="100vw" />
      <div className="site-container"><p className="site-eyebrow">Seguir juntos</p><h2>Tem lugar para você<br />nessa história.</h2><Link className="site-button" href="/agenda">Conhecer as aventuras <ArrowRight size={18} /></Link></div>
      <p className="site-about-cta-note" aria-hidden="true">Mais mulheres na natureza.<br />Mais natureza em nós.<i /></p><p className="site-about-cta-new-beginnings" aria-hidden="true">Aqui também nascem<br />novos começos ♡</p>
    </section>
  </main>;
}
