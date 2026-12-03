/* Mais Trilha Menos Estresse — Wellington Ferreira de Oliveira. */
"use client";
import { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, CalendarDays, Clock, List, Map as MapIcon, Mountain, MessageCircle } from 'lucide-react';
import { useAdventures, type Adventure } from '@/components/site/useAdventures';
import AdventureMap3D from '@/components/site/AdventureMap3D';
import { currency, dateLabel, siteAssets, whatsappUrl } from '@/components/site/site-data';

const levelLabel = (level?: string) => level === 'easy' ? 'Leve' : level === 'hard' ? 'Intensa' : level === 'medium' ? 'Moderada' : level || 'Consultar nível';

function AdventureCard({ item }: { item: Adventure }) {
  const remaining = Math.max(0, (item.max_capacity || 15) - (item.reserved_count || 0));
  const installments = item.infinitepay_options?.assured_installments || 0;
  const cardPrice = Math.round(Number(item.price) * (100 - (item.infinitepay_options?.card_discount || 0))) / 100;
  const cover = item.images?.[1] || item.images?.[0] || siteAssets.heroLandscape;
  return <article className="site-adventure-card" role="listitem">
    <Link href={`/agenda/${item.id}`} className="site-adventure-cover"><Image src={cover} alt={item.title} fill sizes="(max-width: 767px) 45vw, 400px" />{remaining === 0 && <span>Esgotada</span>}</Link>
    <div className="site-adventure-content"><h2><Link href={`/agenda/${item.id}`}>{item.title}</Link></h2><div className="site-adventure-facts"><span><CalendarDays size={16} /> {dateLabel(item.date)}</span>{item.distance_km ? <span><Mountain size={16} /> {item.distance_km} km</span> : null}{item.duration_hours ? <span><Clock size={16} /> {item.duration_hours}h</span> : null}<span>{levelLabel(item.difficulty)}</span></div><div className="site-adventure-bottom"><p><strong>{currency(item.price)}</strong><small>por pessoa</small>{remaining > 0 && installments > 1 && <small style={{display:"block",fontWeight:700,color:"#286044"}}>Até {installments}x de {currency(cardPrice/installments)} sem juros</small>}{item.infinitepay_options?.pix_enabled && item.infinitepay_options.pix_discount>0 && <small>Pix: {currency(item.price*(1-item.infinitepay_options.pix_discount/100))}</small>}{!!item.infinitepay_options?.card_discount && <small>Cartão: {currency(item.price*(1-item.infinitepay_options.card_discount/100))}</small>}</p><Link className="site-button" href={`/agenda/${item.id}`}>Ver detalhes <ArrowRight size={17} /></Link></div></div>
  </article>;
}

function Adventures({initial}:{initial:Adventure[]}) {
  const { adventures, loading, error, retry } = useAdventures(initial);
  const params = useSearchParams();
  const router = useRouter();
  const [showLandscape, setShowLandscape] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const months = [...new Set(adventures.map((item) => item.date.slice(0, 7)))];
  const requestedMonth = params.get('mes');
  const month = requestedMonth === 'todos' ? '' : requestedMonth || '';
  const level = params.get('nivel') || '';
  const from = params.get('de') || '';
  const to = params.get('ate') || '';
  const destination = params.get('destino') || '';
  const levels = [...new Set(adventures.map((item) => item.difficulty).filter(Boolean))];
  const normalizedDestination = destination.trim().toLocaleLowerCase('pt-BR');
  const visible = useMemo(() => adventures.filter((item) => {
    const searchable = `${item.title} ${item.meeting_point || ''}`.toLocaleLowerCase('pt-BR');
    return (!month || item.date.startsWith(month)) && (!from || item.date.slice(0,10) >= from) && (!to || item.date.slice(0,10) <= to) && (!level || item.difficulty === level) && (!normalizedDestination || searchable.includes(normalizedDestination));
  }), [adventures, month, level, normalizedDestination, from, to]);
  // Mantém a identidade do conjunto enquanto filtros e dados não mudam: o mapa
  // não deve consultar os GPX novamente ao alternar apenas Lista/Mapa.
  const mapAdventures = useMemo(() => visible.map((item) => ({ id: item.id, title: item.title })), [visible]);
  const heroPhoto = siteAssets.heroLandscape;
  function update(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value); else next.delete(key);
    router.replace(`/agenda?${next.toString()}`, { scroll: false });
  }
  return <main className="site-page site-agenda-refresh">
    <section className="site-agenda-hero"><Image src={heroPhoto} alt="Montanhas acima das nuvens ao amanhecer" fill sizes="100vw" priority /><div className="site-container"><p className="site-eyebrow">Trilhas · Cachoeiras · Montanhas · Pessoas reais</p><h1>Encontre sua<br />próxima aventura<span className="text-[#b94912]">.</span></h1><p className="site-description">Escolha o seu próximo encontro com a natureza.</p></div><p className="site-agenda-note" aria-hidden="true">Natureza<br />move<br />pessoas<i /></p></section>
    <section className="site-container site-section" style={{ paddingTop: 28 }}>
      <div className="site-agenda-filter-heading"><h2>Próximas aventuras</h2><button type="button" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(v=>!v)}>{filtersOpen ? "Fechar filtros" : "Filtrar"}{[month,level,destination,from,to].filter(Boolean).length > 0 ? ` (${[month,level,destination,from,to].filter(Boolean).length})` : ""}</button></div><div className="site-agenda-quick"><label><span>Mês</span><select aria-label="Filtrar por mês" value={month} onChange={e=>update("mes",e.target.value || "todos")}><option value="">Todos os meses</option>{months.sort().map(value=><option key={value} value={value}>{new Date(`${value}-01T12:00:00`).toLocaleDateString("pt-BR",{month:"long",year:"numeric"})}</option>)}</select></label><button type="button" aria-pressed={showLandscape} onClick={()=>setShowLandscape(v=>!v)}>{showLandscape ? <List size={18}/> : <MapIcon size={18}/>} {showLandscape ? "Lista" : "Mapa"}</button></div><div className={`site-agenda-filters ${filtersOpen ? "is-open" : ""}`}>
        <label className="site-field">Destino<input type="search" value={destination} list="agenda-destinations" onChange={(e) => update('destino', e.target.value)} placeholder="Buscar aventura ou embarque" autoComplete="off" /></label>
        <datalist id="agenda-destinations">{adventures.map((item) => <option value={item.title} key={item.id} />)}</datalist>
        <label className="site-field">Dificuldade<select value={level} onChange={(e) => update('nivel', e.target.value)}><option value="">Todas</option>{levels.map((value) => <option value={value} key={value}>{levelLabel(value)}</option>)}</select></label>
        <details className="site-agenda-period"><summary>Período personalizado</summary><div><label className="site-field">De<input type="date" value={from} max={to || undefined} onChange={e => update("de",e.target.value)}/></label><label className="site-field">Até<input type="date" value={to} min={from || undefined} onChange={e => update("ate",e.target.value)}/></label></div></details><button type="button" className="site-filter-reset" onClick={()=>router.replace("/agenda",{scroll:false})}>Limpar filtros</button>
      </div>
      <p className="site-agenda-result-count" aria-live="polite">{!loading && !error && `${visible.length} ${visible.length === 1 ? "aventura encontrada" : "aventuras encontradas"}`}</p>
      {loading ? <div className="site-empty" role="status">Carregando aventuras e disponibilidade…</div> : error ? <div className="site-empty" role="alert"><p>{error}</p><button className="site-button" onClick={retry}>Tentar novamente</button></div> : <>
        <div className={`site-agenda-results site-agenda-mobile-results ${showLandscape ? 'show-landscape' : ''}`}>
        <div className="site-adventure-list" aria-live="polite" aria-label="Aventuras disponíveis" role="list">
          {visible.length === 0 ? <div className="site-empty"><h2>Nenhuma aventura por aqui.</h2><p>Experimente outro mês, destino ou nível.</p><button className="site-button" onClick={() => router.replace('/agenda?mes=todos', { scroll: false })}>Limpar filtros</button></div> : visible.map((item) => <AdventureCard item={item} key={item.id} />)}
        </div>
        {showLandscape && visible.length > 0 && <aside className="site-landscape-panel"><AdventureMap3D compact adventures={mapAdventures} /></aside>}
      </div></>}
      <section className="site-levels"><h2>Qual trilha combina com você?</h2><p>Cada pessoa vive a natureza de um jeito. Consulte também os requisitos de cada roteiro.</p><div>{[['Leve','Caminhadas de menor exigência. Confira o terreno e a distância para escolher sua primeira experiência.'],['Moderada','Percursos com mais distância ou subidas. Considere sua experiência e seu preparo.'],['Intensa','Rotas mais exigentes, com maior esforço e terrenos desafiadores. Converse com a equipe antes de reservar.']].map(([title,text],i) => <article key={title}><span>{i+1}</span><div><h3>{title}</h3><p>{text}</p></div></article>)}</div></section>
    </section>
    <section className="site-invitation"><div className="site-container"><h2>Primeira trilha? A gente te ajuda.</h2><p className="mb-6 text-slate-200">Conte um pouco do seu ritmo e encontre uma experiência que combine com você.</p><a href={whatsappUrl} className="site-button" target="_blank" rel="noreferrer"><MessageCircle size={18} /> Falar com a equipe</a></div></section>
  </main>;
}
export default function AgendaPage({initial=[]}:{initial?:Adventure[]}) { return <Suspense fallback={<main className="site-page"><p className="site-container site-section">Carregando agenda…</p></main>}><Adventures initial={initial} /></Suspense>; }
