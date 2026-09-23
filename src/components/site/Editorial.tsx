import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { siteAssets } from './site-data';

export function PhotoStack({ landscapeOnly = false }: { landscapeOnly?: boolean }) {
  const pictures = landscapeOnly ? [siteAssets.heroLandscape, siteAssets.story, siteAssets.community] : [siteAssets.group, siteAssets.story, siteAssets.community];
  return <div className="site-photo-stack" aria-label="Memórias das nossas aventuras">{pictures.map((src, i) => <figure key={i}><Image src={src} alt={landscapeOnly ? 'Paisagem ilustrativa da experiência ao ar livre' : 'Foto da comunidade Mais Trilha'} fill sizes="(max-width: 768px) 65vw, 350px" /><figcaption>{['Lá fora, a vida acontece.', 'Caminhos para lembrar.', 'Boas histórias ficam.'][i]}</figcaption></figure>)}</div>;
}
export function AdventureInvitation({ title = 'Sua próxima história pode começar aqui.' }: { title?: string }) {
  return <section className="site-invitation"><Image src={siteAssets.heroLandscape} alt="" fill sizes="100vw" className="object-cover" /><div className="site-container"><p className="site-eyebrow">Mais natureza. Mais histórias.</p><h2>{title}</h2><Link href="/agenda" className="site-button">Conhecer as aventuras <ArrowRight size={18} /></Link></div><p className="site-invitation-note" aria-hidden="true">Lá fora,<br />a vida faz<br />mais sentido.<i /></p></section>;
}
