/* Mais Trilha Menos Estresse — ensaio cinematográfico: Wellington Ferreira de Oliveira. */
"use client";

import Link from "next/link";
import { motion, useScroll, useTransform } from "framer-motion";
import { ArrowLeft, ArrowRight, Camera, Heart, Play } from "lucide-react";

const chapters = [
  { image: "https://maistrilha-menosestresse.s3.us-east-2.amazonaws.com/legacy-media/FotosEvideos/OLHARES/IMG_8892.JPG", eyebrow: "CORAGEM", title: "A força que nos faz dar o próximo passo, mesmo quando o cansaço bate.", copy: "" },
  { image: "https://maistrilha-menosestresse.s3.us-east-2.amazonaws.com/legacy-media/FotosEvideos/OLHARES/IMG_8889.JPG", eyebrow: "ENCONTRO", title: "A alegria de chegar ao topo e saber que não estamos sozinhos.", copy: "" },
  { image: "https://maistrilha-menosestresse.s3.us-east-2.amazonaws.com/legacy-media/FotosEvideos/OLHARES/SCRL_0007.jpg", eyebrow: "PRESENÇA", title: "A paz que só se encontra depois de vencer uma montanha.", copy: "" },
  { image: "https://maistrilha-menosestresse.s3.us-east-2.amazonaws.com/legacy-media/FotosEvideos/OLHARES/IMG_8892%20-%20Copia.JPG", eyebrow: "MEMÓRIA", title: "Os encontros reais que a natureza nos proporciona.", copy: "" },
];

export default function OlharesPage() {
  const { scrollYProgress } = useScroll();
  const heroY = useTransform(scrollYProgress, [0, .28], [0, 120]);
  const heroOpacity = useTransform(scrollYProgress, [0, .2], [1, 0]);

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
        <a href="#primeiro-olhar"><Play /> Assistir à história</a>
      </motion.div>
      <div className="olhares-frame-count" aria-hidden="true"><b>01</b><i /><span>05</span></div>
    </section>

    <section className="olhares-gaze-mosaic" aria-label="Olhares de pessoas que vivem as trilhas">
      <div className="olhares-gaze-glow" aria-hidden="true" />
      {chapters.map((chapter, index) => <motion.figure key={`gaze-${chapter.image}`} initial={{ opacity: 0, scaleX: .82 }} whileInView={{ opacity: 1, scaleX: 1 }} viewport={{ once: true, amount: .35 }} transition={{ duration: 1.05, delay: index * .12, ease: [.16, 1, .3, 1] }}>
        <img src={chapter.image} alt="Olhar registrado durante uma experiência Mais Trilha" loading="lazy" />
      </motion.figure>)}
      <i className="olhares-gaze-spark spark-one" aria-hidden="true" /><i className="olhares-gaze-spark spark-two" aria-hidden="true" /><i className="olhares-gaze-spark spark-three" aria-hidden="true" />
    </section>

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
