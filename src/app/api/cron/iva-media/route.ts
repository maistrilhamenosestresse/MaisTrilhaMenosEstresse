import { NextResponse } from "next/server";
import { processOneMediaJob } from "@/lib/server/iva/media-pipeline";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try { return NextResponse.json({ ok: true, result: await processOneMediaJob() }); }
  catch { return NextResponse.json({ error: "Worker audiovisual indisponível" }, { status: 503 }); }
}
