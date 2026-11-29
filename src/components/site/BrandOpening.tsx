"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { usePathname } from "next/navigation";
import styles from "./BrandOpening.module.css";

export default function BrandOpening() {
  const pathname = usePathname();
  const [replay, setReplay] = useState(0);
  useEffect(() => {
    if (pathname !== "/") return;
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(anchor instanceof HTMLAnchorElement) || anchor.target && anchor.target !== "_self" || anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href);
      if (url.origin === location.origin && url.pathname === "/" && !url.hash) setReplay(n => n + 1);
    };
    const onPageShow = (event: PageTransitionEvent) => { if (event.persisted) setReplay(n => n + 1); };
    document.addEventListener("click", onClick, true);
    window.addEventListener("pageshow", onPageShow);
    return () => { document.removeEventListener("click", onClick, true); window.removeEventListener("pageshow", onPageShow); };
  }, [pathname]);
  return pathname === "/" ? <OpeningSequence key={replay} /> : null;
}
function OpeningSequence() {
  // The opening is present in the server HTML: it must never wait for hydration.
  const [visible, setVisible] = useState(true);
  const close = useCallback(() => {
    delete document.documentElement.dataset.mtOpening;
    setVisible(false);
  }, []);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) close();
    return () => { delete document.documentElement.dataset.mtOpening; };
  }, [close]);
  useEffect(() => {
    if (!visible) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" || event.key === "Tab") close(); };
    // Fallback only; the exit animation normally removes the overlay itself.
    const timer = window.setTimeout(close, 2600);
    window.addEventListener("keydown", onKey);
    return () => { window.clearTimeout(timer); window.removeEventListener("keydown", onKey); };
  }, [visible, close]);
  if (!visible) return null;
  return (
    <div className={styles.opening} data-mt-brand-opening="" onAnimationEnd={event => { if (event.target === event.currentTarget) close(); }}>
      <div className={styles.visual} aria-hidden="true">
        <svg className={styles.topography} viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" fill="none">
          {Array.from({length:13},(_,i) => <ellipse key={i} cx="910" cy="410" rx={120+i*45} ry={65+i*29} transform={`rotate(-28 910 410)`} />)}
          {Array.from({length:10},(_,i) => <ellipse key={i} cx="105" cy="580" rx={90+i*39} ry={48+i*28} transform="rotate(-28 105 580)" />)}
        </svg>
        <svg className={styles.route} viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" fill="none">
          <path className={styles.routeBase} d="M-80 720 C110 770 140 510 330 600 S520 790 650 550 S800 260 970 320 S1110 150 1280 90"/>
          <path className={styles.routeGlow} pathLength="1" d="M-80 720 C110 770 140 510 330 600 S520 790 650 550 S800 260 970 320 S1110 150 1280 90"/>
        </svg>
        <div className={styles.brand}>
          <span className={styles.eyebrow}>NATUREZA REAL • EXPERIÊNCIAS REAIS</span>
          <div className={styles.emblem}>
            <Image src="/assets/compartilhar-maistrilha-v1.jpg" alt="" width={240} height={240} loading="eager" unoptimized />
          </div>
          <div className={styles.name}><span>MAIS TRILHA</span><strong>MENOS ESTRESSE</strong></div>
          <div className={styles.rule}/><span className={styles.tagline}>A vida acontece lá fora.</span>
        </div>
      </div>
      <button type="button" className={styles.skip} onClick={close} aria-label="Pular abertura">Pular <span aria-hidden="true">›</span></button>
    </div>
  );
}
