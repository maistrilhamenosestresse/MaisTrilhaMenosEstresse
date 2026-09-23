"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { Calendar, ChevronLeft, ChevronRight, Clock3, MapPin, Mountain, Navigation, X } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useCartStore } from "@/store/cartStore";
import { currency, siteAssets } from "@/components/site/site-data";
import AdventureMap3D from "@/components/site/AdventureMap3D";

type Tab = "roteiro" | "embarque" | "galeria";

export default function AgendaDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [agenda, setAgenda] = useState<any>(null);
  const [paidCount, setPaidCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [maintenance, setMaintenance] = useState(false);
  const [tab, setTab] = useState<Tab>("roteiro");
  const [imageIndex, setImageIndex] = useState(0);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [quantity, setQuantity] = useState(1);
  const buying = useRef(false);
  const agendaMapId = agenda ? String(agenda.id) : "";
  const agendaMapTitle = agenda ? String(agenda.title) : "";
  const mapAdventures = useMemo(() => agendaMapId ? [{ id: agendaMapId, title: agendaMapTitle }] : [], [agendaMapId, agendaMapTitle]);

  useEffect(() => {
    let active = true;
    async function load() {
      const [{ data: settings }, { data, error }] = await Promise.all([
        supabase.from("settings").select("maintenance_mode").single(),
        supabase.from("agendas").select("*").eq("id", id).single(),
      ]);
      if (!active) return;
      if (settings?.maintenance_mode) { setMaintenance(true); setLoading(false); return; }
      if (!error && data) {
        setAgenda(data);
        setImageIndex(Array.isArray(data.images) && data.images.length > 1 ? 1 : 0);
        const availability = await fetch(`/api/agendas/${data.id}/availability`, { cache: "no-store" });
        if (availability.ok && active) setPaidCount((await availability.json()).reserved || 0);
        try {
          const viewKey = `viewed_agenda_${data.id}`;
          if (!localStorage.getItem(viewKey)) {
            await fetch(`/api/agendas/${data.id}/availability`, { method: "POST" });
            localStorage.setItem(viewKey, "true");
          }
        } catch { /* Contagem de interesse não impede a reserva. */ }
      }
      if (active) setLoading(false);
    }
    load();
    return () => { active = false; };
  }, [id]);

  if (loading) return <main className="site-page site-state"><p>Carregando aventura...</p></main>;
  if (maintenance) return <main className="site-page site-state"><h1>Voltamos em instantes.</h1><p>Estamos fazendo uma atualização rápida no sistema.</p></main>;
  if (!agenda) return <main className="site-page site-state"><h1>Aventura não encontrada.</h1><button className="site-button" onClick={() => router.push("/agenda")}>Ver agenda</button></main>;

  const images: string[] = Array.isArray(agenda.images) && agenda.images.length ? agenda.images : [siteAssets.heroLandscape];
  const coverIndex = images.length > 1 ? 1 : 0;
  const maxCapacity = Number(agenda.max_capacity || 15);
  const remaining = Math.max(0, maxCapacity - paidCount);
  const soldOut = remaining === 0;
  const date = new Date(`${agenda.date.slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });
  const difficulty = agenda.difficulty === "easy" ? "Fácil" : agenda.difficulty === "hard" ? "Difícil" : agenda.difficulty ? "Moderada" : null;
  const buy = () => {
    if (soldOut || buying.current) return;
    buying.current = true;
    useCartStore.getState().addItem({
      agendaId: agenda.id, title: agenda.title, price: Number(agenda.price), date, imageUrl: images[coverIndex],
      quantity, dependents: [], availableSpots: remaining,
      acceptedPaymentMethods: Array.isArray(agenda.accepted_payment_methods) && agenda.accepted_payment_methods.length ? agenda.accepted_payment_methods : ["PIX"],
      taxa_gratis: Boolean(agenda.taxa_gratis),
    });
    router.push("/carrinho");
  };
  const changeImage = (direction: number) => setImageIndex((index) => (index + direction + images.length) % images.length);

  return <main className="site-page site-detail">
    <section className="site-container site-detail-top">
      <button className="site-back" onClick={() => router.push("/agenda")}><ChevronLeft size={19} /> Aventuras</button>
      <header className="site-detail-heading"><p>Início / Aventuras / {agenda.title}</p><h1>{agenda.title}</h1><span>{agenda.description ? String(agenda.description).split('\n')[0] : 'Natureza, movimento e novas histórias.'}</span></header>
      <div className="site-detail-primary">
        <div className="site-detail-gallery">
          <div className="site-detail-main-image"><Image src={images[imageIndex]} alt={agenda.title} fill priority sizes="(max-width: 900px) 100vw, 58vw" /></div>
          <div className="site-detail-thumbnails">{images.slice(0, 4).map((source, index) => <button key={source} onClick={() => setImageIndex(index)} aria-label={`Ver foto ${index + 1}`} aria-pressed={imageIndex === index}><Image src={source} alt="" fill sizes="160px" /></button>)}</div>
          {images.length > 1 && <div className="site-gallery-controls"><button onClick={() => changeImage(-1)} aria-label="Foto anterior"><ChevronLeft /></button><button onClick={() => changeImage(1)} aria-label="Próxima foto"><ChevronRight /></button></div>}
        </div>
        <aside className="site-booking-panel">
          <div className="site-booking-date"><Calendar size={20} /><strong>{date}</strong></div>
          <h2>{currency(Number(agenda.price))}<small>por pessoa</small></h2>
          <dl className="site-booking-data"><div><dt>Embarque</dt><dd>{agenda.meeting_point || "Confirmado pela equipe"}</dd></div></dl>
          {!soldOut && <div className="site-booking-quantity"><span>Participantes</span><div><button type="button" disabled={quantity <= 1} onClick={() => setQuantity((value) => Math.max(1, value - 1))} aria-label="Diminuir participantes">−</button><strong>{quantity}</strong><button type="button" disabled={quantity >= remaining} onClick={() => setQuantity((value) => Math.min(remaining, value + 1))} aria-label="Aumentar participantes">+</button></div></div>}
          <p>{soldOut ? "Esta aventura está com as vagas preenchidas." : `${remaining} ${remaining === 1 ? "vaga disponível" : "vagas disponíveis"}.`}</p>
          <p className="site-booking-total"><span>Total</span><strong>{currency(Number(agenda.price) * quantity)}</strong></p>
          <button className="site-button" disabled={soldOut} onClick={buy}>{soldOut ? "Vagas esgotadas" : "Adicionar ao carrinho"}</button>
          <a href={`https://wa.me/5531998793939?text=${encodeURIComponent(`Olá! Tenho uma dúvida sobre ${agenda.title}.`)}`} target="_blank" rel="noreferrer">Tirar uma dúvida</a>
          <small>Valores e vagas são conferidos novamente no checkout.</small>
        </aside>
      </div>
      <div className="site-detail-facts"><span><Calendar size={17} />{date}</span>{agenda.duration_hours && <span><Clock3 size={17} />{agenda.duration_hours} horas</span>}{agenda.distance_km && <span><Navigation size={17} />{agenda.distance_km} km</span>}{difficulty && <span><Mountain size={17} />{difficulty}</span>}</div>
      <AdventureMap3D adventures={mapAdventures} />
      <div className="site-detail-grid">
        <article className="site-detail-content">
          <div className="site-detail-tabs" role="tablist">{(["roteiro", "embarque", "galeria"] as Tab[]).map((item) => <button role="tab" key={item} aria-selected={tab === item} onClick={() => setTab(item)}>{item === "roteiro" ? "Sobre a aventura" : item === "embarque" ? "Embarque" : "Fotos e vídeo"}</button>)}</div>
          {tab === "roteiro" && <div className="site-detail-copy"><h2>O que você vai viver</h2><p>{agenda.description || "Os detalhes desta aventura serão compartilhados pela equipe."}</p>{agenda.requirements && <><h2>O que levar</h2><p>{agenda.requirements}</p></>}</div>}
          {tab === "embarque" && <div className="site-detail-copy"><h2>Ponto de encontro</h2><p><MapPin size={19} /> {agenda.meeting_point || "O ponto de encontro será confirmado pela equipe."}</p><p className="site-muted">Confira horário, documentos e orientações finais antes de sair de casa.</p></div>}
          {tab === "galeria" && <div className="site-detail-media">{agenda.video_url && <video controls preload="metadata" src={agenda.video_url}><track kind="captions" /></video>}<div>{images.map((source, index) => <button key={`${source}-${index}`} onClick={() => setLightbox(index)}><Image src={source} alt={`Foto da aventura ${index + 1}`} fill sizes="(max-width: 700px) 45vw, 250px" /></button>)}</div></div>}
        </article>
      </div>
    </section>
    {lightbox !== null && <div className="site-lightbox" role="dialog" aria-modal="true" aria-label="Foto ampliada" onClick={() => setLightbox(null)}><button aria-label="Fechar" onClick={() => setLightbox(null)}><X /></button><Image src={images[lightbox]} alt={`Foto da aventura ${lightbox + 1}`} fill sizes="100vw" onClick={(event) => event.stopPropagation()} /></div>}
  </main>;
}
