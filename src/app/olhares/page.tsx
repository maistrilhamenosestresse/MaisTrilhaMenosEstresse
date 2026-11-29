/* Mais Trilha Menos Estresse — ensaio cinematográfico: Wellington Ferreira de Oliveira. */
"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useScroll, useTransform } from "framer-motion";
import { ArrowLeft, ArrowRight, Camera, Heart, Play, Volume2, VolumeX, X } from "lucide-react";

const chapters = [
  { image: "https://maistrilha-menosestresse.s3.us-east-2.amazonaws.com/legacy-media/FotosEvideos/OLHARES/IMG_8892.JPG", eyebrow: "CORAGEM", title: "A força que nos faz dar o próximo passo, mesmo quando o cansaço bate.", copy: "" },
  { image: "https://maistrilha-menosestresse.s3.us-east-2.amazonaws.com/legacy-media/FotosEvideos/OLHARES/IMG_8889.JPG", eyebrow: "ENCONTRO", title: "A alegria de chegar ao topo e saber que não estamos sozinhos.", copy: "" },
  { image: "https://maistrilha-menosestresse.s3.us-east-2.amazonaws.com/legacy-media/FotosEvideos/OLHARES/SCRL_0007.jpg", eyebrow: "PRESENÇA", title: "A paz que só se encontra depois de vencer uma montanha.", copy: "" },
  { image: "https://maistrilha-menosestresse.s3.us-east-2.amazonaws.com/legacy-media/FotosEvideos/OLHARES/IMG_8892%20-%20Copia.JPG", eyebrow: "MEMÓRIA", title: "Os encontros reais que a natureza nos proporciona.", copy: "" },
];

const filmPhrases = [
  "Há histórias que começam antes do primeiro passo.",
  "A força aparece quando escolhemos continuar.",
  "No caminho, desconhecidos se tornam companhia.",
  "A natureza nos lembra de estar presentes.",
  "E cada chegada se transforma em memória.",
];

export default function OlharesPage() {
  const [filmOpen, setFilmOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [phrase, setPhrase] = useState(0);
  const [needsPlay, setNeedsPlay] = useState(false);
  const [filmError, setFilmError] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const { scrollYProgress } = useScroll();
  const heroY = useTransform(scrollYProgress, [0, .28], [0, 120]);
  const heroOpacity = useTransform(scrollYProgress, [0, .2], [1, 0]);

  useEffect(() => {
    document.body.style.overflow = filmOpen ? "hidden" : "";
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setFilmOpen(false); };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [filmOpen]);

  useEffect(() => {
    if (!filmOpen) return;
    const video = videoRef.current;
    if (!video) return;
    let active = true;
    video.play().catch(() => { if (active) setNeedsPlay(true); });
    return () => { active = false; video.pause(); };
  }, [filmOpen]);

  function resumeFilm() {
    const video = videoRef.current;
    if (!video) return;
    if (filmError) { setFilmError(false); video.load(); }
    video.play().then(() => setNeedsPlay(false)).catch(() => setNeedsPlay(true));
  }

  function updateFilmPhrase() {
    const video = videoRef.current;
    if (!video?.duration) return;
    setPhrase(Math.min(filmPhrases.length - 1, Math.floor((video.currentTime / video.duration) * filmPhrases.length)));
  }

  return <main className="olhares-cinema">
    <div className="olhares-opening" aria-hidden="true"><span>MAIS TRILHA APRESENTA</span></div>
    <Link href="/" className="olhares-back"><ArrowLeft /> Voltar ao início</Link>

    <section className="olhares-hero">
      <motion.div className="olhares-hero-image" style={{ y: heroY }} aria-hidden="true" />
      <div className="olhares-hero-shade" />
      <motion.div className="olhares-hero-copy" style={{ opacity: heroOpacity }} initial={{ opacity: 0, y: 35 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1.15, ease: [.16, 1, .3, 1] }}>
        <p><Camera /> UM FILME FEITO DE GENTE REAL</p>
        <h1>A vocês,<br /><em>que trilham.</em></h1>
        <span>Nenhuma paisagem seria a mesma sem o olhar de quem a contempla. Esta é uma homenagem profunda àqueles que entregam seus passos, suas risadas e seus olhares para construir o que chamamos de Mais Trilha.</span>
        <button type="button" className="olhares-watch" onClick={() => { setPhrase(0); setNeedsPlay(false); setFilmError(false); setFilmOpen(true); }}><Play /> Assistir à história</button>
      </motion.div>
      <div className="olhares-frame-count" aria-hidden="true"><b>01</b><i /><span>05</span></div>
    </section>

    <AnimatePresence>
      {filmOpen && <motion.div className="olhares-film" role="dialog" aria-modal="true" aria-label="Filme Mais Trilha" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .55 }}>
        <motion.div className="olhares-film-curtain olhares-film-curtain-top" initial={{ y: 0 }} animate={{ y: "-102%" }} transition={{ duration: 1.15, delay: .65, ease: [.76, 0, .24, 1] }} />
        <motion.div className="olhares-film-curtain olhares-film-curtain-bottom" initial={{ y: 0 }} animate={{ y: "102%" }} transition={{ duration: 1.15, delay: .65, ease: [.76, 0, .24, 1] }} />
        <motion.p className="olhares-film-presents" initial={{ opacity: 0, letterSpacing: ".6em" }} animate={{ opacity: [0, 1, 1, 0], letterSpacing: ".32em" }} transition={{ duration: 1.7, times: [0, .2, .65, 1] }}>MAIS TRILHA APRESENTA</motion.p>
        <video ref={videoRef} className="olhares-film-video" src="https://maistrilha-menosestresse.s3.us-east-2.amazonaws.com/legacy-media/assets/olhares/filme-2026-09-30.mp4" autoPlay playsInline preload="metadata" muted={muted} onPlaying={() => { setNeedsPlay(false); setFilmError(false); }} onError={() => { setFilmError(true); setNeedsPlay(true); }} onTimeUpdate={updateFilmPhrase} onEnded={() => setFilmOpen(false)} />
        {(needsPlay || filmError) && <div role="status" style={{ position: "absolute", inset: 0, zIndex: 30, display: "grid", placeItems: "center", pointerEvents: "none" }}>
          <button type="button" className="olhares-watch" style={{ pointerEvents: "auto", background: "#0b1c2b", color: "#fff", border: "1px solid #ff995c", borderRadius: 999, padding: "14px 22px" }} onClick={resumeFilm}><Play /> {filmError ? "Tentar reproduzir novamente" : "Reproduzir filme"}</button>
        </div>}
        <div className="olhares-film-vignette" />
        <div className="olhares-film-grain" aria-hidden="true" />
        <AnimatePresence mode="wait">
          <motion.div key={phrase} className="olhares-film-phrase" initial={{ opacity: 0, y: 24, filter: "blur(8px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0, y: -18, filter: "blur(6px)" }} transition={{ duration: .85, ease: [.16, 1, .3, 1] }}>
            <small>{String(phrase + 1).padStart(2, "0")} / {String(filmPhrases.length).padStart(2, "0")}</small>
            <strong>{filmPhrases[phrase]}</strong><i />
          </motion.div>
        </AnimatePresence>
        <div className="olhares-film-brand"><span>MAIS TRILHA</span><small>MENOS ESTRESSE</small></div>
        <div className="olhares-film-actions">
          <button type="button" onClick={() => setMuted(value => !value)} aria-label={muted ? "Ativar som" : "Silenciar vídeo"}>{muted ? <VolumeX /> : <Volume2 />}</button>
          <button type="button" onClick={() => setFilmOpen(false)} aria-label="Fechar filme"><X /></button>
        </div>
      </motion.div>}
    </AnimatePresence>

    <section className="olhares-prologue" id="primeiro-olhar">
      <p>HISTÓRIAS ESCRITAS EM CADA PASSO</p>
      <h2>Cada trilha é feita de paisagens.<br />Mas são as pessoas que dão sentido a elas.</h2>
    </section>

    <section className="olhares-chapters" aria-label="Histórias em fotografias">
      {chapters.map((chapter, index) => <motion.article key={chapter.image} className="olhares-chapter" initial={{ opacity: 0, y: 70 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .22 }} transition={{ duration: .9, ease: [.16, 1, .3, 1] }}>
        <div className="olhares-photo"><img src={chapter.image} alt={`${chapter.eyebrow}: registro real em uma trilha Mais Trilha`} loading={index === 0 ? "eager" : "lazy"} /><span aria-hidden="true">{String(index + 2).padStart(2, "0")}</span></div>
        <div className="olhares-chapter-copy"><small>{chapter.eyebrow}</small><h2>{chapter.title}</h2>{chapter.copy && <p>{chapter.copy}</p>}<i /></div>
      </motion.article>)}
    </section>

    <section className="olhares-finale">
      <motion.div initial={{ opacity: 0, scale: .94 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ duration: 1 }}>
        <Heart />
        <p>CADA TRILHA É ESCRITA PELOS SEUS PASSOS</p>
        <h2>Nosso mais profundo<br />obrigado.</h2>
        <Link href="/">Voltar para a página inicial <ArrowRight /></Link>
      </motion.div>
    </section>
  </main>;
}
