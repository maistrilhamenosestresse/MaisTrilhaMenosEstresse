/* Mais Trilha Menos Estresse — landing pública e interações: Wellington Ferreira de Oliveira. */
"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChevronRight, CirclePlay, Compass, Leaf, MapPin, Mountain, Search, Users } from "lucide-react";
import { useMemo, useState } from "react";
import InteractiveCompass from "@/components/site/InteractiveCompass";
import { useAdventures, type Adventure } from "@/components/site/useAdventures";
import { instagramUrl, siteAssets } from "@/components/site/site-data";

type DestinationCard = Pick<Adventure, "id" | "title" | "images" | "flyer_url" | "meeting_point" | "distance_km"> & { image?: string };

const fallbackDestinations: DestinationCard[] = [
  { id: "natureza-1", title: "Paisagens e trilhas", image: siteAssets.landscape },
  { id: "natureza-2", title: "Montanhas para explorar", image: siteAssets.heroLandscape },
  { id: "natureza-3", title: "Encontros ao ar livre", image: siteAssets.community },
  { id: "natureza-4", title: "Histórias de trilha", image: siteAssets.story },
];

function coverFor(adventure: DestinationCard) {
  // Flyers são materiais promocionais; os cards editoriais priorizam fotografias limpas.
  const photos = adventure.images?.filter((image) => !/flyer|cartaz|banner/i.test(image)) || [];
  return photos[1] || photos[0] || adventure.image || siteAssets.landscape;
}

function hasOfficialWaterfallFlyer(adventure: DestinationCard) {
  return adventure.id === "2fda4ac3-8f26-4c61-a0b4-1653515e0616"
    && !adventure.images?.length
    && /^https:\/\/maistrilha-menosestresse\.s3\./.test(adventure.flyer_url || "");
}

function DestinationPhoto({ adventure, alt, sizes, width, height }: { adventure: DestinationCard; alt: string; sizes: string; width?: number; height?: number }) {
  // A foto da cachoeira ocupa o canto superior direito do cartaz oficial.
  // O recorte por CSS preserva a imagem remota sem publicar o cartaz com texto no card.
  if (hasOfficialWaterfallFlyer(adventure)) {
    return <span className="site-home-photo-crop" role={alt ? "img" : undefined} aria-label={alt || undefined} aria-hidden={alt ? undefined : true} style={{ backgroundImage: `url(${JSON.stringify(adventure.flyer_url)})` }} />;
  }
  if (width && height) return <Image src={coverFor(adventure)} alt={alt} width={width} height={height} sizes={sizes} />;
  return <Image src={coverFor(adventure)} alt={alt} fill sizes={sizes} />;
}

function readableTitle(adventure: DestinationCard) {
  const title = adventure.title.trim();
  if (title !== title.toLocaleUpperCase("pt-BR")) return title;
  return title.toLocaleLowerCase("pt-BR").replace(/(^|\s)(\p{L})/gu, (_, space: string, letter: string) => `${space}${letter.toLocaleUpperCase("pt-BR")}`).replace(/\b(De|Da|Do|Das|Dos|E)\b/g, (word, offset: number) => offset === 0 ? word : word.toLocaleLowerCase("pt-BR"));
}

function placeFor(adventure: DestinationCard) {
  const place = adventure.meeting_point?.split(/\r?\n|\s+-\s+/)[0]?.trim() || "";
  // O campo de embarque pode conter um roteiro inteiro, emojis e telefones.
  return place.length > 0 && place.length <= 32 && /^[\p{L}\p{N}\s,./-]+$/u.test(place) ? place : "Ver detalhes da aventura";
}

export default function LandingPage() {
  const { adventures, loading, error, retry } = useAdventures();
  const [activeIndex, setActiveIndex] = useState(0);
  const [routeStop, setRouteStop] = useState(0);
  const [compassOpen, setCompassOpen] = useState(false);
  const available = useMemo(() => adventures.filter((item) => (item.max_capacity || 15) > (item.reserved_count || 0)), [adventures]);
  const destinations = useMemo<DestinationCard[]>(() => {
    const source = available.length ? available : adventures;
    // A primeira foto de destaque apresenta uma aventura de cachoeira quando há uma disponível.
    const ordered = [...source].sort((a, b) => Number(/cachoeira/i.test(b.title)) - Number(/cachoeira/i.test(a.title)));
    return ordered.length ? ordered.slice(0, 4) : fallbackDestinations;
  }, [adventures, available]);
  const featured = destinations[activeIndex % destinations.length];
  const months = [...new Set(adventures.map((item) => item.date.slice(0, 7)))];
  const levels = [...new Set(adventures.map((item) => item.difficulty).filter(Boolean))];

  return (
    <main className="site-page site-page--home">
      <section className="site-home-hero" aria-labelledby="home-title">
        <Image src={siteAssets.heroLandscape} alt="Paisagem natural registrada em uma experiência Mais Trilha" fill priority sizes="100vw" className="site-home-hero-image" />
        <Image src={siteAssets.heroMobileEditorial} alt="" fill sizes="100vw" className="site-home-hero-image site-home-hero-image-mobile" />
        <div className="site-home-hero-shade" aria-hidden="true" />
        <div className="site-home-route" aria-hidden="true"><i /><i /><i /><i /></div>
        <div className="site-container site-home-hero-content">
          <div className="site-home-copy">
            <p className="site-home-kicker">NATUREZA REAL <span /> EXPERIÊNCIAS REAIS</p>
            <h1 id="home-title"><strong>Mais trilha.</strong><span>Menos <em>estresse.</em></span></h1>
            <p>Conectamos pessoas a destinos incríveis para viver experiências que realmente importam.</p>
            <div className="site-home-actions"><Link href="/agenda" className="site-button">Explorar aventuras <ArrowRight size={18} /></Link><Link href="/sobre" className="site-home-history"><CirclePlay size={21} /> Nossa história</Link></div>
            <dl className="site-home-stats" aria-label="Sobre a comunidade">
              <div><dt>Próximas</dt><dd>{loading ? "…" : `${adventures.length}`}</dd><span>aventuras</span></div>
              <div><dt>Meses</dt><dd>{loading ? "…" : `${months.length}`}</dd><span>para explorar</span></div>
              <div><dt>Em grupo</dt><dd>100%</dd><span>pessoas reais</span></div>
            </dl>
          </div>
          <aside className="site-home-featured-trip" aria-live="polite">
            {featured ? <DestinationPhoto adventure={featured} alt="" sizes="112px" /> : <Image src={siteAssets.landscape} alt="" fill sizes="112px" />}
            <div><strong>{featured ? readableTitle(featured) : "Uma aventura espera por você"}</strong><span>{featured?.distance_km ? `${featured.distance_km} km` : "Veja as próximas saídas"}</span><small><MapPin size={14} /> {featured ? placeFor(featured) : "Minas Gerais"}</small></div>
            <Link href={featured && !featured.id.startsWith("natureza-") ? `/agenda/${featured.id}` : "/agenda"} aria-label={featured ? `Ver ${featured.title}` : "Ver aventuras"}><ChevronRight size={19} /></Link>
          </aside>
        </div>
        <div className="site-home-mobile-route" aria-label="Pontos da visualização da aventura">
          <p>Visualização ilustrativa</p>
          <button type="button" className="site-home-mobile-route-card" onClick={() => setRouteStop(0)} aria-pressed={routeStop === 0}>
            {featured ? <DestinationPhoto adventure={featured} alt="" sizes="47px" width={47} height={47} /> : <Image src={siteAssets.landscape} alt="" width={47} height={47} />}
            <span><strong>{featured ? readableTitle(featured) : "Aventura em destaque"}</strong><small>{featured?.distance_km ? `${featured.distance_km} km de percurso` : "Conheça o percurso"}</small></span>
          </button>
          <svg className="site-home-mobile-route-line" viewBox="0 0 112 172" aria-hidden="true">
            <path d="M69 5 C45 25 94 46 64 70 S37 103 73 122 S91 148 61 167" pathLength="1" />
          </svg>
          {["Ponto de partida", "Ponto de interesse", "Chegada"].map((label, index) => <button type="button" key={label} className={`site-home-mobile-route-pin is-${index + 1}`} onClick={() => setRouteStop(index + 1)} aria-pressed={routeStop === index + 1}><span>{index + 1}</span><small>{routeStop === index + 1 ? label : ""}</small></button>)}
          <button type="button" className="site-home-mobile-compass-trigger" onClick={() => setCompassOpen(true)} aria-haspopup="dialog" aria-label="Explorar bússola interativa em 3D"><Compass aria-hidden="true" /><i aria-hidden="true" /><b aria-hidden="true">N</b><span className="site-home-compass-west" aria-hidden="true">O</span><span className="site-home-compass-east" aria-hidden="true">L</span><span className="site-home-compass-south" aria-hidden="true">S</span></button>
        </div>
        <div className="site-home-hero-note" aria-hidden="true">Lá fora,<br />a vida faz<br />mais sentido.<i /></div>
      </section>

      {compassOpen && <div className="site-home-compass-dialog" role="dialog" aria-modal="true" aria-label="Explorar bússola em três dimensões" onClick={() => setCompassOpen(false)}>
        <div className="site-home-compass-dialog-panel" onClick={(event) => event.stopPropagation()}>
          <div><p>ORIENTAÇÃO ILUSTRATIVA</p><strong>Bússola em 3D</strong><button type="button" onClick={() => setCompassOpen(false)}>Fechar</button></div>
          <InteractiveCompass activateOnMobile />
        </div>
      </div>}

      <section className="site-home-destinations" aria-labelledby="destinations-title"><div className="site-container">
        <div className="site-home-destination-intro"><div><p className="site-home-section-label">ESCOLHA O PRÓXIMO PASSO</p><h2 id="destinations-title"><span className="site-home-destination-title-desktop">Descubra destinos extraordinários</span><span className="site-home-destination-title-mobile">Destinos em destaque</span></h2></div><p>Trilhas, cachoeiras, montanhas e pessoas reais. Escolha seu próximo destino e viva o que realmente importa.</p><Link href="/agenda"><span className="site-home-destination-link-desktop">Ver todas as aventuras</span><span className="site-home-destination-link-mobile">Ver todos</span> <ArrowRight size={17} /></Link></div>
        <div className="site-home-destination-list" role="list" aria-label="Destinos em destaque">
          {destinations.map((adventure, index) => {
            const active = featured?.id === adventure.id || (!featured && index === activeIndex);
            return <article key={adventure.id} role="listitem" className={`site-home-destination-card ${active ? "is-active" : ""}`}>
              <DestinationPhoto adventure={adventure} alt={adventure.title} sizes="(max-width: 720px) 85vw, 286px" />
              <span className="site-home-destination-count" aria-hidden="true">{String(index + 1).padStart(2, "0")} / {String(destinations.length).padStart(2, "0")}</span>
              <button type="button" onClick={() => setActiveIndex(index)} aria-pressed={active} aria-label={`Destacar ${adventure.title}`} />
              <div><strong>{readableTitle(adventure)}</strong><span>{placeFor(adventure)}</span></div>
              <Link href={adventure.id.startsWith("natureza-") ? "/agenda" : `/agenda/${adventure.id}`} aria-label={`Ver ${adventure.title}`}><ArrowRight size={17} /></Link>
            </article>;
          })}
        </div>
        {error && <div className="site-home-data-notice" role="status"><span>{error}</span><button type="button" onClick={retry}>Tentar novamente</button></div>}
      </div></section>

      <section id="comunidade" className="site-home-community" aria-labelledby="community-title">
        <div className="site-home-compass-stage"><div className="site-home-compass-glow" aria-hidden="true" /><InteractiveCompass /></div>
        <div className="site-home-community-copy"><p className="site-home-section-label">MAIS QUE VIAGENS</p><h2 id="community-title">Uma comunidade<br />que <em>se move</em></h2><p>Acreditamos no poder da natureza de conectar pessoas, transformar perspectivas e criar histórias que ficam para sempre.</p><Link href="/sobre" className="site-home-community-cta">Fazer parte da comunidade <ArrowRight size={17} /></Link></div>
        <ul className="site-home-values"><li><Users /><div><strong>Pessoas reais</strong><span>Encontros que viram amizade.</span></div></li><li><Mountain /><div><strong>Natureza de verdade</strong><span>Destinos que inspiram.</span></div></li><li><Leaf /><div><strong>Experiências que transformam</strong><span>Mais trilha, menos rotina.</span></div></li></ul>
      </section>

      <section className="site-home-explore" aria-label="Mais histórias da comunidade"><div className="site-container site-home-explore-inner"><p className="site-home-scroll-note"><span aria-hidden="true" />Role para descobrir</p><strong aria-hidden="true">EXPLORE</strong><div className="site-home-mini-gallery">{destinations.slice(0, 5).map((adventure) => <DestinationPhoto key={`mini-${adventure.id}`} adventure={adventure} alt="" width={68} height={62} sizes="68px" />)}</div><a href={instagramUrl} target="_blank" rel="noreferrer" className="site-home-video-link"><span><CirclePlay size={28} /></span> Acompanhe<br />nossas aventuras</a></div></section>

      <form action="/agenda" className="site-home-search" aria-label="Buscar aventuras"><div className="site-container site-home-search-inner">
        <label>Destino<input type="search" name="destino" list="home-destinations" placeholder="Para onde vamos?" autoComplete="off" /></label><datalist id="home-destinations">{adventures.map((item) => <option value={item.title} key={item.id} />)}</datalist>
        <label>Mês<select name="mes" defaultValue="todos"><option value="todos">Todas as datas</option>{months.map((month) => <option value={month} key={month}>{new Date(`${month}-01T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</option>)}</select></label>
        <label>Nível<select name="nivel" defaultValue=""><option value="">Todos os níveis</option>{levels.map((level) => <option key={level} value={level}>{level === "easy" ? "Leve" : level === "hard" ? "Intensa" : level === "medium" ? "Moderada" : level}</option>)}</select></label>
        <button className="site-button" type="submit"><Search size={18} /> Buscar aventuras</button>
      </div></form>
    </main>
  );
}
