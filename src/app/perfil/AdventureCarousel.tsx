"use client";

import { Children, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from "lucide-react";
import styles from "./adventure-carousel.module.css";

export default function AdventureCarousel({ children }: { children: ReactNode }) {
  const track = useRef<HTMLDivElement>(null);
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const [edges, setEdges] = useState({ start: true, end: true });
  const count = Children.count(children);

  useEffect(() => {
    const el = track.current;
    if (!el || expanded) return;
    const update = () => {
      const start = el.scrollLeft <= 2;
      const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2;
      setEdges(old => old.start === start && old.end === end ? old : { start, end });
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => { el.removeEventListener("scroll", update); observer.disconnect(); };
  }, [children, expanded]);

  function move(direction: -1 | 1) {
    const el = track.current;
    if (!el || expanded) return;
    const first = el.firstElementChild as HTMLElement | null;
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    const step = first ? first.offsetWidth + gap : el.clientWidth;
    const visible = Math.max(1, Math.floor(el.clientWidth / step));
    el.scrollBy({ left: direction * step * visible, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  return (
    <div className={styles.carousel}>
      <div className={styles.heading}>
        <h2 className="flex items-center gap-2 text-lg font-bold"><CalendarDays size={21} className="text-[#f59a60]"/> Minhas aventuras</h2>
        <button type="button" className={styles.expand} aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(value => !value)}>
          {expanded ? "Recolher" : "Ver todas"} <span className={styles.count}>({count})</span> {expanded ? <ChevronUp size={17}/> : <ChevronDown size={17}/>}
        </button>
      </div>
      <div className={styles.stage}>
        <div id={id} ref={track} className={expanded ? styles.expanded : styles.track} role="region" aria-label="Carrossel de minhas aventuras" tabIndex={expanded ? undefined : 0}>
          {children}
        </div>
        {!expanded && !edges.start && <button type="button" className={styles.previous} onClick={() => move(-1)} aria-label="Aventuras anteriores"><ChevronLeft size={23}/></button>}
        {!expanded && !edges.end && <button type="button" className={styles.next} onClick={() => move(1)} aria-label={"Pr\u00f3ximas aventuras"}><ChevronRight size={23}/></button>}
      </div>
      {!expanded && !(edges.start && edges.end) && <p className={styles.hint}>Deslize para ver mais aventuras <ChevronRight size={13} aria-hidden="true"/></p>}
    </div>
  );
}