"use client";
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { AtSign, MessageCircle } from 'lucide-react';
import { instagramUrl, siteAssets, siteLinks, whatsappUrl } from './site-data';

export function CookieSettingsButton({ className = '' }: { className?: string }) {
  return <button type="button" className={className} onClick={() => window.dispatchEvent(new Event('mt:open-cookie-settings'))}>Preferências de cookies</button>;
}
export default function SiteFooter() {
  const pathname = usePathname();
  const publicPage = siteLinks.some(({ href }) => pathname === href) || pathname.startsWith('/agenda/') || ['/carrinho', '/checkout', '/termos-de-uso', '/politica-de-cookies'].includes(pathname);
  if (!publicPage) return null;
  return <footer className="site-footer"><div className="site-container">
    <div className="site-footer-top">
      <div className="site-footer-brand"><Link href="/" className="site-brand"><Image src={siteAssets.logo} alt="" width={48} height={48} className="site-logo" unoptimized /><span>MAIS TRILHA<small>MENOS ESTRESSE</small></span></Link><p>Trilhas de hoje.<br />Pessoas melhores amanhã.<i /></p></div>
      <nav aria-label="Rodapé">{siteLinks.map(({ href, label }) => <Link key={href} href={href}>{label}</Link>)}<Link href="/equipe/nivia-maria">Nívea Maria — guia e fundadora</Link></nav>
      <div className="site-social"><a href={instagramUrl} target="_blank" rel="noreferrer" aria-label="Instagram"><AtSign size={22} /></a><a href={whatsappUrl} target="_blank" rel="noreferrer" aria-label="WhatsApp"><MessageCircle size={22} /></a></div>
      <p className="site-footer-motto" aria-hidden="true">Viva<br />mais<br />lá fora.<i /></p>
    </div>
    <div className="site-footer-bottom"><p>© {new Date().getFullYear()} Mais Trilha Menos Estresse</p><Link href="/termos-de-uso">Termos, privacidade e cancelamento</Link><Link href="/politica-de-cookies">Política de cookies</Link><CookieSettingsButton /></div>
  </div></footer>;
}
