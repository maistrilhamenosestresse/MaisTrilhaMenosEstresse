/* Mais Trilha Menos Estresse — Wellington Ferreira de Oliveira. */
"use client";

import Script from "next/script";
import { useEffect, useMemo, useRef, useState } from "react";
import { Compass, Layers, Maximize2, Minus, Mountain, Pause, Play, Plus, RotateCcw, Square } from "lucide-react";
import { normalizeTrailGeoJson, type TrailCoordinate, type TrailMapData, type TrailPoint } from "@/lib/trail-map";

type AdventureOption = { id: string; title: string };
type RouteOption = AdventureOption & TrailMapData;
type Camera = { center: TrailCoordinate; range: number; tilt: number; heading: number };

type Map3DElementLike = HTMLElement & {
  center: TrailCoordinate;
  range: number;
  tilt: number;
  heading: number;
  flyCameraTo: (options: { endCamera: Camera; durationMillis?: number }) => void | Promise<void>;
  stopCameraAnimation: () => void | Promise<void>;
};

type Maps3DLibrary = {
  Map3DElement: new (options: Record<string, unknown>) => Map3DElementLike;
  Polyline3DElement: new (options: Record<string, unknown>) => HTMLElement;
  Marker3DInteractiveElement: new (options: Record<string, unknown>) => HTMLElement;
};

type Map2D = {
  fitBounds: (bounds: unknown, padding?: number) => void;
  panTo: (point: TrailCoordinate) => void;
  setZoom: (zoom: number) => void;
  getZoom: () => number | undefined;
  setHeading: (heading: number) => void;
  addListener: (name: string, listener: () => void) => { remove: () => void };
};
type Maps2DLibrary = {
  Map: new (host: HTMLElement, options: Record<string, unknown>) => Map2D;
  Polyline: new (options: Record<string, unknown>) => { setMap: (map: Map2D | null) => void };
};
type MapsCoreLibrary = {
  LatLngBounds: new () => { extend: (point: TrailCoordinate) => void };
};
type Marker2DLibrary = {
  Marker: new (options: Record<string, unknown>) => { setMap: (map: Map2D | null) => void; addListener: (name: string, listener: () => void) => void };
};

declare global {
  interface Window {
    google?: { maps?: { importLibrary?: (name: string) => Promise<unknown> } };
    gm_authFailure?: () => void;
  }
}

/** Google 3D Maps is stricter than a regular 2D map about altitude values. */
function asMapCoordinate(point: TrailCoordinate) {
  return {
    lat: point.lat,
    lng: point.lng,
    altitude: Number.isFinite(point.altitude) ? Number(point.altitude) : 0,
  };
}

const pointLabel: Record<TrailPoint["kind"], string> = {
  start: "Início",
  finish: "Chegada",
  waterfall: "Cachoeira",
  viewpoint: "Mirante",
  point: "Ponto do percurso",
};

/**
 * The Maps loader can remain pending when a browser extension, a CSP rule or
 * Google's runtime blocks a secondary 3D asset. Never leave the reservation
 * page behind an infinite spinner in that situation.
 */
function settleWithin<T>(promise: Promise<T>, timeoutMs: number, timeoutMessage: string) {
  return new Promise<T>((resolve, reject) => {
    const timeout = window.setTimeout(() => reject(new Error(timeoutMessage)), timeoutMs);
    promise.then(
      (value) => {
        window.clearTimeout(timeout);
        resolve(value);
      },
      (reason) => {
        window.clearTimeout(timeout);
        reject(reason);
      },
    );
  });
}

function cameraFor(data: TrailMapData): Camera {
  const coordinates = [...data.paths.flat(), ...data.points];
  const south = Math.min(...coordinates.map((point) => point.lat));
  const north = Math.max(...coordinates.map((point) => point.lat));
  const west = Math.min(...coordinates.map((point) => point.lng));
  const east = Math.max(...coordinates.map((point) => point.lng));
  const center = { lat: (south + north) / 2, lng: (west + east) / 2 };
  const latMeters = (north - south) * 111_320;
  const lngMeters = (east - west) * 111_320 * Math.cos(center.lat * Math.PI / 180);
  const range = Math.min(90_000, Math.max(1_100, Math.hypot(latMeters, lngMeters) * 1.45));
  const first = data.paths[0]?.[0];
  const lastPath = data.paths[data.paths.length - 1];
  const last = lastPath?.[lastPath.length - 1];
  const heading = first && last
    ? Math.atan2(last.lng - first.lng, last.lat - first.lat) * 180 / Math.PI
    : 0;
  return { center: asMapCoordinate(center), range, tilt: 67, heading };
}

export default function AdventureMap3D({ adventures, compact = false }: { adventures: AdventureOption[]; compact?: boolean }) {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const wrapperRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Map3DElementLike | null>(null);
  const map2DRef = useRef<Map2D | null>(null);
  const tourTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tourTokenRef = useRef(0);
  const tourIndexRef = useRef(0);
  const [activated, setActivated] = useState(false);
  const [routes, setRoutes] = useState<RouteOption[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [selectedPoint, setSelectedPoint] = useState<TrailPoint | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [apiReady, setApiReady] = useState(Boolean(typeof window !== "undefined" && window.google?.maps?.importLibrary));
  const [mapReady, setMapReady] = useState(false);
  const [mapMode, setMapMode] = useState<"3d" | "2d">("3d");
  const [preferSatellite, setPreferSatellite] = useState(false);
  const [fallbackReason, setFallbackReason] = useState("");
  const [error, setError] = useState("");
  const [tourState, setTourState] = useState<"idle" | "playing" | "paused">("idle");
  const [reducedMotion, setReducedMotion] = useState(false);

  const adventureKey = adventures.map((item) => item.id).join(",");
  const selectedRoute = routes.find((route) => route.id === selectedId) || routes[0];
  const initialCamera = useMemo(() => selectedRoute ? cameraFor(selectedRoute) : null, [selectedRoute]);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const canvas = document.createElement("canvas");
    const hasWebGl2 = Boolean(canvas.getContext("webgl2"));
    setPreferSatellite(!hasWebGl2);
  }, []);

  useEffect(() => {
    const target = wrapperRef.current;
    if (!target || activated || window.matchMedia("(pointer: coarse)").matches) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setActivated(true);
        observer.disconnect();
      }
    }, { rootMargin: "220px" });
    observer.observe(target);
    return () => observer.disconnect();
  }, [activated]);

  useEffect(() => {
    if (!activated) return;
    const previousAuthFailure = window.gm_authFailure;
    const handleGoogleAuthFailure = () => {
      setError("O Google recusou a chave do mapa para este domínio. Autorize www.maistrilhasmenosestresse.com nas restrições da chave no Google Cloud.");
    };
    window.gm_authFailure = handleGoogleAuthFailure;
    return () => {
      window.gm_authFailure = previousAuthFailure;
    };
  }, [activated]);

  useEffect(() => {
    if (!activated || !adventureKey) return;
    let active = true;
    setLoadingData(true);
    setError("");
    const timeout = window.setTimeout(() => {
      if (!active) return;
      active = false;
      setError("A consulta do percurso demorou mais que o esperado.");
      setLoadingData(false);
    }, 15_000);
    fetch(`/api/trails/map?ids=${encodeURIComponent(adventureKey)}`, { cache: "no-store" })
      .then(async (response) => {
        if (!active) return;
        const result = await response.json().catch(() => ({}));
        if (!active) return;
        window.clearTimeout(timeout);
        if (!response.ok) {
          setError("Não foi possível consultar o percurso agora.");
          setLoadingData(false);
          return;
        }
        const data = result.routes || [];
        const byAgenda = new Map((data as Array<{ agenda_id: string; geojson: unknown }>).map((row) => [String(row.agenda_id), row.geojson]));
        const available = adventures.flatMap((adventure) => {
          const normalized = normalizeTrailGeoJson(byAgenda.get(adventure.id));
          return normalized ? [{ ...adventure, ...normalized }] : [];
        });
        setRoutes(available);
        setSelectedId((current) => available.some((route) => route.id === current) ? current : available[0]?.id || "");
        setLoadingData(false);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setError("Não foi possível consultar o percurso agora.");
        setLoadingData(false);
      })
      .finally(() => window.clearTimeout(timeout));
    return () => { active = false; window.clearTimeout(timeout); };
  }, [activated, adventureKey, adventures]);

  useEffect(() => {
    if (!activated || !apiReady || !selectedRoute || !initialCamera || !viewportRef.current || mapMode !== "3d") return;
    let disposed = false;
    let map: Map3DElementLike | null = null;
    let renderTimer: ReturnType<typeof setTimeout> | null = null;
    setMapReady(false);
    setSelectedPoint(selectedRoute.points[0] || null);
    setError("");
    (async () => {
      try {
        const importLibrary = window.google?.maps?.importLibrary;
        if (!importLibrary) throw new Error("Google Maps não carregou.");
        const { Map3DElement, Polyline3DElement, Marker3DInteractiveElement } = await settleWithin(
          importLibrary("maps3d") as Promise<Maps3DLibrary>,
          15_000,
          "A biblioteca 3D demorou mais que o esperado para responder.",
        );
        if (disposed || !viewportRef.current) return;
        map = new Map3DElement({
          ...initialCamera,
          center: asMapCoordinate(initialCamera.center),
          mode: "HYBRID",
          gestureHandling: "COOPERATIVE",
          defaultUIHidden: true,
          description: `Mapa tridimensional do percurso ${selectedRoute.title}`,
        });
        // Google upgrades this custom element asynchronously. In production it
        // can otherwise inherit an intrinsic 0×0 box before the component CSS
        // is applied, leaving a successfully loaded map invisible.
        map.style.display = "block";
        map.style.width = "100%";
        map.style.height = "100%";
        map.addEventListener("gmp-error", () => {
          if (!disposed) {
            setFallbackReason("O relevo 3D não abriu neste aparelho. Mostrando o mesmo percurso em satélite.");
            setMapMode("2d");
          }
        });
        map.addEventListener("gmp-steadychange", (event) => {
          if (!disposed && (event as Event & { isSteady?: boolean }).isSteady) {
            if (renderTimer) clearTimeout(renderTimer);
            setMapReady(true);
          }
        });
        selectedRoute.paths.forEach((path) => {
          map?.append(new Polyline3DElement({
            path: path.map(asMapCoordinate),
            altitudeMode: "CLAMP_TO_GROUND",
            strokeColor: "#F47C2C",
            strokeWidth: 7,
            outerColor: "#101C29",
            outerWidth: 0.28,
            drawsOccludedSegments: false,
            geodesic: false,
          }));
        });
        selectedRoute.points.forEach((point) => {
          const marker = new Marker3DInteractiveElement({
            position: asMapCoordinate(point),
            altitudeMode: "CLAMP_TO_GROUND",
            label: point.name,
            extruded: true,
            sizePreserved: true,
            drawsWhenOccluded: false,
          });
          marker.addEventListener("gmp-click", () => {
            setSelectedPoint(point);
            map?.flyCameraTo({
              endCamera: { center: asMapCoordinate(point), range: Math.min(initialCamera.range, 1_400), tilt: 68, heading: map?.heading || initialCamera.heading },
              durationMillis: reducedMotion ? 0 : 850,
            });
          });
          map?.append(marker);
        });
        viewportRef.current.style.display = "block";
        viewportRef.current.style.width = "100%";
        viewportRef.current.style.height = "100%";
        // O elemento existe antes de o Google concluir a renderização no Safari.
        renderTimer = setTimeout(() => {
          if (!disposed) {
            setFallbackReason("O relevo 3D demorou para aparecer. Mostrando o mesmo percurso em satélite.");
            setMapMode("2d");
          }
        }, window.matchMedia("(pointer: coarse)").matches ? 15_000 : 25_000);
        viewportRef.current.replaceChildren(map);
        mapRef.current = map;
      } catch (cause) {
        if (disposed) return;
        const message = cause instanceof Error ? cause.message : "";
        if (/demorou mais que o esperado/i.test(message)) {
          setFallbackReason("A biblioteca 3D demorou para responder. Mostrando o mesmo percurso em satélite.");
          setMapMode("2d");
        } else if (/referer|key|billing|authoriz|api/i.test(message)) {
          setError("O Google Maps recusou esta configuração. Confira a chave, o faturamento e a autorização do domínio na API Maps JavaScript.");
        } else {
          setFallbackReason("O relevo 3D está indisponível neste navegador. Mostrando o mesmo percurso em satélite.");
          setMapMode("2d");
        }
      }
    })();
    return () => {
      disposed = true;
      if (renderTimer) clearTimeout(renderTimer);
      tourTokenRef.current += 1;
      if (tourTimerRef.current) clearTimeout(tourTimerRef.current);
      map?.stopCameraAnimation();
      map?.remove();
      if (mapRef.current === map) mapRef.current = null;
    };
  }, [activated, apiReady, selectedRoute, initialCamera, reducedMotion, mapMode]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!activated || !apiReady || !selectedRoute || !initialCamera || !viewport || mapMode !== "2d") return;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const overlays: Array<{ setMap: (map: Map2D | null) => void }> = [];
    let tilesListener: { remove: () => void } | null = null;
    setMapReady(false);
    setError("");
    (async () => {
      try {
        const importLibrary = window.google?.maps?.importLibrary;
        if (!importLibrary) throw new Error("Google Maps não carregou.");
        const [{ Map, Polyline }, { LatLngBounds }, { Marker }] = await settleWithin(
          Promise.all([
            importLibrary("maps") as Promise<Maps2DLibrary>,
            importLibrary("core") as Promise<MapsCoreLibrary>,
            importLibrary("marker") as Promise<Marker2DLibrary>,
          ]),
          15_000,
          "O mapa em satélite demorou para responder.",
        );
        if (disposed) return;
        const host = document.createElement("div");
        host.style.width = "100%";
        host.style.height = "100%";
        viewport.replaceChildren(host);
        const map = new Map(host, {
          center: initialCamera.center,
          zoom: 13,
          mapTypeId: "satellite",
          disableDefaultUI: true,
          gestureHandling: "cooperative",
        });
        map2DRef.current = map;
        const bounds = new LatLngBounds();
        [...selectedRoute.paths.flat(), ...selectedRoute.points].forEach((point) => bounds.extend(point));
        selectedRoute.paths.forEach((path) => {
          overlays.push(new Polyline({ map, path, geodesic: false, strokeColor: "#F47C2C", strokeOpacity: 1, strokeWeight: 5 }));
        });
        selectedRoute.points.forEach((point) => {
          const marker = new Marker({ map, position: point, title: point.name });
          marker.addListener("click", () => setSelectedPoint(point));
          overlays.push(marker);
        });
        timer = setTimeout(() => {
          if (!disposed) setError("O mapa em satélite também não concluiu o carregamento neste aparelho. Tente outra conexão.");
        }, 20_000);
        tilesListener = map.addListener("tilesloaded", () => {
          if (disposed) return;
          if (timer) clearTimeout(timer);
          setMapReady(true);
        });
        map.fitBounds(bounds, 28);
      } catch {
        if (!disposed) setError("Não foi possível abrir o mapa em satélite neste aparelho.");
      }
    })();
    return () => {
      disposed = true;
      if (timer) clearTimeout(timer);
      tilesListener?.remove();
      overlays.forEach((overlay) => overlay.setMap(null));
      map2DRef.current = null;
      viewport.replaceChildren();
    };
  }, [activated, apiReady, selectedRoute, initialCamera, mapMode]);

  const resetCamera = () => {
    if (map2DRef.current && selectedRoute) {
      const points = [...selectedRoute.paths.flat(), ...selectedRoute.points];
      const south = Math.min(...points.map((point) => point.lat));
      const north = Math.max(...points.map((point) => point.lat));
      const west = Math.min(...points.map((point) => point.lng));
      const east = Math.max(...points.map((point) => point.lng));
      map2DRef.current.fitBounds({ south, north, west, east }, 28);
      return;
    }
    if (!mapRef.current || !initialCamera) return;
    mapRef.current.flyCameraTo({ endCamera: initialCamera, durationMillis: reducedMotion ? 0 : 700 });
  };

  const zoom = (factor: number) => {
    if (map2DRef.current) {
      map2DRef.current.setZoom(Math.min(20, Math.max(3, (map2DRef.current.getZoom() || 13) + (factor < 1 ? 1 : -1))));
      return;
    }
    if (!mapRef.current) return;
    mapRef.current.range = Math.min(120_000, Math.max(150, mapRef.current.range * factor));
  };

  const orientNorth = () => {
    if (map2DRef.current) { map2DRef.current.setHeading(0); return; }
    if (!mapRef.current || !initialCamera) return;
    mapRef.current.flyCameraTo({
      endCamera: { center: mapRef.current.center || initialCamera.center, range: mapRef.current.range, tilt: 58, heading: 0 },
      durationMillis: reducedMotion ? 0 : 550,
    });
  };

  const stopTour = (restore = true) => {
    tourTokenRef.current += 1;
    if (tourTimerRef.current) clearTimeout(tourTimerRef.current);
    mapRef.current?.stopCameraAnimation();
    tourIndexRef.current = 0;
    setTourState("idle");
    if (restore) resetCamera();
  };

  const flyTourPoint = (index: number, token: number) => {
    const points = selectedRoute?.points || [];
    const map = mapRef.current;
    if (!map || !points.length || token !== tourTokenRef.current) return;
    if (index >= points.length) {
      stopTour(false);
      return;
    }
    tourIndexRef.current = index;
    const point = points[index];
    setSelectedPoint(point);
    map.flyCameraTo({
      endCamera: { center: point, range: Math.min(initialCamera?.range || 1_400, 1_400), tilt: 68, heading: (initialCamera?.heading || 0) + index * 10 },
      durationMillis: 1_900,
    });
    tourTimerRef.current = setTimeout(() => flyTourPoint(index + 1, token), 2_250);
  };

  const startTour = () => {
    if (!mapReady || !selectedRoute?.points.length || reducedMotion) return;
    const token = ++tourTokenRef.current;
    setTourState("playing");
    flyTourPoint(tourState === "paused" ? tourIndexRef.current : 0, token);
  };

  const pauseTour = () => {
    tourTokenRef.current += 1;
    if (tourTimerRef.current) clearTimeout(tourTimerRef.current);
    mapRef.current?.stopCameraAnimation();
    setTourState("paused");
  };

  const fullscreen = async () => {
    if (!wrapperRef.current) return;
    if (document.fullscreenElement) await document.exitFullscreen();
    else await wrapperRef.current.requestFullscreen();
  };

  return (
    <section id="explore-o-relevo" ref={wrapperRef} className={`trail-map-shell ${compact ? "trail-map-compact" : ""}`} aria-labelledby={`trail-map-title-${adventureKey}`}>
      <header className="trail-map-heading">
        <div><span><Mountain size={17} /> Percurso oficial</span><h2 id={`trail-map-title-${adventureKey}`}>Explore o relevo</h2></div>
        <div className="trail-map-heading-actions">{activated && routes.length > 0 && <div className="trail-map-view-switch" aria-label="Visualização do mapa"><button type="button" aria-pressed={mapMode === "3d"} onClick={() => { setError(""); setFallbackReason(""); setMapMode("3d"); }}><Mountain /> Relevo 3D</button><button type="button" aria-pressed={mapMode === "2d"} onClick={() => { stopTour(); setError(""); setFallbackReason("Visualização em satélite do percurso confirmado."); setMapMode("2d"); }}><Layers /> Satélite</button></div>}{routes.length > 1 && <label>Trilha<select value={selectedRoute?.id || ""} onChange={(event) => { stopTour(false); setSelectedId(event.target.value); }}>{routes.map((route) => <option key={route.id} value={route.id}>{route.title}</option>)}</select></label>}</div>
      </header>

      {!activated ? (
        <div className="trail-map-gate"><Mountain size={34} /><h3>Mapa carregado só quando você quiser</h3><p>{preferSatellite ? "No celular, abrimos primeiro a visualização em satélite para evitar falhas de WebGL. Você poderá tentar o relevo 3D depois." : "Economiza internet e evita carregar um mapa pesado antes da hora."}</p><button className="site-button" type="button" onClick={() => { setMapMode(preferSatellite ? "2d" : "3d"); setActivated(true); }}>{preferSatellite ? "Carregar mapa" : "Carregar mapa 3D"}</button></div>
      ) : loadingData ? (
        <div className="trail-map-gate" role="status"><span className="trail-map-loader" /><p>Consultando o percurso oficial…</p></div>
      ) : !routes.length ? (
        <div className="trail-map-gate"><Mountain size={34} /><h3>Percurso ainda não publicado</h3><p>A equipe ainda não anexou um GPX confirmado para esta aventura. Nenhuma rota ilustrativa será apresentada como real.</p></div>
      ) : !apiKey ? (
        <div className="trail-map-gate" role="alert"><h3>Mapa preparado, mas sem chave configurada</h3><p>Adicione <code>NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code> ao ambiente para liberar o Google Maps 3D.</p></div>
      ) : (
        <>
          <Script
            id="google-maps-3d"
            src={`https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&v=weekly&libraries=maps3d&loading=async`}
            strategy="afterInteractive"
            onLoad={() => {
              // With `loading=async`, the script tag can finish downloading just
              // before Google exposes importLibrary. Wait for that short setup
              // phase instead of treating a valid asynchronous load as failure.
              let attempts = 0;
              const waitForLibrary = () => {
                if (window.google?.maps?.importLibrary) {
                  setApiReady(true);
                  return;
                }
                attempts += 1;
                if (attempts >= 150) {
                  setError("O Google Maps carregou, mas a biblioteca 3D não ficou disponível. Verifique a API Maps JavaScript no Google Cloud.");
                  return;
                }
                window.setTimeout(waitForLibrary, 100);
              };
              waitForLibrary();
            }}
            onError={() => setError("Falha ao carregar o Google Maps. Verifique as restrições da chave e a API habilitada.")}
          />
          {mapMode === "2d" && <div className="trail-map-fallback-note" role="status"><span>{fallbackReason || "Visualização em satélite do percurso confirmado."}</span><button type="button" onClick={() => { setFallbackReason(""); setMapMode("3d"); }}>Tentar relevo 3D</button></div>}
          <div className="trail-map-stage">
            <div ref={viewportRef} className="trail-map-viewport" aria-label={`Mapa 3D de ${selectedRoute.title}`} />
            {!mapReady && !error && <div className="trail-map-loading" role="status"><span className="trail-map-loader" />{mapMode === "3d" ? "Preparando o relevo 3D…" : "Carregando percurso em satélite…"}</div>}
            {error && <div className="trail-map-error" role="alert"><strong>Mapa indisponível</strong><span>{error}</span></div>}
            <div className="trail-map-controls" aria-label="Controles do mapa">
              <button type="button" onClick={() => zoom(0.72)} aria-label="Aproximar"><Plus /></button>
              <button type="button" onClick={() => zoom(1.38)} aria-label="Afastar"><Minus /></button>
              <button type="button" onClick={orientNorth} aria-label="Orientar ao norte"><Compass /></button>
              <button type="button" onClick={resetCamera} aria-label="Restaurar enquadramento"><RotateCcw /></button>
              <button type="button" onClick={fullscreen} aria-label="Alternar tela cheia"><Maximize2 /></button>
            </div>
          </div>
          <div className="trail-map-footer">
            <div className="trail-map-tour">
              {tourState !== "playing" ? <button type="button" onClick={startTour} disabled={reducedMotion || !mapReady || mapMode === "2d"}><Play />{tourState === "paused" ? "Continuar passeio" : "Explorar percurso"}</button> : <button type="button" onClick={pauseTour}><Pause />Pausar</button>}
              <button type="button" onClick={() => stopTour()} disabled={tourState === "idle"}><Square />Interromper</button>
              {reducedMotion && <small>Passeio automático desativado pela preferência de movimento reduzido.</small>}
            </div>
            {selectedPoint && <article className="trail-map-point" aria-live="polite">
              {selectedPoint.imageUrl && <div className="trail-map-point-photo" role="img" aria-label={`Foto de ${selectedPoint.name}`} style={{ backgroundImage: `url("${selectedPoint.imageUrl}")` }} />}
              <div><span>{pointLabel[selectedPoint.kind]}</span><h3>{selectedPoint.name}</h3>{selectedPoint.description && <p>{selectedPoint.description}</p>}</div>
            </article>}
          </div>
          <p className="trail-map-source">Traçado obtido do arquivo oficial {selectedRoute.sourceName ? `“${selectedRoute.sourceName}”` : "da aventura"}. O mapa é uma visualização e não substitui a orientação do guia.</p>
        </>
      )}
    </section>
  );
}
