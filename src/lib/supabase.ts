/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

import { createClient } from "@/utils/supabase/client";

type BrowserSupabaseClient = ReturnType<typeof createClient>;

let browserClient: BrowserSupabaseClient | null = null;

/**
 * Creates the public Supabase client only when browser code actually uses it.
 *
 * Next.js evaluates client-module imports while prerendering public pages. A
 * client created at module scope made the whole deployment fail before any
 * page could render if a Vercel environment had not received the public
 * Supabase URL/key yet. Deferring creation keeps prerendering independent from
 * that runtime configuration while preserving the same client instance for
 * all browser interactions.
 */
export function getSupabaseClient(): BrowserSupabaseClient {
  if (typeof window === "undefined") {
    throw new Error("O cliente Supabase público só pode ser usado no navegador.");
  }

  browserClient ??= createClient();
  return browserClient;
}

/**
 * Compatibility facade for existing client components. Property access is
 * deferred so importing this module during a server prerender has no side
 * effect. Methods remain bound to the real Supabase client when invoked.
 */
export const supabase = new Proxy({} as BrowserSupabaseClient, {
  get(_target, property) {
    const client = getSupabaseClient();
    const value = Reflect.get(client, property);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
