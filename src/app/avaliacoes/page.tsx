/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Star, MessageCircle, X, CheckCircle, ChevronLeft, ChevronRight, Loader2, MapPin, SlidersHorizontal } from "lucide-react";

import { supabase } from "@/lib/supabase";
import { AdventureInvitation, PhotoStack } from "@/components/site/Editorial";

export default function AvaliacoesPage() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [hoveredRating, setHoveredRating] = useState(0);
  const [name, setName] = useState("");
  const [trailName, setTrailName] = useState("");
  const [comment, setComment] = useState("");
  
  const [agendas, setAgendas] = useState<any[]>([]);
  const [avaliacoes, setAvaliacoes] = useState<any[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [trailFilter, setTrailFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState<"recent" | "rating">("recent");
  const [expandedReviews, setExpandedReviews] = useState<Set<string>>(new Set());
  const ITEMS_PER_PAGE = 6;

  const renderComment = (comment: string) => {
    const match = comment.match(/^\[Trilha:\s*(.*?)\]\n?([\s\S]*)$/);
    if (match) {
      return { trail: match[1], actualComment: match[2].trim() };
    }
    return { trail: null, actualComment: comment };
  };

const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState(false);

  useEffect(() => {
    async function fetchData() {
      // Busca Agendas (apenas passadas ou todas para permitir avaliação de trilhas já feitas)
      const { data: agendasData } = await supabase
        .from('agendas')
        .select('id, title, date')
        .order('date', { ascending: false });
        
      if (agendasData) {
        setAgendas(agendasData);
      }

      // Busca Avaliações Aprovadas
      const { data: avaliacoesData } = await supabase
        .from('avaliacoes')
        .select(`
          *,
          agendas ( title )
        `)
        .eq('approved', true)
        .order('created_at', { ascending: false });

      if (avaliacoesData) {
        setAvaliacoes(avaliacoesData);
      }
      
      setIsLoading(false);
    }
    fetchData();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    
    try {
      const { error } = await supabase.from('avaliacoes').insert([{
        name: name,
        rating: rating,
        comment: trailName.trim() ? `[Trilha: ${trailName}]\n${comment}` : comment,
        approved: false // Vai pro painel admin
      }]);

      if (error) throw error;

      setSuccessMessage(true);
      setTimeout(() => {
        setIsModalOpen(false);
        setSuccessMessage(false);
        setName("");
        setComment("");
        setRating(5);
        setTrailName("");
      }, 3000);
      
    } catch (err: any) {
      alert("Erro ao enviar avaliação: " + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const getInitials = (fullName: string) => {
    const names = fullName.trim().split(' ');
    if (names.length >= 2) {
      return (names[0][0] + names[names.length - 1][0]).toUpperCase();
    }
    return fullName.substring(0, 2).toUpperCase();
  };

  const getReviewTrail = (review: any) => {
    const parsed = renderComment(review.comment || "");
    return parsed.trail || review.agendas?.title || "";
  };

  const visibleReviews = avaliacoes
    .filter((review) => trailFilter === "all" || getReviewTrail(review) === trailFilter)
    .sort((a, b) => {
      if (sortOrder === "rating") return Number(b.rating || 0) - Number(a.rating || 0);
      return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
    });

  const trailOptions = Array.from(new Set([
    ...agendas.map((agenda) => agenda.title).filter(Boolean),
    ...avaliacoes.map(getReviewTrail).filter(Boolean),
  ])).sort((a, b) => a.localeCompare(b, "pt-BR"));

  const toggleExpanded = (id: string) => {
    setExpandedReviews((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const colors = [
    'from-[#F17B37] to-purple-600',
    'from-[#25D366] to-teal-600',
    'from-pink-500 to-orange-400',
    'from-blue-500 to-cyan-500',
    'from-yellow-400 to-orange-500'
  ];

  return (
    <div className="site-page min-h-screen bg-[#F4F1E9] text-[#132431] font-sans selection:bg-[#F17B37] selection:text-[#132431] pb-20 overflow-hidden relative">
      <header className="site-container site-review-hero">
        <div>
          <p className="site-eyebrow">HISTÓRIAS REAIS</p>
          <h1>Histórias de<br />quem foi <span>além.</span></h1>
          <p>A melhor forma de conhecer uma aventura é pela voz de quem já a viveu.</p>
          <button onClick={() => setIsModalOpen(true)} className="site-button"><MessageCircle className="h-5 w-5" /> Deixar minha avaliação</button>
        </div>
        <div className="site-review-photo-wrap">
          <PhotoStack />
          <p className="site-review-note" aria-hidden="true">Cada trilha<br />vira história.<i /></p>
        </div>
      </header>

      {/* Filtros e mural de depoimentos aprovados */}
      <div className="site-container site-review-list relative z-10">
        {isLoading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="h-10 w-10 animate-spin text-[#F17B37]" />
          </div>
        ) : avaliacoes.length === 0 ? (
          <div className="text-center py-20 bg-white border border-[#DEDCD4] rounded-[2rem] ">
            <Star className="h-12 w-12 text-gray-600 mx-auto mb-4" />
            <h2 className="text-xl font-bold text-[#132431] mb-2">Seja o primeiro a avaliar!</h2>
            <p className="text-[#53615D]">Nenhuma avaliação foi aprovada ainda.</p>
          </div>
        ) : (() => {
            const totalPages = Math.max(1, Math.ceil(visibleReviews.length / ITEMS_PER_PAGE));
            const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
            const currentAvaliacoes = visibleReviews.slice(startIndex, startIndex + ITEMS_PER_PAGE);
            
            return (
              <>
                <div className="site-review-filters" aria-label="Filtros das avaliações">
                  <div className="site-review-filter-title"><SlidersHorizontal size={18} /> Encontre relatos</div>
                  <label>
                    <span>Aventura</span>
                    <select value={trailFilter} onChange={(event) => { setTrailFilter(event.target.value); setCurrentPage(1); }}>
                      <option value="all">Todas as aventuras</option>
                      {trailOptions.map((trail) => <option key={trail} value={trail}>{trail}</option>)}
                    </select>
                  </label>
                  <label>
                    <span>Ordenar</span>
                    <select value={sortOrder} onChange={(event) => { setSortOrder(event.target.value as "recent" | "rating"); setCurrentPage(1); }}>
                      <option value="recent">Mais recentes</option>
                      <option value="rating">Melhores notas</option>
                    </select>
                  </label>
                  <p aria-live="polite">{visibleReviews.length} {visibleReviews.length === 1 ? "história encontrada" : "histórias encontradas"}</p>
                </div>

                {visibleReviews.length === 0 ? (
                  <div className="site-review-empty">
                    <h2>Nenhum relato neste filtro.</h2>
                    <p>Escolha outra aventura para continuar explorando as histórias.</p>
                    <button type="button" className="site-button-secondary" onClick={() => setTrailFilter("all")}>Ver todas</button>
                  </div>
                ) : <div className="site-review-grid columns-1 md:columns-2 lg:columns-3 gap-6 space-y-6">
                  {currentAvaliacoes.map((av, index) => {
                    const { trail, actualComment } = renderComment(av.comment);
                    const reviewId = String(av.id);
                    const isLong = actualComment.length > 260;
                    const isExpanded = expandedReviews.has(reviewId);
                    const displayedComment = isLong && !isExpanded ? `${actualComment.slice(0, 257).trimEnd()}…` : actualComment;
                    return (
                      <motion.div 
                        key={av.id}
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: index * 0.1 }}
                        className="bg-white border border-[#DEDCD4] p-6 md:p-8 rounded-2xl break-inside-avoid hover:bg-[#EBE8E0] transition-colors"
                      >
                        <div className="flex justify-between items-start mb-4">
                          <div className="flex gap-1 text-[#F17B37]">
                            {[...Array(5)].map((_, i) => (
                              <Star key={i} className={`h-4 w-4 ${i < av.rating ? 'fill-current' : 'text-gray-600'}`} />
                            ))}
                          </div>
                        </div>
                        
                        {trail && (
                          <div className="inline-flex items-center gap-2 mb-4 px-3 py-1.5 rounded-lg bg-[#F17B37]/10 border border-[#F17B37]/20 text-[#F17B37]">
                            <MapPin className="h-4 w-4" />
                            <span className="text-sm font-bold">{trail}</span>
                          </div>
                        )}
                        
                        <p className="text-[#132431] text-lg italic leading-relaxed mb-2">
                          "{displayedComment}"
                        </p>
                        {isLong && <button type="button" className="site-review-read-more" onClick={() => toggleExpanded(reviewId)} aria-expanded={isExpanded}>{isExpanded ? "Ler menos" : "Ler mais"}</button>}
                        <div className="flex items-center gap-4">
                          <div className={`h-12 w-12 rounded-full bg-gradient-to-tr ${colors[index % colors.length]} flex items-center justify-center text-xl font-bold`}>
                            {getInitials(av.name)}
                          </div>
                          <div>
                            <p className="font-bold text-[#132431]">{av.name}</p>
                            {av.agendas && !trail && (
                              <p className="text-sm text-gray-500 flex items-center gap-1">
                                <MapPin className="h-3 w-3" /> {av.agendas.title}
                              </p>
                            )}
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>}
                
                {totalPages > 1 && (
                  <div className="flex justify-center items-center gap-2 mt-12">
                    <button 
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))} 
                      disabled={currentPage === 1} 
                      className="p-2.5 rounded-xl bg-white border border-[#DEDCD4] text-[#132431] disabled:opacity-30 hover:bg-[#EBE8E0] transition"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    {[...Array(totalPages)].map((_, i) => (
                       <button 
                        key={i} 
                        onClick={() => setCurrentPage(i + 1)} 
                        className={`w-10 h-10 rounded-xl font-bold transition ${currentPage === i + 1 ? 'bg-[#F17B37] text-[#132431] shadow-[0_0_15px_rgba(241,123,55,0.4)]' : 'bg-white border border-[#DEDCD4] text-[#53615D] hover:bg-[#EBE8E0]'}`}
                       >
                         {i + 1}
                       </button>
                    ))}
                    <button 
                      onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} 
                      disabled={currentPage === totalPages} 
                      className="p-2.5 rounded-xl bg-white border border-[#DEDCD4] text-[#132431] disabled:opacity-30 hover:bg-[#EBE8E0] transition"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                  </div>
                )}
              </>
            );
          })()
        }
      </div>

      <AdventureInvitation />
      {/* Modal de Avaliação */}
      <AnimatePresence>
        {isModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80  px-4"
          >
            <motion.div
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="bg-white border border-[#DEDCD4] rounded-2xl p-6 md:p-8 max-w-lg w-full relative shadow-sm overflow-y-auto max-h-[90vh] custom-scrollbar"
            >
              <button
                onClick={() => setIsModalOpen(false)}
                className="absolute top-6 right-6 text-[#53615D] hover:text-[#132431] bg-white hover:bg-[#EBE8E0] p-2 rounded-full transition"
              >
                <X className="h-5 w-5" />
              </button>

              <h2 className="text-3xl font-black mb-2 text-[#132431]">Deixe sua Avaliação</h2>
              <p className="text-[#53615D] mb-6">Conte-nos como foi a sua experiência com o Mais Trilha.</p>

              {successMessage ? (
                <div className="bg-[#25D366]/20 border border-[#25D366]/40 p-8 rounded-2xl text-center">
                  <CheckCircle className="h-16 w-16 text-[#25D366] mx-auto mb-4" />
                  <h3 className="text-xl font-bold text-[#132431] mb-2">Muito Obrigado!</h3>
                  <p className="text-[#53615D]">Sua avaliação foi enviada e está em análise pela nossa equipe. Em breve ela aparecerá no site!</p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-5">
                  <div>
                    <label className="block text-xs font-bold text-[#53615D] mb-2 uppercase tracking-wider">Sua Nota</label>
                    <div className="flex gap-2">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onMouseEnter={() => setHoveredRating(star)}
                          onMouseLeave={() => setHoveredRating(0)}
                          onClick={() => setRating(star)}
                          className="transition-transform hover:scale-110 focus:outline-none"
                        >
                          <Star
                            className={`h-10 w-10 ${
                              star <= (hoveredRating || rating)
                                ? "fill-[#F17B37] text-[#F17B37]"
                                : "text-gray-600"
                            } transition-colors duration-200`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#53615D] mb-2 uppercase tracking-wider">Seu Nome</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full bg-white border border-[#DEDCD4] rounded-xl px-4 py-3 text-[#132431] focus:outline-none focus:border-[#F17B37] transition-colors"
                      placeholder="Como você quer ser chamado?"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-xs font-bold text-[#53615D] mb-2 uppercase tracking-wider">Qual trilha você fez?</label>
                    <input
                      type="text"
                      placeholder="Ex: Pico da Bandeira"
                      value={trailName}
                      onChange={(e) => setTrailName(e.target.value)}
                      className="w-full bg-white border border-[#DEDCD4] rounded-xl px-4 py-3 text-[#132431] focus:outline-none focus:border-[#F17B37] transition-colors"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#53615D] mb-2 uppercase tracking-wider">Como foi a experiência?</label>
                    <textarea
                      required
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      rows={3}
                      className="w-full bg-white border border-[#DEDCD4] rounded-xl px-4 py-3 text-[#132431] focus:outline-none focus:border-[#F17B37] transition-colors resize-none"
                      placeholder="Escreva seu depoimento aqui..."
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full bg-[#F17B37] hover:bg-[#e06925] disabled:opacity-50 text-[#132431] px-8 py-4 rounded-xl font-bold text-lg transition-all shadow-[0_0_20px_rgba(241,123,55,0.3)] hover:shadow-[0_0_30px_rgba(241,123,55,0.5)] flex items-center justify-center gap-2 mt-2"
                  >
                    {isSubmitting ? <Loader2 className="h-5 w-5 animate-spin" /> : <><CheckCircle className="h-5 w-5" /> Enviar para Aprovação</>}
                  </button>
                  <p className="text-xs text-gray-500 text-center mt-2">
                    Sua avaliação será revisada para garantir que nossas políticas sejam cumpridas.
                  </p>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
