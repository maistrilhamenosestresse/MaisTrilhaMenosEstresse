import { NextResponse } from "next/server";
import { requireAdminRequest } from "@/lib/server/auth";
import { assertSameOrigin, readJsonBody } from "@/lib/server/request";
import { listUncertainOutbox, reviewUncertainOutbox, type ReviewDecision } from "@/lib/server/iva/outbox-review";

export const dynamic = "force-dynamic";
function enabled() { return process.env.IVA_OUTBOX_REVIEW_ENABLED === "true"; }

export async function GET(request: Request) {
  const auth = await requireAdminRequest(request);
  if (auth.response) return auth.response;
  if (!enabled()) return NextResponse.json({ disabled: true, items: [] });
  try { return NextResponse.json({ items: await listUncertainOutbox() }); }
  catch { return NextResponse.json({ error: "Não foi possível consultar a outbox" }, { status: 503 }); }
}

export async function POST(request: Request) {
  const originError = assertSameOrigin(request); if (originError) return originError;
  const auth = await requireAdminRequest(request); if (auth.response) return auth.response;
  if (!enabled()) return NextResponse.json({ error: "Revisão desativada" }, { status: 403 });
  const parsed = await readJsonBody<{ id?: string; decision?: ReviewDecision; note?: string; providerMessageId?: string }>(request, 3000);
  if (parsed.response) return parsed.response;
  try {
    const updated = await reviewUncertainOutbox({ id: parsed.data.id || "", reviewerId: auth.user.id,
      decision: parsed.data.decision as ReviewDecision, note: parsed.data.note || "", providerMessageId: parsed.data.providerMessageId });
    if (!updated) return NextResponse.json({ error: "Item não está mais incerto" }, { status: 409 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && /inválid/.test(error.message)) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ error: "Falha ao registrar revisão" }, { status: 503 });
  }
}
