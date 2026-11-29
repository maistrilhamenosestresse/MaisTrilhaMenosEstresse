/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import { createClient } from "@/utils/supabase/client";
import { Loader2, Camera, LogOut, Download, Filter, CheckCircle2, AlertCircle, Play, X, House, Images, Square, CheckSquare, CalendarDays, ChevronDown, ChevronUp, Film, ShieldCheck, ArrowLeft } from "lucide-react";
import type { FaceCameraHandle } from "@/components/album/FaceCamera";

const FaceCamera = dynamic(() => import("@/components/album/FaceCamera").then((module) => module.FaceCamera), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-[#071829]" />,
});
const SlideshowViewer = dynamic(
  () => import("@/components/album/SlideshowViewer").then((module) => module.SlideshowViewer),
  { ssr: false },
);

type AlbumStats = {
  total: number;
  publicMedia: number;
  searchablePhotos: number;
  searchableVideos: number;
  landscapes: number;
  groups: number;
  privatePortraits: number;
  videos: number;
};

const EMPTY_STATS: AlbumStats = { total: 0, publicMedia: 0, searchablePhotos: 0, searchableVideos: 0, landscapes: 0, groups: 0, privatePortraits: 0, videos: 0 };
const INITIAL_MEDIA_COUNT = 16;
type MediaFilter = "photos" | "videos";
type AlbumMedia = { id: string; aws_url: string; download_url?: string; type: "image" | "video" };
type MediaCounts = Record<MediaFilter, number>;

export default function AlbumDashboard() {
  const router = useRouter();
  const [tours, setTours] = useState<any[]>([]);
  const [selectedTour, setSelectedTour] = useState<string | null>(null);
  const [photos, setPhotos] = useState<AlbumMedia[]>([]);
  const [loadingTours, setLoadingTours] = useState(true);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [downloadingAlbum, setDownloadingAlbum] = useState(false);
  const [pageError, setPageError] = useState("");
  const [isFaceSearchMode, setIsFaceSearchMode] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<Set<string>>(new Set());
  const [downloadingPhotoId, setDownloadingPhotoId] = useState<string | null>(null);
  const [albumStats, setAlbumStats] = useState<AlbumStats>(EMPTY_STATS);
  const [visibleMediaCount, setVisibleMediaCount] = useState(INITIAL_MEDIA_COUNT);
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>("photos");
  const [mediaCounts, setMediaCounts] = useState<MediaCounts>({ photos: 0, videos: 0 });
  const [nextOffsets, setNextOffsets] = useState<MediaCounts>({ photos: 0, videos: 0 });
  const [hasMoreMedia, setHasMoreMedia] = useState<Record<MediaFilter, boolean>>({ photos: false, videos: false });
  const [loadingMore, setLoadingMore] = useState(false);
  
  // Scanner state
  const [showScanner, setShowScanner] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanStep, setScanStep] = useState(0);
  const [scanResult, setScanResult] = useState<{success: boolean; message: string} | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [biometricConsent, setBiometricConsent] = useState(false);
  const [faceAccessToken, setFaceAccessToken] = useState("");
  const webcamRef = useRef<FaceCameraHandle | null>(null);
  const selfieInputRef = useRef<HTMLInputElement>(null);

  // Slideshow
  const [slideshowIndex, setSlideshowIndex] = useState<number | null>(null);

  const activeTour = tours.find((tour) => tour.id === selectedTour) || null;
  const imageMedia = photos.filter((item) => item.type === "image");
  const videoMedia = photos.filter((item) => item.type === "video");
  const activeMedia = mediaFilter === "photos" ? imageMedia : videoMedia;
  const visiblePhotos = isFaceSearchMode ? activeMedia.slice(0, visibleMediaCount) : activeMedia;
  const faceSearchAvailable = albumStats.searchablePhotos + albumStats.searchableVideos > 0;

  useEffect(() => {
    if (!scanning) {
      setScanStep(0);
      return;
    }
    const timer = window.setInterval(() => setScanStep((current) => Math.min(current + 1, 2)), 800);
    return () => window.clearInterval(timer);
  }, [scanning]);

  const fetchTours = useCallback(async () => {
    try {
      const res = await fetch('/api/album/tours');
      if (res.status === 401 || res.status === 403 || res.status === 404) {
        router.push('/album');
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Não foi possível carregar seus álbuns');
      setTours(data.tours || []);
    } catch (e) {
      console.error(e);
      setPageError(e instanceof Error ? e.message : 'Não foi possível carregar seus álbuns');
    } finally {
      setLoadingTours(false);
    }
  }, [router]);

  useEffect(() => {
    void fetchTours();
  }, [fetchTours]);

  const loadAlbumPage = async (agendaId: string, filter: MediaFilter, append: boolean) => {
    const offset = append ? nextOffsets[filter] : 0;
    const response = await fetch(`/api/album/${agendaId}?media=${filter}&offset=${offset}&limit=${INITIAL_MEDIA_COUNT}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Não foi possível abrir o álbum');

    const loadedMedia: AlbumMedia[] = (data.photos || []).map((photo: any, index: number) => ({
      id: String(photo.id || `media-${filter}-${offset + index}`),
      aws_url: String(photo.aws_url || ""),
      download_url: String(photo.download_url || photo.aws_url || ""),
      type: (photo.type === "video" ? "video" : "image") as "image" | "video",
    }));

    setPhotos((current) => {
      const mediaType = filter === "photos" ? "image" : "video";
      const retained = append ? current : current.filter((item) => item.type !== mediaType);
      const knownIds = new Set(retained.map((item) => item.id));
      return [...retained, ...loadedMedia.filter((item) => !knownIds.has(item.id))];
    });
    setAlbumStats({ ...EMPTY_STATS, ...(data.stats || {}) });
    setMediaCounts({ photos: Number(data.mediaCounts?.photos || 0), videos: Number(data.mediaCounts?.videos || 0) });
    setNextOffsets((current) => ({ ...current, [filter]: Number(data.pagination?.nextOffset || 0) }));
    setHasMoreMedia((current) => ({ ...current, [filter]: Boolean(data.pagination?.hasMore) }));
    return { loadedMedia, mediaCounts: data.mediaCounts || { photos: 0, videos: 0 } };
  };

  const handleSelectTour = async (agendaId: string) => {
    setSelectedTour(agendaId);
    setLoadingPhotos(true);
    setIsFaceSearchMode(false);
    setSelectionMode(false);
    setSelectedPhotoIds(new Set());
    setScanResult(null);
    setFaceAccessToken("");
    setPageError("");
    setAlbumStats(EMPTY_STATS);
    setMediaCounts({ photos: 0, videos: 0 });
    setNextOffsets({ photos: 0, videos: 0 });
    setHasMoreMedia({ photos: false, videos: false });
    setVisibleMediaCount(INITIAL_MEDIA_COUNT);
    setMediaFilter("photos");
    try {
      setPhotos([]);
      const firstPage = await loadAlbumPage(agendaId, "photos", false);
      if (!firstPage.loadedMedia.length && Number(firstPage.mediaCounts.videos || 0) > 0) {
        setMediaFilter("videos");
        await loadAlbumPage(agendaId, "videos", false);
      }
    } catch (e) {
      console.error(e);
      setPhotos([]);
      setPageError(e instanceof Error ? e.message : 'Não foi possível abrir o álbum');
    } finally {
      setLoadingPhotos(false);
    }
  };

  const switchMediaFilter = async (filter: MediaFilter) => {
    setMediaFilter(filter);
    setVisibleMediaCount(INITIAL_MEDIA_COUNT);
    setSelectionMode(false);
    setSelectedPhotoIds(new Set());
    const expectedType = filter === "photos" ? "image" : "video";
    if (!isFaceSearchMode && selectedTour && !photos.some((item) => item.type === expectedType) && mediaCounts[filter] > 0) {
      setLoadingPhotos(true);
      try {
        await loadAlbumPage(selectedTour, filter, false);
      } catch (error) {
        setPageError(error instanceof Error ? error.message : "Não foi possível carregar as mídias");
      } finally {
        setLoadingPhotos(false);
      }
    }
  };

  const loadMoreMedia = async () => {
    if (!selectedTour || loadingMore) return;
    if (isFaceSearchMode) {
      setVisibleMediaCount((current) => Math.min(current + INITIAL_MEDIA_COUNT, activeMedia.length));
      return;
    }
    setLoadingMore(true);
    try {
      await loadAlbumPage(selectedTour, mediaFilter, true);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "Não foi possível carregar mais mídias");
    } finally {
      setLoadingMore(false);
    }
  };

  const captureAndSearch = async () => {
    if (!webcamRef.current || !selectedTour) return;
    const imageSrc = webcamRef.current.getScreenshot();
    if (!imageSrc) {
      setScanResult({ success: false, message: "A câmera ainda não está pronta. Use a opção de selfie abaixo." });
      return;
    }

    await searchFaceImage(imageSrc);
  };

  const searchFaceImage = async (imageSrc: string) => {
    if (!selectedTour) return;
    if (!biometricConsent) {
      setScanResult({ success: false, message: "Confirme a autorização para usar o reconhecimento facial." });
      return;
    }
    setScanning(true);
    setScanResult(null);
    setFaceAccessToken("");
    try {
      const res = await fetch('/api/ai/find-faces', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agendaId: selectedTour, imageBase64: imageSrc, biometricConsent: true })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Não foi possível analisar a selfie');
      
      if (data.matches && data.matches.length > 0) {
        const matches = data.matches.map((match: string | { id?: string; url?: string; download_url?: string; type?: string }, index: number) => ({
          id: typeof match === "string" ? `face-result-${index}` : String(match.id || `face-result-${index}`),
          aws_url: typeof match === "string" ? match : String(match.url || ""),
          download_url: typeof match === "string" ? match : String(match.download_url || match.url || ""),
          type: (typeof match !== "string" && match.type === "video" ? "video" : "image") as "image" | "video",
        }));
        const photoMatches = matches.filter((item: { type: string }) => item.type === "image").length;
        const videoMatches = matches.length - photoMatches;
        setPhotos(matches);
        setFaceAccessToken(String(data.accessToken || ""));
        setMediaFilter(photoMatches ? "photos" : "videos");
        setIsFaceSearchMode(true);
        setVisibleMediaCount(INITIAL_MEDIA_COUNT);
        setSelectionMode(false);
        setSelectedPhotoIds(new Set());
        const bestSimilarity = typeof data.matches[0] === "object" ? Number(data.matches[0]?.similarity || 0) : 0;
        setScanResult({ success: true, message: `Encontramos ${photoMatches} foto(s) e ${videoMatches} vídeo(s)${bestSimilarity ? ` · correspondência ${bestSimilarity.toFixed(0)}%` : ""}.` });
        setTimeout(() => setShowScanner(false), 2000);
      } else {
        setScanResult({ success: false, message: 'Nenhum rosto encontrado nesta trilha.' });
      }
    } catch (error) {
      setScanResult({ success: false, message: error instanceof Error ? error.message : 'Erro ao buscar rosto.' });
    } finally {
      setScanning(false);
    }
  };

  const handleSelfieFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 10_000_000) {
      setScanResult({ success: false, message: "Escolha uma selfie válida de até 10 MB." });
      event.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") void searchFaceImage(reader.result);
    };
    reader.readAsDataURL(file);
    event.target.value = "";
  };

  const logout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/album');
  };

  const handleBulkDownload = async (photoIds?: string[]) => {
    if (!selectedTour || downloadingAlbum) return;
    setDownloadingAlbum(true);
    try {
      const requestedIds = photoIds?.length
        ? photoIds
        : isFaceSearchMode
          ? activeMedia.map((photo) => photo.id)
          : undefined;
      const response = await fetch(`/api/album/${selectedTour}/download`, requestedIds?.length ? {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          photoIds: requestedIds,
          faceAccessToken: isFaceSearchMode ? faceAccessToken : undefined,
        }),
      } : { cache: 'no-store' });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error || 'Não foi possível baixar o álbum');
      }
      const blobUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = `${safeFilename(activeTour?.album_title || 'album-mais-trilha')}.zip`;
      link.click();
      URL.revokeObjectURL(blobUrl);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : 'Não foi possível baixar o álbum');
    } finally {
      setDownloadingAlbum(false);
    }
  };

  const downloadPhoto = async (photo: { id: string; aws_url: string; download_url?: string; type: "image" | "video" }, index: number) => {
    setDownloadingPhotoId(photo.id);
    try {
      const response = await fetch(photo.download_url || photo.aws_url);
      if (!response.ok) throw new Error('Falha ao baixar');
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = `mais-trilha-${photo.type === 'video' ? 'video' : 'foto'}-${String(index + 1).padStart(3, '0')}.${extensionFromType(blob.type, photo.type)}`;
      link.click();
      URL.revokeObjectURL(objectUrl);
    } catch {
      window.open(photo.download_url || photo.aws_url, '_blank', 'noopener,noreferrer');
    } finally {
      setDownloadingPhotoId(null);
    }
  };

  const toggleSelection = (photoId: string) => {
    setSelectedPhotoIds((current) => {
      const next = new Set(current);
      if (next.has(photoId)) next.delete(photoId);
      else next.add(photoId);
      return next;
    });
  };

  const selectAll = () => {
    setSelectedPhotoIds((current) => current.size === activeMedia.length
      ? new Set()
      : new Set(activeMedia.map((photo) => photo.id)));
  };

  const openScanner = () => {
    setScanResult(null);
    setCameraReady(false);
    setCameraError("");
    setBiometricConsent(false);
    setShowScanner(true);
  };


  const closeAlbum = () => {
    setSelectedTour(null);
    setPhotos([]);
    setAlbumStats(EMPTY_STATS);
    setMediaCounts({ photos: 0, videos: 0 });
    setNextOffsets({ photos: 0, videos: 0 });
    setHasMoreMedia({ photos: false, videos: false });
    setIsFaceSearchMode(false);
    setSelectionMode(false);
    setSelectedPhotoIds(new Set());
    setVisibleMediaCount(INITIAL_MEDIA_COUNT);
    setPageError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (loadingTours) {
    return <div className="flex min-h-screen items-center justify-center bg-[#F4F2ED]"><Loader2 className="h-9 w-9 animate-spin text-[#D96224]" /></div>;
  }

  return (
    <div className="min-h-screen bg-white font-sans text-[#10243A]">

      {/* Navbar */}
      <header className="sticky top-0 z-50 flex items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-xl sm:px-6">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-2xl bg-[#10243A] shadow-sm"><Images className="h-5 w-5 text-white" /></div>
          <div className="min-w-0">
            <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#D96224]">Mais Trilha Menos Estresse</p>
            <h1 className="max-w-[48vw] truncate text-sm font-black tracking-tight sm:max-w-sm sm:text-base">Fotos e vídeos</h1>
          </div>
        </div>

        <div className="flex min-w-0 items-center gap-2 sm:gap-4">
          <button onClick={() => router.push('/')} className="rounded-full p-2 text-slate-500 transition-colors hover:bg-white hover:text-[#10243A]" aria-label="Voltar ao site">
            <House className="w-5 h-5" />
          </button>
          <button onClick={logout} className="rounded-full p-2 text-slate-500 transition-colors hover:bg-white hover:text-red-600">
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-8">
        {pageError && (
          <div className="mb-5 flex items-start justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700">
            <span>{pageError}</span>
            <button type="button" onClick={() => setPageError('')} aria-label="Fechar aviso"><X className="h-4 w-4" /></button>
          </div>
        )}
        
        {!selectedTour ? (
          <section>
            <div className="mb-7 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-bold text-[#D96224]">Sua galeria</p>
                <h2 className="mt-1 text-3xl font-black tracking-tight text-[#10243A] sm:text-4xl">Seus álbuns</h2>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-500">Abra uma trilha para visualizar fotos e vídeos, encontrar seu rosto e baixar suas lembranças.</p>
              </div>
              <span className="w-fit rounded-full bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-500">{tours.length} {tours.length === 1 ? "álbum" : "álbuns"}</span>
            </div>

            {tours.length ? (
              <div className="grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4">
                {tours.map((tour) => (
                  <button key={tour.id} type="button" onClick={() => void handleSelectTour(tour.id)} className="group min-w-0 text-left">
                    <span className="relative block aspect-[4/3] overflow-hidden rounded-2xl bg-slate-100 shadow-sm ring-1 ring-black/5 transition duration-300 group-hover:-translate-y-1 group-hover:shadow-xl group-focus-visible:ring-4 group-focus-visible:ring-orange-200">
                      {tour.cover_url ? <img src={tour.cover_url} alt={`Capa de ${tour.album_title || tour.title}`} className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" /> : <span className="grid h-full w-full place-items-center bg-gradient-to-br from-[#10243A] to-[#234766]"><Images className="h-10 w-10 text-white/70" /></span>}
                      <span className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />
                      <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur-md"><Images className="h-3 w-3" /> {tour.media_count || 0} itens</span>
                      {tour.face_search_available ? <span className="absolute right-2.5 top-2.5 grid h-8 w-8 place-items-center rounded-full bg-white/90 text-[#D96224] shadow-sm" title="Reconhecimento facial disponível"><Camera className="h-4 w-4" /></span> : null}
                    </span>
                    <span className="mt-3 block truncate text-sm font-black text-[#10243A] sm:text-base">{tour.album_title || tour.title}</span>
                    <span className="mt-1 block text-xs font-medium text-slate-500">{formatAlbumDate(tour.date)}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="grid min-h-72 place-items-center rounded-3xl border border-dashed border-slate-200 bg-slate-50 px-6 text-center"><div><Images className="mx-auto h-11 w-11 text-slate-300" /><h3 className="mt-4 text-lg font-black">Nenhum álbum liberado</h3><p className="mt-1 max-w-md text-sm text-slate-500">Quando a equipe publicar as mídias de uma trilha que você comprou, o álbum aparecerá aqui.</p></div></div>
            )}
          </section>
        ) : (
          <>

        {activeTour && (
          <motion.section key={activeTour.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mb-5">
            <button type="button" onClick={closeAlbum} className="mb-5 inline-flex min-h-10 items-center gap-2 rounded-full px-1 pr-3 text-xs font-bold text-slate-600 transition hover:bg-slate-100"><span className="grid h-9 w-9 place-items-center rounded-full bg-slate-100"><ArrowLeft className="h-4 w-4" /></span> Todos os álbuns</button>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-xs font-bold text-slate-500"><CalendarDays className="h-4 w-4 text-[#D96224]" /> {formatAlbumDate(activeTour.date)}</p>
                <h2 className="mt-2 text-3xl font-black leading-tight tracking-tight text-[#10243A] sm:text-5xl">{activeTour.album_title || activeTour.title}</h2>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-500">{activeTour.album_description || "Fotos e vídeos desta aventura."}</p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                {faceSearchAvailable ? <button type="button" onClick={openScanner} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#D96224] px-4 text-xs font-black text-white shadow-sm transition hover:-translate-y-0.5"><Camera className="h-4 w-4" /> Encontrar meu rosto</button> : null}
                <button type="button" onClick={() => setSlideshowIndex(0)} disabled={!activeMedia.length} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#10243A] px-4 text-xs font-black text-white disabled:opacity-40"><Play className="h-4 w-4 fill-current" /> Apresentação</button>
              </div>
            </div>
          </motion.section>
        )}

        {!isFaceSearchMode && activeTour ? (
          <section className="mb-4 flex gap-3 rounded-2xl border border-blue-100 bg-blue-50/55 p-4">
            <div className="flex min-w-0 gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-[#10243A]"><ShieldCheck className="h-5 w-5" /></span>
              <div><h3 className="text-sm font-black">Galeria protegida</h3><p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-500">Paisagens e grupos com 6 ou mais pessoas ficam visíveis. Mídias pessoais aparecem somente depois que você usar o reconhecimento facial.</p></div>
            </div>
          </section>
        ) : null}

        <div className="sticky top-[4.5rem] z-30 mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white/95 p-2.5 shadow-[0_10px_30px_rgba(16,36,58,0.08)] backdrop-blur-xl">
          <div className="flex rounded-xl bg-slate-100 p-1">
            <button type="button" onClick={() => void switchMediaFilter("photos")} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-[10px] font-black transition ${mediaFilter === "photos" ? "bg-white text-[#10243A] shadow-sm" : "text-slate-500"}`}><Images className="h-3.5 w-3.5" /> Fotos <span className="text-slate-400">{isFaceSearchMode ? imageMedia.length : mediaCounts.photos}</span></button>
            <button type="button" onClick={() => void switchMediaFilter("videos")} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-[10px] font-black transition ${mediaFilter === "videos" ? "bg-white text-[#10243A] shadow-sm" : "text-slate-500"}`}><Film className="h-3.5 w-3.5" /> Vídeos <span className="text-slate-400">{isFaceSearchMode ? videoMedia.length : mediaCounts.videos}</span></button>
          </div>
          <div className="flex min-w-0 flex-1 justify-end gap-2 overflow-x-auto [scrollbar-width:none]">
            {isFaceSearchMode ? (
              <button onClick={() => handleSelectTour(selectedTour!)} className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-[10px] font-black"><Filter className="h-3.5 w-3.5" /> Álbum completo</button>
            ) : null}
            {activeMedia.length ? (
              <button onClick={() => { setSelectionMode((current) => !current); setSelectedPhotoIds(new Set()); }} className={`inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border px-3 text-[10px] font-black ${selectionMode ? 'border-[#D96224] bg-orange-50 text-[#B94D18]' : 'border-slate-200 bg-white'}`} aria-label="Selecionar mídias">{selectionMode ? <CheckSquare className="h-4 w-4" /> : <Square className="h-4 w-4" />} Selecionar</button>
            ) : null}
            {!isFaceSearchMode && faceSearchAvailable ? <button onClick={openScanner} className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#D96224] px-3 text-[10px] font-black text-white"><Camera className="h-3.5 w-3.5" /> Reconhecer rosto</button> : null}
            {selectionMode ? <button onClick={selectAll} className="h-10 shrink-0 rounded-xl border border-slate-200 bg-white px-3 text-[10px] font-black">{selectedPhotoIds.size === activeMedia.length ? 'Limpar' : 'Todas'}</button> : null}
            {activeMedia.length > 0 ? <button onClick={() => void handleBulkDownload(selectionMode ? Array.from(selectedPhotoIds) : undefined)} disabled={downloadingAlbum || (selectionMode && !selectedPhotoIds.size)} className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#10243A] px-3 text-[10px] font-black text-white disabled:opacity-50" aria-label={selectionMode ? 'Baixar seleção' : 'Baixar álbum'}>{downloadingAlbum ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Baixar</button> : null}
          </div>
        </div>

        {/* Gallery Grid */}
        {loadingPhotos ? (
          <div className="flex h-64 flex-col items-center justify-center text-slate-400">
            <Loader2 className="w-8 h-8 animate-spin mb-4 text-[#F17B37]" />
            <p className="font-bold">Carregando memórias...</p>
          </div>
        ) : activeMedia.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center rounded-[1.75rem] border border-black/5 bg-white px-6 text-center text-slate-500 shadow-sm">
            <Camera className="mb-4 h-10 w-10 text-[#D96224]" />
            <p className="text-lg font-black text-[#10243A]">
              {faceSearchAvailable && !isFaceSearchMode ? 'Suas mídias pessoais estão protegidas' : mediaFilter === "videos" ? 'Nenhum vídeo disponível' : tours.length ? 'Nenhuma foto disponível' : 'Nenhum álbum liberado ainda'}
            </p>
            <p className="mt-1 max-w-md text-sm leading-relaxed">
              {faceSearchAvailable && !isFaceSearchMode
                ? 'Use uma selfie para encontrar com privacidade as fotos e os vídeos em que você aparece.'
                : tours.length
                  ? 'Aguarde a equipe enviar as fotos e os vídeos desta trilha.'
                  : 'Quando a equipe publicar as mídias de uma trilha que você comprou, o álbum aparecerá aqui automaticamente.'}
            </p>
            {faceSearchAvailable && !isFaceSearchMode ? <button type="button" onClick={openScanner} className="mt-5 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#D96224] px-5 text-sm font-black text-white"><Camera className="h-4 w-4" /> Encontrar minhas mídias</button> : null}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 sm:gap-2 lg:grid-cols-4 xl:grid-cols-5">
            {visiblePhotos.map((photo, idx) => {
              const selected = selectedPhotoIds.has(photo.id);
              return (
                <article key={photo.id} className={`group relative aspect-square overflow-hidden rounded-xl bg-slate-100 ring-offset-2 transition ${selected ? "ring-4 ring-[#D96224]" : "ring-1 ring-black/5"}`}>
                  <button type="button" onClick={() => selectionMode ? toggleSelection(photo.id) : setSlideshowIndex(idx)} className="absolute inset-0 h-full w-full" aria-label={selectionMode ? `${selected ? "Desmarcar" : "Selecionar"} mídia ${idx + 1}` : `Visualizar ${photo.type === "video" ? "vídeo" : "foto"} ${idx + 1}`}>
                    {photo.type === "video" ? <video src={photo.aws_url} muted playsInline preload="metadata" className="h-full w-full object-cover" /> : <Image src={photo.aws_url} alt={`Foto ${idx + 1}`} fill sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw" quality={72} className="object-cover transition duration-300 group-hover:scale-[1.02]" />}
                    <span className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-black/10 opacity-60 transition group-hover:opacity-100" />
                    {photo.type === "video" ? <span className="absolute inset-0 grid place-items-center"><span className="grid h-11 w-11 place-items-center rounded-full bg-black/55 text-white shadow-lg backdrop-blur-sm"><Play className="h-5 w-5 fill-current" /></span></span> : null}
                  </button>
                  {selectionMode ? <span className={`pointer-events-none absolute left-2 top-2 grid h-8 w-8 place-items-center rounded-full border-2 border-white shadow-md ${selected ? "bg-[#D96224] text-white" : "bg-black/30 text-transparent"}`}><CheckCircle2 className="h-4 w-4" /></span> : null}
                  <button type="button" onClick={() => void downloadPhoto(photo, idx)} className="absolute right-2 top-2 grid h-9 w-9 place-items-center rounded-full bg-white/90 text-[#10243A] opacity-100 shadow-md backdrop-blur-md transition sm:opacity-0 sm:group-hover:opacity-100" aria-label={`Baixar ${photo.type === "video" ? "vídeo" : "foto"} ${idx + 1}`}>
                    {downloadingPhotoId === photo.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                  </button>
                  <span className="pointer-events-none absolute bottom-2 left-2 rounded-full bg-black/55 px-2 py-1 text-[9px] font-bold text-white backdrop-blur-sm">{photo.type === "video" ? "Vídeo" : "Foto"}</span>
                </article>
              );
            })}
          </div>
        )}
        {!loadingPhotos && (hasMoreMedia[mediaFilter] || (isFaceSearchMode && activeMedia.length > INITIAL_MEDIA_COUNT)) ? (
          <div className="mt-5 flex justify-center">
            {!isFaceSearchMode || visibleMediaCount < activeMedia.length ? (
              <button type="button" onClick={() => void loadMoreMedia()} disabled={loadingMore} className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 text-xs font-black text-[#10243A] shadow-sm disabled:opacity-60">
                {loadingMore ? <Loader2 className="h-4 w-4 animate-spin" /> : <ChevronDown className="h-4 w-4" />} {loadingMore ? "Carregando" : "Carregar mais"}
              </button>
            ) : (
              <button type="button" onClick={() => { setVisibleMediaCount(INITIAL_MEDIA_COUNT); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 text-xs font-black text-[#10243A]">
                <ChevronUp className="h-4 w-4" /> Recolher galeria
              </button>
            )}
          </div>
        ) : null}
          </>
        )}
      </main>

      {/* Face Scanner Modal */}
      <AnimatePresence>
        {showScanner && (
          <motion.div 
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-end justify-center bg-[#10243A]/75 p-3 backdrop-blur-md sm:items-center sm:p-4"
          >
            <motion.div initial={{ y: 32, scale: 0.98 }} animate={{ y: 0, scale: 1 }} exit={{ y: 32, scale: 0.98 }} className="relative w-full max-w-sm overflow-hidden rounded-[2rem] bg-[#F8F6F1] text-[#10243A] shadow-2xl">
              <button 
                onClick={() => setShowScanner(false)} 
                className="absolute right-3 top-3 z-20 grid h-9 w-9 place-items-center rounded-full bg-white text-slate-500 shadow-sm"
              >
                <X className="h-5 w-5" />
              </button>

              <div className="border-b border-black/5 bg-white px-5 py-4 text-center">
                <h3 className="text-lg font-black">Encontre suas fotos e vídeos</h3>
                <p className="mt-1 text-[11px] font-medium text-slate-500">Rosto de frente · boa luz · sem óculos escuros</p>
              </div>

              <div className="relative mx-auto aspect-[4/5] max-h-[54vh] w-full overflow-hidden bg-black">
                <FaceCamera
                  cameraRef={webcamRef}
                  onReady={() => { setCameraReady(true); setCameraError(""); }}
                  onError={() => { setCameraReady(false); setCameraError("Não foi possível abrir a câmera neste navegador."); }}
                />

                {!cameraReady && !scanning ? (
                  <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#071829] px-8 text-center">
                    {cameraError ? <AlertCircle className="mb-3 h-10 w-10 text-orange-300" /> : <Loader2 className="mb-3 h-9 w-9 animate-spin text-orange-300" />}
                    <p className="text-sm font-black">{cameraError || "Solicitando acesso à câmera..."}</p>
                    <p className="mt-1 text-[10px] leading-relaxed text-white/50">Permita o uso da câmera ou tire uma selfie usando o botão abaixo.</p>
                  </div>
                ) : null}

                <div className="pointer-events-none absolute inset-[12%_19%] rounded-[45%] border-2 border-white/80 shadow-[0_0_0_999px_rgba(0,0,0,0.24)]" />
                
                {/* Result Overlay */}
                <AnimatePresence>
                  {scanResult && (
                    <motion.div 
                      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                      className={`absolute inset-0 flex flex-col items-center justify-center p-6 text-center backdrop-blur-md ${scanResult.success ? 'bg-emerald-950/82' : 'bg-red-950/82'}`}
                    >
                      {scanResult.success ? <CheckCircle2 className="mb-3 h-14 w-14 text-emerald-300" /> : <AlertCircle className="mb-3 h-14 w-14 text-red-300" />}
                      <p className="max-w-xs text-base font-black">{scanResult.message}</p>
                      {!scanResult.success ? <p className="mt-2 text-[11px] text-white/60">Tente novamente olhando diretamente para a câmera.</p> : null}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div className="p-4">
                <label className="mb-3 flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left">
                  <input
                    type="checkbox"
                    checked={biometricConsent}
                    onChange={(event) => setBiometricConsent(event.target.checked)}
                    disabled={scanning}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#D96224]"
                  />
                  <span className="text-[10px] font-semibold leading-relaxed text-slate-600">
                    Autorizo a análise temporária desta selfie pela AWS Rekognition para localizar minhas mídias neste álbum. A selfie não é incluída no álbum nem usada para publicidade.
                  </span>
                </label>
                {scanning ? (
                  <div className="mb-3">
                    <p className="text-center text-xs font-black text-[#10243A]">{["Validando selfie", "Comparando rostos", "Organizando resultados"][scanStep]}</p>
                    <div className="mt-2 flex justify-center gap-1.5">{[0, 1, 2].map((step) => <span key={step} className={`h-1.5 rounded-full transition-all ${step <= scanStep ? "w-7 bg-[#D96224]" : "w-1.5 bg-slate-200"}`} />)}</div>
                  </div>
                ) : null}
                <button
                  onClick={() => scanResult && !scanResult.success ? setScanResult(null) : void captureAndSearch()}
                  disabled={scanning || Boolean(scanResult?.success) || !cameraReady || !biometricConsent}
                  className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#D96224] px-4 text-sm font-black text-white disabled:opacity-50"
                >
                  {scanning ? <Loader2 className="h-5 w-5 animate-spin" /> : <Camera className="h-5 w-5" />}
                  {scanning ? "Procurando suas mídias" : scanResult ? "Tentar novamente" : "Tirar selfie e buscar"}
                </button>
                <input ref={selfieInputRef} type="file" accept="image/*" capture="user" onChange={handleSelfieFile} className="hidden" />
                {!scanResult?.success ? (
                  <button type="button" disabled={scanning || !biometricConsent} onClick={() => selfieInputRef.current?.click()} className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-black text-[#10243A] disabled:opacity-50">
                    <Camera className="h-4 w-4" /> Abrir câmera do celular
                  </button>
                ) : null}
                <p className="mt-2 text-center text-[9px] font-bold text-slate-400">A selfie não é salva no álbum.</p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Slideshow Fullscreen */}
      {slideshowIndex !== null && (
        <SlideshowViewer 
          photos={activeMedia.map(p => ({ url: p.aws_url, type: p.type }))}
          initialIndex={slideshowIndex} 
          onClose={() => setSlideshowIndex(null)} 
          title={activeTour?.album_title || activeTour?.title || "Álbum da trilha"}
        />
      )}
    </div>
  );
}

function formatAlbumDate(value: string) {
  if (!value) return "Data não informada";
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

function extensionFromType(contentType: string, mediaType: "image" | "video") {
  if (contentType.includes("png")) return "png";
  if (contentType.includes("webp")) return "webp";
  if (contentType.includes("quicktime")) return "mov";
  if (contentType.includes("mp4")) return "mp4";
  return mediaType === "video" ? "mp4" : "jpg";
}

function safeFilename(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 90) || "album-mais-trilha";
}
