"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AtSign, ChevronDown, Mail, MessageCircle } from "lucide-react";
import { instagramUrl, siteAssets, whatsappUrl } from "@/components/site/site-data";

const questions = [
  ["Posso ir na minha primeira trilha?", "Sim. Cada aventura informa o nível e os requisitos. Se estiver em dúvida, fale com a equipe antes de reservar para escolher uma experiência adequada ao seu momento."],
  ["Quais são os pontos de embarque?", "Os pontos e horários de encontro são publicados na página de cada aventura. Eles podem variar conforme o roteiro e a logística do grupo."],
  ["O que preciso levar?", "A lista de itens e orientações aparece nos detalhes da aventura. Leve sempre água, documentos e os equipamentos indicados para aquele percurso."],
  ["Como funciona o cancelamento?", "As condições aplicáveis ficam nos detalhes da aventura e nos Termos, privacidade e cancelamento. Em caso de dúvida, a equipe pode orientar antes da compra."],
] as const;

export default function ContatoPage() {
  const [open, setOpen] = useState<number | null>(0);
  return <main className="site-page site-contact">
    <section className="site-contact-stage">
      <Image src={siteAssets.heroLandscape} alt="Montanhas acima das nuvens ao amanhecer" fill priority sizes="100vw" />
      <div className="site-container site-contact-hero">
      <div className="site-contact-copy">
        <p className="site-eyebrow">Atendimento humano</p>
        <h1>Vamos planejar<br />sua próxima<br /><span>aventura?</span></h1>
        <p className="site-description">Tire suas dúvidas e encontre a trilha que combina com você.</p>
        <div className="site-contact-channels">
          <a href={`${whatsappUrl}?text=${encodeURIComponent("Olá! Preciso de ajuda com uma aventura.")}`} target="_blank" rel="noreferrer"><MessageCircle size={30} /><span><strong>Fale com a Nívea</strong><small>Tire suas dúvidas, receba orientações e encontre a trilha ideal para você.</small><b>Abrir WhatsApp</b></span></a>
          <a href={instagramUrl} target="_blank" rel="noreferrer"><AtSign size={30} /><span><strong>Acompanhe nossas aventuras</strong><small>@maistrilhamenosestresse · fotos, bastidores e inspiração para sua próxima trilha.</small><b>Ver Instagram</b></span></a>
          <a className="site-contact-email" href="mailto:maistrilhamenosestresse@gmail.com"><Mail size={21} /><span><strong>E-mail</strong><small>maistrilhamenosestresse@gmail.com</small></span></a>
        </div>
        <p className="site-contact-note" aria-hidden="true">Mais natureza<br />para dias melhores<i /></p>
      </div>
      <aside className="site-compass-poster site-contact-editorial" aria-label="Paisagem de montanha">
        <Image src={siteAssets.destinationItacolomi} alt="Montanhas iluminadas pelo nascer do sol" fill sizes="(max-width: 767px) 100vw, 48vw" />
        <div className="site-contact-editorial-route" aria-hidden="true"><span>01</span><i /><span>02</span><i /><span>03</span></div>
        <p>Natureza conecta.<br /><strong>Equilibra. Transforma.</strong></p>
      </aside>
      </div>
    </section>
    <section className="site-faq-stage"><div className="site-container site-section site-faq" aria-labelledby="faq-title">
      <p className="site-eyebrow">Dúvidas frequentes</p><h2 id="faq-title">Antes de colocar o pé na trilha</h2>
      <div>{questions.map(([question, answer], index) => <article key={question}>
        <button type="button" aria-expanded={open === index} onClick={() => setOpen(open === index ? null : index)}><span>{question}</span><ChevronDown size={20} /></button>
        {open === index && <p>{answer}</p>}
      </article>)}</div>
      <Link className="site-button-secondary" href="/agenda">Conhecer as aventuras</Link>
    </div></section>
  </main>;
}
