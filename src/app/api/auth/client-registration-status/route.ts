/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

import { NextResponse } from "next/server";
import { emailLookupPattern } from "@/lib/email-lookup";
import { assertSameOrigin, readJsonBody } from "@/lib/server/request";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { getAdminEmails } from "@/lib/server/env";

export async function POST(request: Request) {
  const rateLimit = await enforceRateLimit(request, "client-registration-status", 10, 600);
  if (rateLimit) return rateLimit;
  const originError = assertSameOrigin(request);
  if (originError) return originError;

  const parsed = await readJsonBody<{ email?: string }>(request, 10_000);
  if (parsed.response) return parsed.response;
  const email = parsed.data.email?.trim().toLowerCase();
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
    return NextResponse.json({ registered: false });
  }

  // Administradores entram pelo mesmo fluxo de código, sem revelar quais e-mails são admin.
  if (getAdminEmails().includes(email)) {
    return NextResponse.json({ registered: true });
  }
  const pattern = emailLookupPattern(email);
  if (!pattern) return NextResponse.json({ registered: false });

  const supabase = createSupabaseAdmin();
  const { data: client, error } = await supabase
    .from("clients")
    .select("id")
    .ilike("email", pattern)
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("Falha ao verificar cadastro para o checkout:", error.message);
    return NextResponse.json({ error: "Não foi possível verificar o cadastro agora." }, { status: 500 });
  }

  return NextResponse.json({ registered: Boolean(client) });
}
