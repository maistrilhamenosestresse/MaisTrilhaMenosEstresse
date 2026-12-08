"use client";
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { AGENDA_PUBLIC_COLUMNS } from "@/lib/agenda-columns";

export type Adventure = {
  id: string; title: string; date: string; price: number;
  images?: string[]; flyer_url?: string | null; meeting_point?: string;
  max_capacity?: number; reserved_count?: number; difficulty?: string;
  accepted_payment_methods?: string[]; taxa_gratis?: boolean;
  duration_hours?: number; distance_km?: number;
  infinitepay_options?: import("@/lib/infinitepay-sale-options").SaleOptions | null;
};
export function useAdventures(initial: Adventure[] = []) {
  const [adventures, setAdventures] = useState<Adventure[]>(initial);
  const [loading, setLoading] = useState(initial.length === 0);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    async function load() {
      if (!initial.length || attempt > 0) setLoading(true); setError('');
      try {
        const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
        const { data, error: queryError } = await supabase.from('agendas').select(AGENDA_PUBLIC_COLUMNS).gte('date', today).order('date', { ascending: true }).abortSignal(controller.signal);
        if (queryError) throw queryError;
        const baseAdventures = (data || []).map((item) => ({ ...item, reserved_count: 0 }));
        if (active) {
          setAdventures(baseAdventures);
          setLoading(false);
        }
        let reservedByAgenda: Record<string, number> = {};
        try {
          const response = await fetch('/api/agendas/availability', { cache: 'no-store', signal: controller.signal });
          if (response.ok) {
            const availability = await response.json();
            reservedByAgenda = availability.reservedByAgenda || {};
          }
        } catch {
          // A agenda e suas fotos continuam visíveis se a contagem de vagas estiver
          // momentaneamente indisponível. O checkout revalida vagas no servidor.
        }
        if (active && Object.keys(reservedByAgenda).length) {
          setAdventures(baseAdventures.map((item) => ({ ...item, reserved_count: reservedByAgenda[item.id] || 0 })));
        }
      } catch { if (active) setError('Não conseguimos consultar as aventuras agora. Tente novamente.'); }
      finally { clearTimeout(timeout); if (active) setLoading(false); }
    }
    void load();
    return () => { active = false; clearTimeout(timeout); controller.abort(); };
  }, [attempt]);
  return { adventures, loading, error, retry };
}
