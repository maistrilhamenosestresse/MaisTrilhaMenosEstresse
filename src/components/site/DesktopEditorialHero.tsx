"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useRef, useState, type PointerEvent } from "react";
import { siteAssets } from "./site-data";

const tiles = [
  { label: "Escolha sua próxima aventura", caption: "Reserve sua vaga", href: "/agenda", image: siteAssets.destinationWaterfall },
  { label: "Nossa história", caption: "Quem somos", href: "/sobre", image: siteAssets.founder },
  { label: "Comunidade", caption: "Faça parte", href: "/cadastro", image: siteAssets.group },
  { label: "Olhares", caption: "Toda trilha deixa um olhar.", href: "/olhares", image: "https://maistrilha-menosestresse.s3.us-east-2.amazonaws.com/legacy-media/assets/olhares/capa-olhares-20261129.jpg" },
  { label: "Avaliações", caption: "Experiências de verdade", href: "/avaliacoes", image: siteAssets.community },
  { label: "Contato", caption: "Vamos conversar?", href: "/contato", image: siteAssets.destinationItacolomi },
];

export default function DesktopEditorialHero() {
  const board = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const handleMove = (event: PointerEvent<HTMLElement>) => {
    if (!board.current) return;
    const bounds = board.current.getBoundingClientRect();
    setPosition({
      x: ((event.clientX - bounds.left) / bounds.width - 0.5) * 2,
      y: ((event.clientY - bounds.top) / bounds.height - 0.5) * 2,
    });
  };
  return (
    <section className="mt-editorial" aria-label="Explore o Mais Trilha">
      <div className="mt-editorial-board" ref={board} onPointerMove={handleMove} onPointerLeave={() => setPosition({ x: 0, y: 0 })} onPointerUp={() => setPosition({ x: 0, y: 0 })} onPointerCancel={() => setPosition({ x: 0, y: 0 })}>
        <div className="mt-editorial-grid" style={{ transform: `translate3d(${-position.x * 26}px,${-position.y * 20}px,0)`, "--mt-x": `${-position.x * 26}px`, "--mt-y": `${-position.y * 20}px` } as React.CSSProperties}>
          {tiles.map((tile, index) => (
            <Link className="mt-editorial-tile" href={tile.href} key={tile.label} aria-label={`Acessar ${tile.label}`}>
              <Image src={tile.image} alt="" fill priority={index < 4} sizes="(min-width: 768px) 24vw, 46vw" />
              <span className="mt-editorial-tile-label"><small>{tile.caption}</small><strong>{tile.label}</strong><ArrowUpRight size={21} aria-hidden="true" /></span>
            </Link>
          ))}
        </div>
        <div className="mt-editorial-title" aria-hidden="true"><span>MAIS TRILHA</span><span>MENOS <em>ESTRESSE.</em></span></div>
        <p className="mt-editorial-helper">Escolha uma imagem e descubra seu próximo caminho <ArrowUpRight size={15} aria-hidden="true" /></p>
      </div>
    </section>
  );
}
