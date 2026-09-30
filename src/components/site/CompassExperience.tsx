"use client";

import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, LocateFixed, Smartphone, X } from 'lucide-react';
import { type CSSProperties, type PointerEvent as ReactPointerEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  calculateBearing,
  calculateDistance,
  normalizeAngle,
  shortestAngleDifference,
  type GeoPoint,
} from '@/lib/compass-geo';
import { compassDestinations, secretTrailBearing, type CompassDestination } from './compass-destinations';

type Phase = 'idle' | 'expanded' | 'requestingPermission' | 'sensorActive' | 'dragging' | 'searching' | 'destinationNear' | 'destinationFound' | 'secretNear' | 'secretFound' | 'closed';
type ResolvedDestination = CompassDestination & { bearing: number; distanceKm?: number };
type OrientationEventWithCompass = DeviceOrientationEvent & { webkitCompassHeading?: number };
type OrientationConstructor = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<'granted' | 'denied'> };
type HiddenTrailCampaign = { available: boolean; trail?: { id: string; title: string; image: string | null } | null; discountLabel?: string; contactName?: string; remaining?: number };

const secretStorageKey = 'maisTrilha_secretTrailFound';

export default function CompassExperience() {
  const rootRef = useRef<HTMLDivElement>(null);
  const dialRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const targetAngleRef = useRef(208);
  const currentAngleRef = useRef(208);
  const velocityRef = useRef(0);
  const previousPointerAngleRef = useRef(0);
  const activePointerRef = useRef<number | null>(null);
  const lastHapticRef = useRef('');
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const phaseRef = useRef<Phase>('idle');
  const [sensorActive, setSensorActive] = useState(false);
  const [locationMessage, setLocationMessage] = useState('');
  const [secretFound, setSecretFound] = useState(false);
  const [hiddenCampaign, setHiddenCampaign] = useState<HiddenTrailCampaign | null>(null);
  const [claimingSecret, setClaimingSecret] = useState(false);
  const [claimError, setClaimError] = useState('');
  const [foundDestination, setFoundDestination] = useState<ResolvedDestination | null>(null);
  const [heroVisible, setHeroVisible] = useState(true);
  const [destinations, setDestinations] = useState<ResolvedDestination[]>(() => compassDestinations.map((item) => ({ ...item, bearing: item.fallbackBearing })));
  const destinationsRef = useRef(destinations);
  const changePhase = useCallback((next: Phase) => {
    if (phaseRef.current === next) return;
    phaseRef.current = next;
    setPhase(next);
  }, []);

  useEffect(() => { destinationsRef.current = destinations; }, [destinations]);

  useEffect(() => {
    setSecretFound(window.localStorage.getItem(secretStorageKey) === 'true');
    const hero = document.querySelector('.site-home-hero');
    if (!hero) return;
    const observer = new IntersectionObserver(([entry]) => setHeroVisible(entry.isIntersecting), { threshold: 0.12 });
    observer.observe(hero);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    fetch('/api/hidden-trail', { cache: 'no-store' })
      .then(async (response) => response.ok ? response.json() : { available: false })
      .then(setHiddenCampaign)
      .catch(() => setHiddenCampaign({ available: false }));
  }, []);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const discover = useCallback((angle: number) => {
    const secretDifference = Math.abs(shortestAngleDifference(angle, secretTrailBearing));
    if (secretDifference <= 4) {
      targetAngleRef.current = secretTrailBearing;
      changePhase('secretFound');
      setSecretFound(true);
      setFoundDestination(null);
      window.localStorage.setItem(secretStorageKey, 'true');
      haptic('secret', [20, 40, 30], lastHapticRef);
      return;
    }
    if (secretDifference <= 8) changePhase('secretNear');
    else {
      const nearest = destinationsRef.current
        .map((destination) => ({ destination, difference: Math.abs(shortestAngleDifference(angle, destination.bearing)) }))
        .sort((a, b) => a.difference - b.difference)[0];
      if (nearest?.difference <= 7) {
        targetAngleRef.current = nearest.destination.bearing;
        setFoundDestination((current) => current?.id === nearest.destination.id ? current : nearest.destination);
        changePhase('destinationFound');
        haptic(nearest.destination.id, 15, lastHapticRef);
      } else if (nearest?.difference <= 13) {
        changePhase('destinationNear');
      } else {
        if (phaseRef.current !== 'sensorActive') changePhase('searching');
        lastHapticRef.current = '';
      }
    }
  }, [changePhase]);

  useEffect(() => {
    if (!open) return;
    let animationFrame = 0;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const animate = () => {
      const difference = shortestAngleDifference(currentAngleRef.current, targetAngleRef.current);
      if (reducedMotion) {
        currentAngleRef.current = targetAngleRef.current;
        velocityRef.current = 0;
      } else {
        velocityRef.current = (velocityRef.current + difference * 0.075) * 0.79;
        currentAngleRef.current = normalizeAngle(currentAngleRef.current + velocityRef.current);
      }
      const dial = dialRef.current;
      if (dial) {
        dial.style.setProperty('--compass-angle', `${currentAngleRef.current}deg`);
        dial.style.setProperty('--needle-angle', `${currentAngleRef.current + (reducedMotion ? 0 : Math.sin(performance.now() / 1150) * 0.65)}deg`);
        dial.setAttribute('aria-valuenow', String(Math.round(normalizeAngle(currentAngleRef.current))));
        dial.setAttribute('aria-valuetext', `${Math.round(normalizeAngle(currentAngleRef.current))} graus`);
      }
      discover(currentAngleRef.current);
      animationFrame = requestAnimationFrame(animate);
    };
    animationFrame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animationFrame);
  }, [discover, open]);

  const handleOrientation = useCallback((event: DeviceOrientationEvent) => {
    const compassEvent = event as OrientationEventWithCompass;
    const screenAngle = window.screen.orientation?.angle ?? 0;
    const heading = typeof compassEvent.webkitCompassHeading === 'number'
      ? compassEvent.webkitCompassHeading
      : typeof event.alpha === 'number' ? normalizeAngle(360 - event.alpha + screenAngle) : null;
    if (heading !== null) targetAngleRef.current = heading;
    const tiltX = Math.max(-4, Math.min(4, (event.beta ?? 0) / 18));
    const tiltY = Math.max(-4, Math.min(4, (event.gamma ?? 0) / 12));
    const dial = dialRef.current;
    dial?.style.setProperty('--tilt-x', `${tiltX}deg`);
    dial?.style.setProperty('--tilt-y', `${tiltY}deg`);
    const hero = document.querySelector<HTMLElement>('.site-home-hero');
    hero?.style.setProperty('--hero-parallax-x', `${tiltY * 0.65}px`);
    hero?.style.setProperty('--hero-parallax-y', `${tiltX * 0.45}px`);
  }, []);

  useEffect(() => {
    if (!sensorActive) return;
    window.addEventListener('deviceorientation', handleOrientation, true);
    return () => window.removeEventListener('deviceorientation', handleOrientation, true);
  }, [handleOrientation, sensorActive]);

  const openCompass = () => {
    setOpen(true);
    changePhase('expanded');
    setFoundDestination(null);
    window.setTimeout(() => changePhase('searching'), 420);
  };

  const closeCompass = () => {
    setOpen(false);
    changePhase('closed');
  };

  const claimHiddenTrail = async () => {
    if (claimingSecret) return;
    setClaimingSecret(true);
    setClaimError('');
    try {
      const response = await fetch('/api/hidden-trail', { method: 'POST' });
      const data = await response.json();
      if (!response.ok || !data.whatsappUrl) throw new Error(data.exhausted ? 'Os resgates desta trilha escondida se esgotaram.' : data.error || 'Não foi possível registrar sua descoberta.');
      window.location.href = data.whatsappUrl;
    } catch (error) {
      setClaimError(error instanceof Error ? error.message : 'Não foi possível registrar sua descoberta.');
      setClaimingSecret(false);
    }
  };

  const requestSensor = async () => {
    if (!('DeviceOrientationEvent' in window)) {
      setLocationMessage('Gire com o dedo para explorar.');
      return;
    }
    changePhase('requestingPermission');
    try {
      const Orientation = window.DeviceOrientationEvent as OrientationConstructor;
      const permission = Orientation.requestPermission ? await Orientation.requestPermission() : 'granted';
      if (permission !== 'granted') throw new Error('permission-denied');
      setSensorActive(true);
      changePhase('sensorActive');
      setLocationMessage('Mova o celular para explorar.');
    } catch {
      setSensorActive(false);
      changePhase('searching');
      setLocationMessage('Gire com o dedo para explorar.');
    }
  };

  const requestLocation = () => {
    if (!navigator.geolocation) {
      setLocationMessage('Explore manualmente.');
      return;
    }
    setLocationMessage('Localizando somente neste aparelho…');
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      const origin: GeoPoint = { latitude: coords.latitude, longitude: coords.longitude };
      const hasConfirmedCoordinates = compassDestinations.some((item) => item.coordinates);
      setDestinations(compassDestinations.map((item) => item.coordinates ? {
        ...item,
        bearing: calculateBearing(origin, item.coordinates),
        distanceKm: calculateDistance(origin, item.coordinates),
      } : { ...item, bearing: item.fallbackBearing }));
      setLocationMessage(hasConfirmedCoordinates ? 'Direções calculadas no seu aparelho.' : 'Localização ativa. Explore as direções editoriais.');
    }, () => setLocationMessage('Explore manualmente.'), { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 });
  };

  const pointerAngle = (event: ReactPointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return normalizeAngle(Math.atan2(event.clientY - (bounds.top + bounds.height / 2), event.clientX - (bounds.left + bounds.width / 2)) * 180 / Math.PI + 90);
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    activePointerRef.current = event.pointerId;
    previousPointerAngleRef.current = pointerAngle(event);
    event.currentTarget.setPointerCapture(event.pointerId);
    setFoundDestination(null);
    changePhase('dragging');
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (activePointerRef.current !== event.pointerId) return;
    const angle = pointerAngle(event);
    const delta = shortestAngleDifference(previousPointerAngleRef.current, angle);
    let proposed = normalizeAngle(targetAngleRef.current + delta);
    const magneticTargets = [...destinationsRef.current.map((item) => item.bearing), secretTrailBearing];
    const nearest = magneticTargets.map((target) => ({ target, difference: shortestAngleDifference(proposed, target) })).sort((a, b) => Math.abs(a.difference) - Math.abs(b.difference))[0];
    if (nearest && Math.abs(nearest.difference) < 12) proposed = normalizeAngle(proposed + nearest.difference * 0.24);
    targetAngleRef.current = proposed;
    previousPointerAngleRef.current = angle;
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (activePointerRef.current !== event.pointerId) return;
    activePointerRef.current = null;
    event.currentTarget.releasePointerCapture(event.pointerId);
    const snapTarget = [...destinationsRef.current.map((item) => item.bearing), secretTrailBearing]
      .map((target) => ({ target, difference: Math.abs(shortestAngleDifference(targetAngleRef.current, target)) }))
      .sort((a, b) => a.difference - b.difference)[0];
    if (snapTarget && snapTarget.difference <= (snapTarget.target === secretTrailBearing ? 4 : 8)) targetAngleRef.current = snapTarget.target;
    changePhase(sensorActive ? 'sensorActive' : 'searching');
  };

  const rotateByKeyboard = (amount: number) => {
    targetAngleRef.current = normalizeAngle(targetAngleRef.current + amount);
    setFoundDestination(null);
    changePhase('searching');
  };

  const markerStyles = useMemo(() => destinations.map((destination) => ({
    destination,
    style: { '--marker-bearing': `${destination.bearing}deg` } as CSSProperties,
  })), [destinations]);

  return <div ref={rootRef} className={`compass-experience${heroVisible ? '' : ' is-floating'}`}>
    <button type="button" className="site-home-mobile-compass-trigger compass-trigger-25d" onPointerDown={openCompass} onClick={() => { if (!open) openCompass(); }} aria-haspopup="dialog" aria-expanded={open} aria-label="Explorar destinos com a bússola">
      <MiniCompass />
      <span className="compass-trigger-label">A bússola é interativa?</span>
    </button>

    {open && createPortal(<div className="compass-overlay" onPointerDown={(event) => { if (event.target === event.currentTarget) closeCompass(); }}>
      <section className={`compass-panel is-${phase}`} role="dialog" aria-modal="true" aria-labelledby="compass-title">
        <header className="compass-panel-header">
          <div><p>ORIENTAÇÃO INTERATIVA</p><h2 id="compass-title">Encontre seu próximo destino</h2><span>{sensorActive ? 'Mova o celular para explorar' : 'Gire a bússola'}</span></div>
          <button ref={closeRef} type="button" onClick={closeCompass} aria-label="Fechar bússola"><X /></button>
        </header>

        <div className="compass-stage-25d">
          <div
            ref={dialRef}
            className="compass-dial-25d"
            role="slider"
            tabIndex={0}
            aria-label="Direção da bússola. Arraste ou use as setas esquerda e direita."
            aria-valuemin={0}
            aria-valuemax={359}
            aria-valuenow={Math.round(normalizeAngle(targetAngleRef.current))}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onKeyDown={(event) => {
              if (event.key === 'ArrowLeft') { event.preventDefault(); rotateByKeyboard(-8); }
              if (event.key === 'ArrowRight') { event.preventDefault(); rotateByKeyboard(8); }
              if (event.key === 'Home') { event.preventDefault(); targetAngleRef.current = 0; }
            }}
          >
            <div className="compass-bezel" aria-hidden="true"><div className="compass-ticks" /></div>
            <div className="compass-card" aria-hidden="true"><b>N</b><b>L</b><b>S</b><b>O</b></div>
            {markerStyles.map(({ destination, style }, index) => <span key={destination.id} className="compass-destination-marker" style={style} aria-hidden="true"><i>{index + 1}</i></span>)}
            {secretFound && <span className="compass-secret-marker" style={{ '--marker-bearing': `${secretTrailBearing}deg` } as CSSProperties} aria-hidden="true">◆</span>}
            <div className="compass-needle" aria-hidden="true"><i /><span /></div>
            <div className="compass-pivot" aria-hidden="true" />
            <div className="compass-glass" aria-hidden="true" />
          </div>
        </div>

        <div className="compass-feedback" aria-live="polite">
          {phase === 'secretFound' ? <div className="compass-discovery is-secret"><div><small>VOCÊ ENCONTROU</small><strong>{hiddenCampaign?.available && hiddenCampaign.trail ? hiddenCampaign.trail.title : 'A trilha escondida.'}</strong><p>{hiddenCampaign?.available ? `${hiddenCampaign.discountLabel} · fale com ${hiddenCampaign.contactName}.` : 'A próxima trilha secreta será revelada em breve.'}</p>{claimError && <p role="alert">{claimError}</p>}</div>{hiddenCampaign?.available ? <button type="button" onClick={() => void claimHiddenTrail()} disabled={claimingSecret}>{claimingSecret ? 'Gerando…' : 'Resgatar'} <ArrowRight /></button> : <Link href="/agenda">Explorar <ArrowRight /></Link>}</div>
            : foundDestination ? <div className="compass-discovery"><Image src={foundDestination.image} alt="" width={64} height={64} /><div><small>DESTINO ENCONTRADO</small><strong>{foundDestination.name}</strong><p>{foundDestination.description}{typeof foundDestination.distanceKm === 'number' ? ` · ${formatDistance(foundDestination.distanceKm)}` : ''}</p></div><Link href={foundDestination.href} aria-label={`Explorar ${foundDestination.name}`}><ArrowRight /></Link></div>
              : <p>{phase === 'secretNear' ? 'Algo fora do mapa está chamando…' : locationMessage || (sensorActive ? 'Mova o celular para explorar.' : 'Gire com o dedo para explorar.')}</p>}
        </div>

        <div className="compass-controls">
          <button type="button" onClick={() => void requestSensor()} disabled={phase === 'requestingPermission'}><Smartphone /> {sensorActive ? 'Sensor ativo' : phase === 'requestingPermission' ? 'Solicitando…' : 'Ativar bússola'}</button>
          <button type="button" onClick={requestLocation}><LocateFixed /> Usar minha localização</button>
        </div>
        <p className="compass-privacy">Sensor e localização são opcionais. Os cálculos acontecem somente neste aparelho.</p>
      </section>
    </div>, document.body)}
  </div>;
}

function MiniCompass() {
  return <span className="mini-compass-25d" aria-hidden="true"><b>N</b><span>O</span><span>L</span><span>S</span><i /><em /></span>;
}

function haptic(key: string, pattern: number | number[], lastHapticRef: { current: string }) {
  if (lastHapticRef.current === key) return;
  lastHapticRef.current = key;
  if ('vibrate' in navigator) navigator.vibrate(pattern);
}

function formatDistance(distanceKm: number) {
  if (distanceKm < 10) return `${distanceKm.toFixed(1).replace('.', ',')} km`;
  return `${Math.round(distanceKm).toLocaleString('pt-BR')} km`;
}
