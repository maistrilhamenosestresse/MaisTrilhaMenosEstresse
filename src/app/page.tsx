/* Mais Trilha Menos Estresse — landing pública e interações: Wellington Ferreira de Oliveira. */
"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChevronRight, CirclePlay, Leaf, MapPin, Mountain, Search, Users } from "lucide-react";
import { compassDestinations } from "@/components/site/compass-destinations";
import { useAdventures } from "@/components/site/useAdventures";
import { instagramUrl, siteAssets } from "@/components/site/site-data";

const editorialDestinations = compassDestinations.map(({ id, name, description, image }) => ({ id, title: name, description, image }));

export default function LandingPage() {
  const { adventures, error, retry } = useAdventures();
  const months = [...new Set(adventures.map((item) => item.date.slice(0, 7)))];
  const levels = [...new Set(adventures.map((item) => item.difficulty).filter(Boolean))];

  return (
    <main className="site-page site-page--home">
      <section className="site-home-hero" aria-labelledby="home-title">
        <Image src={siteAssets.heroLandscape} alt="Paisagem natural registrada em uma experiência Mais Trilha" fill priority sizes="100vw" className="site-home-hero-image" />
        <Image src={siteAssets.heroMobileEditorial} alt="" fill sizes="100vw" className="site-home-hero-image site-home-hero-image-mobile" />
        <div className="site-home-hero-shade" aria-hidden="true" />
        <div className="site-container site-home-hero-content">
          <div className="site-home-copy">
            <p className="site-home-kicker"><span aria-hidden="true" /><b>NATUREZA REAL</b><b>EXPERIÊNCIAS REAIS</b></p>
            <h1 id="home-title"><strong>Mais trilha.</strong><span>Menos <em>estresse.</em></span></h1>
            <p>Conectamos pessoas a destinos incríveis para viver experiências que realmente importam.</p>
            <div className="site-home-actions"><Link href="/agenda" className="site-button">Explorar aventuras <ArrowRight size={18} /></Link><Link href="/sobre" className="site-home-history"><CirclePlay size={21} /> Nossa história</Link></div>
            <div className="site-home-mobile-visual-spacer" aria-hidden="true" />
            <dl className="site-home-stats" aria-label="Sobre a comunidade">
              <div><dt>Comunidade</dt><dd>+1.2K</dd><span>Aventureiros</span></div>
              <div><dt>Destinos</dt><dd>+50</dd><span>Destinos reais</span></div>
              <div><dt>Avaliação</dt><dd>4.9 ★</dd><span>Avaliação média</span></div>
            </dl>
          </div>
          <aside className="site-home-featured-trip" aria-live="polite">
            <Image src={siteAssets.destinationItacolomi} alt="" width={72} height={64} sizes="72px" />
            <div><strong>Pico do Itacolomi</strong><span>1.772 m</span><small><MapPin size={14} /> Ouro Preto - MG</small></div>
            <Link href="/agenda" aria-label="Ver aventuras no Pico do Itacolomi"><ChevronRight size={19} /></Link>
          </aside>
          <div className="site-home-hero-trail" aria-hidden="true">
            <span>01</span><i /><span>02</span><i /><span>03</span>
            <p>Seu próximo destino<br />começa com um passo.</p>
          </div>
        </div>
        <Link className="site-home-mobile-route site-home-mobile-map-link" href="/agenda">Explore o mapa <ArrowRight size={16} /></Link>
        <div className="site-home-hero-note" aria-hidden="true">Lá fora,<br />a vida faz<br />mais sentido.<i /></div>
      </section>

      <section className="site-home-destinations" aria-labelledby="destinations-title"><div className="site-container">
        <div className="site-home-destination-intro"><div><p className="site-home-section-label">ESCOLHA O PRÓXIMO PASSO</p><h2 id="destinations-title"><span className="site-home-destination-title-desktop">Descubra destinos extraordinários</span><span className="site-home-destination-title-mobile">Destinos em destaque</span></h2></div><p>Trilhas, cachoeiras, montanhas e pessoas reais. Escolha seu próximo destino e viva o que realmente importa.</p><Link href="/agenda"><span className="site-home-destination-link-desktop">Ver todas as aventuras</span><span className="site-home-destination-link-mobile">Ver todos</span> <ArrowRight size={17} /></Link></div>
        <div className="site-home-destination-list" role="list" aria-label="Destinos em destaque">
          {editorialDestinations.map((destination, index) => <article key={destination.id} role="listitem" className="site-home-destination-card">
            <Image src={destination.image} alt={`Paisagem de ${destination.title}`} fill sizes="(max-width: 720px) calc(100vw - 44px), 390px" />
            <span className="site-home-destination-count" aria-hidden="true">{String(index + 1).padStart(2, "0")} / 03</span>
            <div><small><MapPin size={12} /> MINAS GERAIS</small><strong>{destination.title}</strong><span>{destination.description}</span></div>
            <Link href="/agenda" aria-label={`Ver aventuras em ${destination.title}`}><ArrowRight size={17} /></Link>
          </article>)}
        </div>
        {error && <div className="site-home-data-notice" role="status"><span>{error}</span><button type="button" onClick={retry}>Tentar novamente</button></div>}
      </div></section>

      <section id="comunidade" className="site-home-community" aria-labelledby="community-title">
        <div className="site-home-community-visual">
          <Image src={siteAssets.destinationItacolomi} alt="Trilha em meio às montanhas de Minas Gerais" fill sizes="(max-width: 767px) 100vw, 54vw" />
          <div className="site-home-community-visual-shade" aria-hidden="true" />
          <div className="site-home-community-route" aria-hidden="true"><span>01</span><i /><span>02</span><i /><span>03</span></div>
          <p><small>CAMINHOS QUE CONECTAM</small>Natureza, presença<br />e histórias reais.</p>
        </div>
        <Image className="site-home-organic-relief" src={siteAssets.organicRelief} alt="" width={768} height={1152} sizes="(max-width: 767px) 45vw, 0px" loading="eager" />
        <div className="site-home-community-content">
          <div className="site-home-community-copy"><p className="site-home-section-label">MAIS QUE VIAGENS</p><h2 id="community-title">Uma comunidade<br />que <em>se move</em></h2><p>Acreditamos no poder da natureza de conectar pessoas, transformar perspectivas e criar histórias que ficam para sempre.</p><Link href="/sobre" className="site-home-community-cta">Fazer parte da comunidade <ArrowRight size={17} /></Link></div>
          <ul className="site-home-values"><li><Users /><div><strong>Pessoas reais</strong><span>Encontros que viram amizade.</span></div></li><li><Mountain /><div><strong>Natureza de verdade</strong><span>Destinos que inspiram.</span></div></li><li><Leaf /><div><strong>Experiências que transformam</strong><span>Mais trilha, menos rotina.</span></div></li></ul>
        </div>
      </section>

      <section className="site-home-explore" aria-label="Mais histórias da comunidade"><div className="site-container site-home-explore-inner"><p className="site-home-scroll-note"><span aria-hidden="true" />Role para descobrir</p><strong aria-hidden="true">EXPLORE</strong><div className="site-home-mini-gallery">{editorialDestinations.map((destination) => <Image key={`mini-${destination.id}`} src={destination.image} alt="" width={68} height={62} sizes="68px" />)}</div><a href={instagramUrl} target="_blank" rel="noreferrer" className="site-home-video-link"><span><CirclePlay size={28} /></span> Acompanhe<br />nossas aventuras</a></div></section>

      <form action="/agenda" className="site-home-search" aria-label="Buscar aventuras"><div className="site-container site-home-search-inner">
        <label>Destino<input type="search" name="destino" list="home-destinations" placeholder="Para onde vamos?" autoComplete="off" /></label><datalist id="home-destinations">{adventures.map((item) => <option value={item.title} key={item.id} />)}</datalist>
        <label>Mês<select name="mes" defaultValue="todos"><option value="todos">Todas as datas</option>{months.map((month) => <option value={month} key={month}>{new Date(`${month}-01T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</option>)}</select></label>
        <label>Nível<select name="nivel" defaultValue=""><option value="">Todos os níveis</option>{levels.map((level) => <option key={level} value={level}>{level === "easy" ? "Leve" : level === "hard" ? "Intensa" : level === "medium" ? "Moderada" : level}</option>)}</select></label>
        <button className="site-button" type="submit"><Search size={18} /> Buscar aventuras</button>
      </div></form>
    </main>
  );
}
