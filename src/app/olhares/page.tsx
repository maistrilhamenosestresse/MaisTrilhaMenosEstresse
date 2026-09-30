/* Mais Trilha Menos Estresse — ensaio cinematográfico: Wellington Ferreira de Oliveira. */
"use client";

import Link from "next/link";
import { motion, useScroll, useTransform } from "framer-motion";
import { ArrowLeft, ArrowRight, Camera, Heart, Play } from "lucide-react";

const chapters = [
  { image: "https://maistrilha-menosestresse.s3.us-east-2.amazonaws.com/legacy-media/FotosEvideos/OLHARES/IMG_8892.JPG", eyebrow: "CORAGEM", title: "O passo que vem depois do cansaço.", copy: "Há um instante em que a subida deixa de ser distância e se transforma em descoberta." },
  { image: "https://maistrilha-menosestresse.s3.us-east-2.amazonaws.com/legacy-media/FotosEvideos/OLHARES/IMG_8889.JPG", eyebrow: "ENCONTRO", title: "Chegar junto muda a paisagem.", copy: "No alto, a melhor vista ainda é perceber que ninguém precisou caminhar sozinho." },
  { image: "https://maistrilha-menosestresse.s3.us-east-2.amazonaws.com/legacy-media/FotosEvideos/OLHARES/SCRL_0007.jpg", eyebrow: "PRESENÇA", title: "O silêncio também conta histórias.", copy: "A natureza desacelera o mundo e devolve espaço para aquilo que realmente importa." },
  { image: "https://maistrilha-menosestresse.s3.us-east-2.amazonaws.com/legacy-media/FotosEvideos/OLHARES/IMG_8892%20-%20Copia.JPG", eyebrow: "MEMÓRIA", title: "A trilha termina. O olhar permanece.", copy: "Cada fotografia guarda o que os quilômetros não conseguem medir: afeto, superação e pertencimento." },
];

export default function OlharesPage() {
  const { scrollYProgress } = useScroll();
  const heroY = useTransform(scrollYProgress, [0, .28], [0, 120]);
  const heroOpacity = useTransform(scrollYProgress, [0, .2], [1, 0]);

  return <main className="olhares-cinema">
    <Link href="/" className="olhares-back"><ArrowLeft /> Voltar ao início</Link>

    <section className="olhares-hero">
      <motion.div className="olhares-hero-image" style={{ y: heroY }} aria-hidden="true" />
      <div className="olhares-hero-shade" />
      <motion.div className="olhares-hero-copy" style={{ opacity: heroOpacity }} initial={{ opacity: 0, y: 35 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1.15, ease: [.16, 1, .3, 1] }}>
        <p><Camera /> UM FILME FEITO DE GENTE REAL</p>
        <h1>Olhares<br /><em>da trilha.</em></h1>
        <span>Uma homenagem a quem transforma caminho em memória.</span>
        <a href="#primeiro-olhar"><Play /> Assistir à história</a>
      </motion.div>
      <div className="olhares-frame-count" aria-hidden="true"><b>01</b><i /><span>05</span></div>
    </section>

    <section className="olhares-prologue" id="primeiro-olhar">
      <p>ANTES DA PAISAGEM, EXISTE QUEM OLHA.</p>
      <h2>Não fotografamos apenas lugares.<br />Fotografamos o que eles despertam.</h2>
    </section>

    <section className="olhares-chapters" aria-label="Histórias em fotografias">
      {chapters.map((chapter, index) => <motion.article key={chapter.image} className="olhares-chapter" initial={{ opacity: 0, y: 70 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .22 }} transition={{ duration: .9, ease: [.16, 1, .3, 1] }}>
        <div className="olhares-photo"><img src={chapter.image} alt={`${chapter.eyebrow}: registro real em uma trilha Mais Trilha`} loading={index === 0 ? "eager" : "lazy"} /><span aria-hidden="true">{String(index + 2).padStart(2, "0")}</span></div>
        <div className="olhares-chapter-copy"><small>{chapter.eyebrow}</small><h2>{chapter.title}</h2><p>{chapter.copy}</p><i /></div>
      </motion.article>)}
    </section>

    <section className="olhares-finale">
      <motion.div initial={{ opacity: 0, scale: .94 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ duration: 1 }}>
        <Heart />
        <p>ÚLTIMO QUADRO. PRIMEIRO PASSO.</p>
        <h2>A próxima história<br />pode ter o seu olhar.</h2>
        <Link href="/agenda">Encontrar minha aventura <ArrowRight /></Link>
      </motion.div>
    </section>
  </main>;
}
