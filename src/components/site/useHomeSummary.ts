"use client";

import { useCallback, useEffect, useState } from "react";

export type HomeSummary = {
  stats: { adventurers: number; destinations: number; averageRating: number | null; reviewCount: number };
  featured: Array<{ id: string; title: string; date: string; description: string; image: string | null }>;
};

export function useHomeSummary() {
  const [summary, setSummary] = useState<HomeSummary | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/home/summary", { cache: "no-store" });
      if (!response.ok) throw new Error("summary unavailable");
      setSummary(await response.json());
      setError("");
    } catch {
      setError("Os indicadores serão atualizados assim que a conexão for restabelecida.");
    }
  }, []);

  useEffect(() => {
    void load();
    const interval = window.setInterval(() => void load(), 60_000);
    const refreshVisible = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", refreshVisible);
    return () => { window.clearInterval(interval); document.removeEventListener("visibilitychange", refreshVisible); };
  }, [load]);
  return { summary, error, retry: load };
}
