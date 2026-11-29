import { NextResponse } from "next/server";
import { readJsonBody } from "@/lib/server/request";
import { recordOperationalEvent } from "@/lib/server/ai-operations";
export async function POST(request: Request) {
  const parsed = await readJsonBody<{ path?: string; receiptId?: string }>(request, 10_000); if (parsed.response) return parsed.response;
  const path = String(parsed.data.path || "").slice(0, 500); const receiptId = String(parsed.data.receiptId || "").slice(0, 100);
  if (!path.startsWith("/") || !receiptId) return NextResponse.json({ error: "Evento inválido" }, { status: 400 });
  const rawConsent = request.headers.get("cookie")?.split("; ").find((part) => part.startsWith("mt_cookie_consent="))?.slice("mt_cookie_consent=".length);
  try {
    const consent = JSON.parse(decodeURIComponent(rawConsent || ""));
    if (consent.analytics !== true || consent.receiptId !== receiptId || new Date(consent.expiresAt).getTime() <= Date.now()) return NextResponse.json({ error: "Consentimento ausente" }, { status: 403 });
  } catch { return NextResponse.json({ error: "Consentimento ausente" }, { status: 403 }); }
  await recordOperationalEvent({ source: "site", event_type: "page.view", external_id: `${receiptId}:${Date.now()}`, actor_id: receiptId, content: path });
  return new NextResponse(null, { status: 204 });
}
