/* Mais Trilha Menos Estresse — Wellington Ferreira de Oliveira. */
"use client";

import Link from "next/link";
import { createClient } from "@/utils/supabase/client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Menu, X, ShoppingCart, ArrowLeft, ArrowRight, Search, UserRound, LogOut } from "lucide-react";
import { useCartStore } from "@/store/cartStore";
import { siteLinks } from "@/components/site/site-data";
import { toast } from "sonner";

export function Navigation() {
  const pathname = usePathname();
  const router = useRouter();
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  useEffect(() => {
    const supabase = createClient();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setLoggedIn(Boolean(session?.user));
    });
    return () => subscription.unsubscribe();
  }, []);
  async function logout() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      const { error } = await createClient().auth.signOut({ scope: "local" });
      if (error) throw error;
      setLoggedIn(false);
      closeMenu();
      router.replace("/");
      router.refresh();
    } catch {
      toast.error("N\u00e3o foi poss\u00edvel sair. Tente novamente.");
    } finally {
      setSigningOut(false);
    }
  }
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
  const isAbout = pathname === '/sobre';
  const isRace = pathname.startsWith('/corrida');
  const desktopLinks = isHome
    ? [siteLinks[0], siteLinks[1], siteLinks[2], siteLinks[3], { href: '/#comunidade', label: 'Comunidade' }, siteLinks[4]]
    : siteLinks;
  const menuLinks = [siteLinks[0], siteLinks[1], siteLinks[2], siteLinks[3], { href: '/#comunidade', label: 'Comunidade' }, siteLinks[4], siteLinks[5]];
  const quantity = mounted ? items.reduce((sum, item) => sum + item.quantity, 0) : 0;
  return <>
    <header className={`site-header ${isHome ? 'site-header-home' : ''} ${isAbout ? 'site-header-about' : ''} ${isRace ? 'site-header-corrida' : ''} ${isHome && scrolled ? 'is-scrolled' : ''}`}>
      {pathname !== "/checkout" && <div className="mt-clean-header"><Link href="/" className="mt-clean-brand">Mais Trilha<span> Menos Estresse</span></Link><nav aria-label="Menu principal desktop"><Link href="/agenda">Encontre sua aventura</Link><Link href="/sobre">Sobre</Link><Link href="/contato">Contato</Link></nav><div className="mt-clean-account-actions">{loggedIn === true ? <><Link href="/perfil" className="mt-clean-account"><UserRound size={17} /> Perfil</Link><button type="button" className="mt-clean-account mt-account-logout" onClick={logout} disabled={signingOut}><LogOut size={16} /> {signingOut ? "Saindo..." : "Sair"}</button></> : loggedIn === false ? <Link href="/corrida/entrar?acesso=conta" className="mt-clean-account" aria-label="Entrar na sua conta">Entrar <ArrowRight size={15} /></Link> : <span aria-hidden="true" className="mt-account-placeholder" />}</div></div>}
      <div className="site-container site-header-inner">
        <Link href="/" className="site-brand" aria-label="Mais Trilha Menos Estresse — início">

          <span>MAIS TRILHA<small>MENOS ESTRESSE</small></span>
        </Link>
        {pathname === '/checkout' ? <Link href="/carrinho" className="site-checkout-back"><ArrowLeft size={18} /> Voltar ao carrinho</Link> : <>
          <nav className="site-desktop-nav" aria-label="Principal">
            {desktopLinks.map(({ href, label }) => <Link key={href} href={href} aria-current={(href === '/' ? pathname === href : pathname.startsWith(href)) ? 'page' : undefined}>{label}</Link>)}
          </nav>
          <div className="site-header-actions">
            {isHome ? <>
              <Link href="/agenda" className="site-icon-button site-home-header-search" aria-label="Buscar aventuras"><Search size={20} /></Link>
              {loggedIn === false && <Link href="/corrida/entrar" className="site-home-header-join">Fazer parte <ArrowRight size={17} /></Link>}
            </> : <>{isAbout && <Link href="/agenda" className="site-icon-button site-home-header-search" aria-label="Buscar aventuras"><Search size={20} /></Link>}<Link href="/carrinho" className="site-icon-button" aria-label={`Carrinho, ${quantity} vagas selecionadas`}><ShoppingCart size={23} />{quantity > 0 && <span className="site-cart-count">{quantity}</span>}</Link></>}
            {loggedIn === true && <Link href="/perfil" className="site-icon-button mt-mobile-profile" aria-label="Meu perfil"><UserRound size={22} /></Link>}
            <button ref={trigger} className="site-icon-button site-menu-toggle" aria-label="Abrir menu" aria-expanded={open} aria-controls="site-mobile-menu" onClick={() => { dialog.current?.showModal(); setOpen(true); }}><Menu /></button>
          </div>
          {!isRace && <div className="site-header-motto" aria-hidden="true"><span>Natureza<br />também é<br />terapia</span><i /></div>}
        </>}
      </div>
    </header>
    <dialog ref={dialog} id="site-mobile-menu" className="site-mobile-menu" aria-label="Menu principal" onCancel={closeMenu} onClose={() => setOpen(false)} onClick={(event) => { if (event.target === dialog.current) closeMenu(); }}>
      <div className="site-mobile-menu-top"><span>Explore seu próximo destino</span><button className="site-icon-button" aria-label="Fechar menu" onClick={closeMenu}><X /></button></div>
      <nav aria-label="Principal no celular">{menuLinks.map(({ href, label }) => <Link key={href} href={href} onClick={closeMenu} aria-current={pathname === href ? 'page' : undefined}>{label}</Link>)}</nav>
      <div className="mt-mobile-account-actions">
        {loggedIn === true ? <><Link href="/perfil" className="site-button" onClick={closeMenu}><UserRound size={19} /> Perfil <ArrowRight size={18} /></Link><button type="button" className="mt-mobile-logout" onClick={logout} disabled={signingOut}><LogOut size={18} /> {signingOut ? "Saindo..." : "Sair"}</button></> : loggedIn === false ? <Link href="/corrida/entrar" className="site-button" onClick={closeMenu}>Fazer parte <ArrowRight size={18} /></Link> : <span className="mt-account-placeholder" aria-hidden="true" />}
      </div>
    </dialog>
  </>;
}
