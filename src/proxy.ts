/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

import { NextResponse, type NextRequest } from 'next/server';
import { checkoutMaintenanceEnabled } from '@/lib/checkout-maintenance';
import { updateSession } from '@/utils/supabase/middleware';

export async function proxy(request: NextRequest) {
  if (checkoutMaintenanceEnabled() && /^\/(checkout|carrinho)(\/|$)/.test(request.nextUrl.pathname)) {
    const response = NextResponse.redirect(new URL("/compras-em-manutencao", request.url), 307);
    response.headers.set("Cache-Control", "no-store");
    return response;
  }
  return updateSession(request);
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
