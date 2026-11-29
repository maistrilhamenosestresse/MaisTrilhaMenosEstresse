/* Mais Trilha Menos Estresse — landing pública e interações: Wellington Ferreira de Oliveira. */
"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Camera, CirclePlay, Leaf, Mountain, Play, Search, Users } from "lucide-react";
import { useAdventures } from "@/components/site/useAdventures";
import { useHomeSummary } from "@/components/site/useHomeSummary";
import CompassExperience from "@/components/site/CompassExperience";
import DesktopEditorialHero from "@/components/site/DesktopEditorialHero";
import { siteAssets } from "@/components/site/site-data";

const formatCount = (value: number) => new Intl.NumberFormat("pt-BR").format(value);

export default function LandingPage() {
  const { adventures, error, retry } = useAdventures();
  const { summary, error: summaryError, retry: retrySummary } = useHomeSummary();
  const months = [...new Set(adventures.map((item) => item.date.slice(0, 7)))];
  const levels = [...new Set(adventures.map((item) => item.difficulty).filter(Boolean))];

  return (
    <main className="site-page site-page--home">
      <DesktopEditorialHero />
      <section className="site-home-hero" aria-labelledby="home-title">
        <Image src={siteAssets.heroLandscape} alt="Paisagem natural registrada em uma experiência Mais Trilha" fill priority sizes="100vw" className="site-home-hero-image" />
        <Image src={siteAssets.heroMobileEditorial} alt="" fill sizes="100vw" className="site-home-hero-image site-home-hero-image-mobile" />
        <div className="site-home-hero-shade" aria-hidden="true" />
        <div className="site-container site-home-hero-content">
          <div className="site-home-copy">
            <p className="site-home-kicker"><span aria-hidden="true" /><b>NATUREZA REAL</b><b>EXPERIÊNCIAS REAIS</b></p>
            <h1 id="home-title"><strong>Mais trilha.</strong><span>Menos <em>estresse.</em></span></h1>
            <p>Conectamos pessoas a destinos incríveis para viver experiências que realmente importam.</p>
            <div className="site-home-actions"><Link href="#proximas-aventuras" className="site-button site-home-desktop-only">Ver próximas aventuras <ArrowRight size={18} /></Link><Link href="/agenda" className="site-button site-home-original-mobile">Explorar aventuras <ArrowRight size={18} /></Link><Link href="/sobre" className="site-home-history"><CirclePlay size={21} /> Nossa história</Link></div>
            <div className="site-home-mobile-visual-spacer" aria-hidden="true" />
            <dl className="site-home-stats" aria-label="Sobre a comunidade">
              <div><dt>Comunidade</dt><dd>{summary ? `+${formatCount(summary.stats.adventurers)}` : "—"}</dd><span>Aventureiros cadastrados</span></div>
              <div><dt>Destinos</dt><dd>{summary ? formatCount(summary.stats.destinations) : "—"}</dd><span>Destinos cadastrados</span></div>
              <div><dt>Avaliação</dt><dd>{summary?.stats.averageRating != null ? `${summary.stats.averageRating.toFixed(1)} ★` : "—"}</dd><span>{summary?.stats.reviewCount ? `${summary.stats.reviewCount} avaliações` : "Avaliação média"}</span></div>
            </dl>
          </div>
        </div>
        <div className="site-home-mobile-route" aria-label="Explorar o mapa com a bússola interativa"><CompassExperience /></div>
        <div className="site-home-hero-note" aria-hidden="true">Lá fora,<br />a vida faz<br />mais sentido.<i /></div>
      </section>

      <section id="proximas-aventuras" className="site-home-destinations" aria-labelledby="destinations-title"><div className="site-container">
        <div className="site-home-destination-intro"><div><p className="site-home-section-label">ESCOLHA O PRÓXIMO PASSO</p><h2 id="destinations-title"><span className="site-home-destination-title-desktop">Próximas aventuras</span><span className="site-home-destination-title-mobile">Destinos em destaque</span></h2></div><p><span className="site-home-desktop-only">Escolha seu destino, confira os detalhes e reserve sua vaga.</span><span className="site-home-original-mobile">Trilhas, cachoeiras, montanhas e pessoas reais. Escolha seu próximo destino e viva o que realmente importa.</span></p><Link href="/agenda"><span className="site-home-destination-link-desktop">Ver todas as aventuras</span><span className="site-home-destination-link-mobile">Ver todos</span> <ArrowRight size={17} /></Link></div>
        <div className="site-home-destination-list" role="list" aria-label="Destinos em destaque">
          {(summary?.featured || []).map((destination, index, items) => <article key={destination.id} role="listitem" className="site-home-destination-card">
            {destination.image ? <Image src={destination.image} alt={`Foto real de ${destination.title}`} fill sizes="(max-width: 720px) calc(100vw - 44px), 390px" /> : <div className="site-home-destination-placeholder" aria-hidden="true"><Mountain /></div>}
            <span className="site-home-destination-count" aria-hidden="true">{String(index + 1).padStart(2, "0")} / {String(items.length).padStart(2, "0")}</span>
            <div><small className="site-home-desktop-only">{new Date(`${destination.date.slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR", { day: "numeric", month: "short" })}</small><strong>{destination.title}</strong><span className="site-home-desktop-only">{adventures.find((item) => item.id === destination.id)?.price != null ? new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(adventures.find((item) => item.id === destination.id)?.price)) : "Confira os detalhes"}</span></div>
            <Link href={`/agenda/${destination.id}`} aria-label={`Ver a aventura ${destination.title}`}><span className="site-home-desktop-only">Ver viagem</span><ArrowRight size={17} /></Link>
          </article>)}
        </div>
        {error && <div className="site-home-data-notice" role="status"><span>{error}</span><button type="button" onClick={retry}>Tentar novamente</button></div>}
        {summaryError && <div className="site-home-data-notice" role="status"><span>{summaryError}</span><button type="button" onClick={retrySummary}>Tentar novamente</button></div>}
      </div></section>

      <section id="comunidade" className="site-home-community" aria-labelledby="community-title">
        <div className="site-home-community-visual">
          <Image src={siteAssets.destinationItacolomi} alt="Trilha em meio às montanhas de Minas Gerais" fill sizes="(max-width: 767px) 100vw, 54vw" />
          <div className="site-home-community-visual-shade" aria-hidden="true" />
          <p><small>CAMINHOS QUE CONECTAM</small>Natureza, presença<br />e histórias reais.</p>
        </div>
        <Image className="site-home-organic-relief" src={siteAssets.organicRelief} alt="" width={768} height={1152} sizes="(max-width: 767px) 45vw, 0px" loading="eager" />
        <div className="site-home-community-content">
          <div className="site-home-community-copy"><p className="site-home-section-label">MAIS QUE VIAGENS</p><h2 id="community-title">Uma comunidade<br />que <em>se move</em></h2><p>Acreditamos no poder da natureza de conectar pessoas, transformar perspectivas e criar histórias que ficam para sempre.</p><Link href="/sobre" className="site-home-community-cta">Fazer parte da comunidade <ArrowRight size={17} /></Link></div>
          <ul className="site-home-values"><li><Users /><div><strong>Pessoas reais</strong><span>Encontros que viram amizade.</span></div></li><li><Mountain /><div><strong>Natureza de verdade</strong><span>Destinos que inspiram.</span></div></li><li><Leaf /><div><strong>Experiências que transformam</strong><span>Mais trilha, menos rotina.</span></div></li></ul>
        </div>
      </section>

      <section className="site-home-olhares" aria-labelledby="home-olhares-title">
        <div className="site-home-olhares-film" aria-hidden="true"><span>24</span><i /><span>FPS</span></div>
        <div className="site-home-olhares-image" />
        <div className="site-home-olhares-shade" />
        <div className="site-home-olhares-copy">
          <p><Camera /> ENSAIO CINEMATOGRÁFICO</p>
          <h2 id="home-olhares-title">Toda trilha deixa<br /><em>um olhar.</em></h2>
          <span>Histórias reais, contadas por quem viveu cada passo.</span>
          <Link href="/olhares"><Play /> Conhecer Olhares <ArrowRight /></Link>
        </div>
      </section>

      <form action="/agenda" className="site-home-search" aria-label="Buscar aventuras"><div className="site-container site-home-search-inner">
        <label>Destino<input type="search" name="destino" list="home-destinations" placeholder="Para onde vamos?" autoComplete="off" /></label><datalist id="home-destinations">{adventures.map((item) => <option value={item.title} key={item.id} />)}</datalist>
        <label>Mês<select name="mes" defaultValue="todos"><option value="todos">Todas as datas</option>{months.map((month) => <option value={month} key={month}>{new Date(`${month}-01T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</option>)}</select></label>
        <label>Nível<select name="nivel" defaultValue=""><option value="">Todos os níveis</option>{levels.map((level) => <option key={level} value={level}>{level === "easy" ? "Leve" : level === "hard" ? "Intensa" : level === "medium" ? "Moderada" : level}</option>)}</select></label>
        <button className="site-button" type="submit"><Search size={18} /> Buscar aventuras</button>
      </div></form>
    </main>
  );
}
