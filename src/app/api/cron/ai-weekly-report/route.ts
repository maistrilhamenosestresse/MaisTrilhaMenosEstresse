import { NextResponse } from "next/server";
import { createAndDeliverDailyReport, getAssistantSettings } from "@/lib/server/ai-operations";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!process.env.CRON_SECRET || request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const settings = await getAssistantSettings();
  if (!settings.enabled) return NextResponse.json({ ok: true, skipped: "disabled" });
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
  const part = (type: string) => parts.find((item) => item.type === type)?.value || "";
  const localDate = `${part("year")}-${part("month")}-${part("day")}`; const localTime = `${part("hour")}:${part("minute")}`; const configured = String(settings.daily_report_time || "09:00").slice(0, 5);
  if (settings.last_daily_report_date === localDate || localTime < configured) return NextResponse.json({ ok: true, skipped: "schedule", localDate, localTime });
  return NextResponse.json({ ok: true, ...(await createAndDeliverDailyReport(settings, localDate)) });
}
