/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

"use client";

import { useEffect } from "react";

const LEGACY_STORAGE_KEYS = ["mt-pwa-version", "mt-offline:v3"];

export default function LegacyPwaCleanup() {
  useEffect(() => {
    void (async () => {
      if ("serviceWorker" in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.allSettled(registrations.map((registration) => registration.unregister()));
      }

      if ("caches" in window) {
        const cacheNames = await caches.keys();
        await Promise.allSettled(
          cacheNames
            .filter((name) => name.startsWith("mt-pwa-"))
            .map((name) => caches.delete(name)),
        );
      }

      LEGACY_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
    })();
  }, []);

  return null;
}
