/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

import "server-only";

import { NextResponse } from "next/server";

const DEFAULT_MAX_BODY_BYTES = 1_000_000;

export async function readJsonBody<T>(request: Request, maxBytes = DEFAULT_MAX_BODY_BYTES): Promise<
  | { data: T; response?: never }
  | { data?: never; response: NextResponse }
> {
  const contentLength = Number(request.headers.get("content-length") || 0);

  if (contentLength > maxBytes) {
    return {
      response: NextResponse.json({ error: "Payload excede o limite permitido" }, { status: 413 }),
    };
  }

  try {
    return { data: await request.json() as T };
  } catch {
    return {
      response: NextResponse.json({ error: "JSON inválido" }, { status: 400 }),
    };
  }
}

export function assertSameOrigin(request: Request): NextResponse | null {
  const origin = request.headers.get("origin");
  if (!origin) return null;

  let originUrl: URL;
  try {
    originUrl = new URL(origin);
  } catch {
    return NextResponse.json({ error: "Origem não permitida" }, { status: 403 });
  }

  const requestUrl = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || requestUrl.protocol.replace(":", "");
  const allowedOrigins = new Set([requestUrl.origin]);
  if (forwardedHost) allowedOrigins.add(`${forwardedProto}://${forwardedHost}`);

  for (const configured of [process.env.NEXT_PUBLIC_SITE_URL, process.env.NEXT_PUBLIC_BASE_URL]) {
    if (!configured) continue;
    try { allowedOrigins.add(new URL(configured).origin); } catch { /* configuração inválida não autoriza origem */ }
  }

  // O servidor de desenvolvimento pode construir request.url com "localhost"
  // mesmo quando o navegador foi aberto via 127.0.0.1 (ou vice-versa).
  if (process.env.NODE_ENV !== "production" && ["localhost", "127.0.0.1"].includes(originUrl.hostname)) {
    const requestPort = requestUrl.port || (requestUrl.protocol === "https:" ? "443" : "80");
    const originPort = originUrl.port || (originUrl.protocol === "https:" ? "443" : "80");
    if (requestPort === originPort && ["localhost", "127.0.0.1"].includes(requestUrl.hostname)) return null;
  }

  if (!allowedOrigins.has(originUrl.origin)) {
    return NextResponse.json({ error: "Origem não permitida" }, { status: 403 });
  }

  return null;
}
