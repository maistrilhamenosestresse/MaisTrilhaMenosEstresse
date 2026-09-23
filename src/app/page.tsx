/* Mais Trilha Menos Estresse — Wellington Ferreira de Oliveira. */
"use client";
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, CalendarDays, Leaf, Mountain, Search, Users } from 'lucide-react';
import { useAdventures } from '@/components/site/useAdventures';
import { currency, dateLabel, siteAssets } from '@/components/site/site-data';

export default function LandingPage() {
  const { adventures, loading, error, retry } = useAdventures();
  const featured = adventures.find((item) => (item.max_capacity || 15) > (item.reserved_count || 0));
  const months = [...new Set(adventures.map((item) => item.date.slice(0, 7)))];
  const levels = [...new Set(adventures.map((item) => item.difficulty).filter(Boolean))];
  return <main className="site-page">
    <section className="site-hero">
      <Image src={siteAssets.heroLandscape} alt="Montanhas acima das nuvens ao amanhecer, em uma experiência do Mais Trilha" fill sizes="100vw" priority />
      <div className="site-hero-contours" aria-hidden="true"><svg viewBox="0 0 620 520" preserveAspectRatio="none"><path d="M28 474c93-54 151-16 220-48s96-70 157-53 91 49 187-11" /><path d="M54 501c81-38 157-25 213-55s101-42 150-33 91 22 173-25" /><circle cx="248" cy="426" r="7" /><circle cx="496" cy="397" r="7" /></svg></div>
      <div className="site-container"><div className="site-hero-copy">
        <p className="site-hero-location"><strong>Minas Gerais</strong><span>em cada passo</span></p>
        <h1>Mais trilha.<br />Menos estresse.</h1>
        <p className="site-description">Sua próxima história começa lá fora.</p>
        <div className="site-actions"><Link href="/agenda" className="site-button">Explorar aventuras <ArrowRight size={18} /></Link><Link href="/sobre" className="site-button site-button-secondary">Nossa história</Link></div>
        <div className="site-hero-values"><span><Leaf size={30} /> Natureza para viver</span><span><Users size={30} /> Pessoas para conhecer</span><span><Mountain size={30} /> Histórias para levar</span></div>
        <p className="site-hero-mantra" aria-hidden="true">Trilhas de hoje.<br />Pessoas melhores amanhã.<i /></p>
      </div></div>
      <span className="site-illustration-label">Paisagem real do acervo Mais Trilha</span>
    </section>
    <div className="site-container">
      <form action="/agenda" className="site-search" aria-label="Buscar aventuras">
        <label className="site-field">Destino<input type="search" name="destino" list="home-destinations" placeholder="Para onde vamos?" autoComplete="off" /></label>
        <datalist id="home-destinations">{adventures.map((item) => <option value={item.title} key={item.id} />)}</datalist>
        <label className="site-field">Mês<select name="mes" defaultValue="todos"><option value="todos">Todas as datas</option>{months.map((month) => <option value={month} key={month}>{new Date(`${month}-01T12:00:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</option>)}</select></label>
        <label className="site-field">Nível<select name="nivel" defaultValue=""><option value="">Todos os níveis</option>{levels.map((level) => <option key={level} value={level}>{level === 'easy' ? 'Leve' : level === 'hard' ? 'Intensa' : level === 'medium' ? 'Moderada' : level}</option>)}</select></label>
        <button className="site-button" type="submit"><Search size={19} /> Buscar</button>
      </form>
      <section className="site-section">
        <div className="site-title-row"><div><p className="site-eyebrow">Deixe a natureza te guiar</p><h2>Sua próxima aventura</h2></div><p>Lugares reais. Conexões verdadeiras. Experiências que ficam para sempre.</p></div>
        {loading ? <p role="status" className="site-empty">Buscando as próximas saídas…</p> : error ? <div className="site-empty"><p>{error}</p><button className="site-button" onClick={retry}>Tentar novamente</button></div> : featured ?
          <article className="site-feature">
            <Image src={featured.images?.[0] || featured.flyer_url || siteAssets.landscape} alt={featured.title} fill sizes="(max-width: 1280px) 95vw, 1240px" />
            <div><p className="site-eyebrow text-white">Próxima saída</p><h2>{featured.title}</h2><div className="site-feature-facts"><span className="flex items-center gap-2"><CalendarDays size={18} />{dateLabel(featured.date)}</span>{featured.difficulty && <span>{featured.difficulty === 'easy' ? 'Leve' : featured.difficulty === 'hard' ? 'Intensa' : 'Moderada'}</span>}</div><strong className="site-feature-price">{currency(featured.price)} <small>por pessoa</small></strong><Link href={`/agenda/${featured.id}`} className="site-button">Ver experiência <ArrowRight size={18} /></Link></div>
          </article> : <div className="site-empty"><h3 className="text-xl font-bold">Novos caminhos vêm aí.</h3><p>Confira a agenda ou fale com a equipe para planejar sua próxima saída.</p><Link href="/contato" className="site-button">Falar com a equipe</Link></div>}
      </section>
    </div>
    <section className="site-story"><div className="site-story-copy"><p className="site-eyebrow text-orange-200">Pessoas por trás das trilhas</p><h2>Uma trilha<br />mudou tudo.</h2><p>A história da Nívea começou com cinco mulheres e uma vontade de explorar. Hoje, esse caminho recebe pessoas com histórias, idades e ritmos diferentes.</p><Link href="/sobre" className="site-button mt-7">Conheça nossa história <ArrowRight size={18} /></Link></div><div className="site-story-photo"><Image src={siteAssets.story} alt="Nívea, em um registro da história do Mais Trilha" fill sizes="(max-width: 640px) 100vw, 55vw" /></div></section>
  </main>;
}
