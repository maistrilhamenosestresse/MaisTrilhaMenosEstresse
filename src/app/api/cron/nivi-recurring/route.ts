import {drainGuidePaymentAlerts} from "@/lib/server/iva/guide-payment-alerts";
import {sendScheduledRecurringReminders} from "@/lib/server/iva/recurring-reminders";
export const dynamic="force-dynamic";
export const maxDuration=60;
export async function GET(request:Request){if(!process.env.CRON_SECRET||request.headers.get("authorization")!=="Bearer "+process.env.CRON_SECRET)return Response.json({error:"Unauthorized"},{status:401});try{const [reminders,guides]=await Promise.allSettled([sendScheduledRecurringReminders(),drainGuidePaymentAlerts()]);return Response.json({reminders:reminders.status==="fulfilled"?reminders.value:{error:"reminders_failed"},guideAlerts:guides.status},{status:reminders.status==="fulfilled"?200:503});}catch{return Response.json({error:"Unavailable"},{status:503});}}