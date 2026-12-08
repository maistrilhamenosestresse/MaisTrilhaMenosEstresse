import { drainNiviTemplates, scheduleNiviTemplates } from "@/lib/server/nivi-templates/outbox";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!process.env.CRON_SECRET || request.headers.get("authorization") !== "Bearer " + process.env.CRON_SECRET)
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  let scheduled: unknown, sent: unknown, ok = true;
  try { scheduled = await scheduleNiviTemplates(); } catch { scheduled = { error: "schedule_failed" }; ok = false; }
  try { sent = await drainNiviTemplates({ budgetMs: 40000, max: 400 }); } catch { sent = { error: "drain_failed" }; ok = false; }
  return Response.json({ scheduled, sent }, { status: ok ? 200 : 503 });
}
