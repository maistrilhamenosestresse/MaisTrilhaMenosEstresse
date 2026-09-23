/* Mais Trilha Menos Estresse — Wellington Ferreira de Oliveira. */
"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Menu, X, ShoppingCart, ArrowLeft, ArrowRight, Search, Compass, Heart, House, UserRound, Users } from "lucide-react";
import { useCartStore } from "@/store/cartStore";
import { siteLinks, siteAssets } from "@/components/site/site-data";

export function Navigation() {
  const pathname = usePathname();
  const items = useCartStore((state) => state.items);
  const [mounted, setMounted] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  useEffect(() => {
    if (!open) return;
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = original; };
  }, [open]);
  useEffect(() => {
    const updateHeader = () => setScrolled(window.scrollY > 16);
    updateHeader();
    window.addEventListener('scroll', updateHeader, { passive: true });
    return () => window.removeEventListener('scroll', updateHeader);
  }, []);
  function closeMenu() {
    dialog.current?.close();
    setOpen(false);
    trigger.current?.focus();
  }
  const hidden = pathname.startsWith('/admin') || pathname === '/album/dashboard' ||
    ['/cadastro', '/cupom', '/contratos', '/inea', '/termo/'].some((route) => pathname.startsWith(route));
  if (hidden) return null;
  const isHome = pathname === '/';
  const desktopLinks = isHome
    ? [siteLinks[0], siteLinks[1], siteLinks[2], siteLinks[3], { href: '/#comunidade', label: 'Comunidade' }, siteLinks[4]]
    : siteLinks;
  const menuLinks = [siteLinks[0], siteLinks[1], siteLinks[2], siteLinks[3], { href: '/#comunidade', label: 'Comunidade' }, siteLinks[4], siteLinks[5]];
  const quantity = mounted ? items.reduce((sum, item) => sum + item.quantity, 0) : 0;
  const showMobileTabbar = !isHome && !['/carrinho', '/checkout', '/login', '/sucesso'].some((route) => pathname === route || pathname.startsWith(`${route}/`));
  const tabIsActive = (href: string) => href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
  return <>
    <header className={`site-header ${isHome ? 'site-header-home' : ''} ${isHome && scrolled ? 'is-scrolled' : ''}`}>
      <div className="site-container site-header-inner">
        <Link href="/" className="site-brand" aria-label="Mais Trilha Menos Estresse — início">
          <Image src={siteAssets.logo} alt="" width={52} height={52} className="site-logo" priority />
          <span>MAIS TRILHA<small>MENOS ESTRESSE</small></span>
        </Link>
        {pathname === '/checkout' ? <Link href="/carrinho" className="site-checkout-back"><ArrowLeft size={18} /> Voltar ao carrinho</Link> : <>
          <nav className="site-desktop-nav" aria-label="Principal">
            {desktopLinks.map(({ href, label }) => <Link key={href} href={href} aria-current={(href === '/' ? pathname === href : pathname.startsWith(href)) ? 'page' : undefined}>{label}</Link>)}
          </nav>
          <div className="site-header-actions">
            {isHome ? <>
              <Link href="/agenda" className="site-icon-button site-home-header-search" aria-label="Buscar aventuras"><Search size={20} /></Link>
              <Link href="/#comunidade" className="site-home-header-join">Fazer parte <ArrowRight size={17} /></Link>
            </> : <Link href="/carrinho" className="site-icon-button" aria-label={`Carrinho, ${quantity} vagas selecionadas`}><ShoppingCart size={23} />{quantity > 0 && <span className="site-cart-count">{quantity}</span>}</Link>}
            <button ref={trigger} className="site-icon-button site-menu-toggle" aria-label="Abrir menu" aria-expanded={open} aria-controls="site-mobile-menu" onClick={() => { dialog.current?.showModal(); setOpen(true); }}><Menu /></button>
          </div>
          <div className="site-header-motto" aria-hidden="true"><span>Natureza<br />também é<br />terapia</span><i /></div>
        </>}
      </div>
    </header>
    <dialog ref={dialog} id="site-mobile-menu" className="site-mobile-menu" aria-label="Menu principal" onCancel={closeMenu} onClose={() => setOpen(false)} onClick={(event) => { if (event.target === dialog.current) closeMenu(); }}>
      <div className="site-mobile-menu-top"><span>Explore seu próximo destino</span><button className="site-icon-button" aria-label="Fechar menu" onClick={closeMenu}><X /></button></div>
      <nav aria-label="Principal no celular">{menuLinks.map(({ href, label }) => <Link key={href} href={href} onClick={closeMenu} aria-current={pathname === href ? 'page' : undefined}>{label}</Link>)}</nav>
      <Link href={isHome ? '/#comunidade' : '/agenda'} className="site-button" onClick={closeMenu}>Fazer parte <ArrowRight size={18} /></Link>
    </dialog>
    {showMobileTabbar && <nav className="site-mobile-tabbar" aria-label="Navegação rápida">
      <Link href="/" aria-current={tabIsActive('/') ? 'page' : undefined}><House /><span>Início</span><i /></Link>
      <Link href="/agenda" aria-current={tabIsActive('/agenda') ? 'page' : undefined}><Compass /><span>Aventuras</span><i /></Link>
      <Link href="/#comunidade"><Users /><span>Comunidade</span><i /></Link>
      <Link href="/login?next=/" aria-current={tabIsActive('/login') ? 'page' : undefined}><Heart /><span>Favoritos</span><i /></Link>
      <Link href="/login" aria-current={tabIsActive('/login') ? 'page' : undefined}><UserRound /><span>Perfil</span><i /></Link>
    </nav>}
  </>;
}
