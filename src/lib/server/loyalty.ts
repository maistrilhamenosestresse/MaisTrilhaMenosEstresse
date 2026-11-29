import "server-only";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";

/**
 * Credits one verified member at most once per calendar day.  This rewards
 * presence without turning the group into a message-spam competition.
 */
export async function awardDailyWhatsAppEngagement(whatsappJid: string) {
  const supabase = createSupabaseAdmin();
  const { data: identity } = await supabase
    .from("whatsapp_client_identities")
    .select("client_id,verified_at,consented_at")
    .eq("whatsapp_jid", whatsappJid)
    .maybeSingle();
  if (!identity?.verified_at || !identity.consented_at) return false;

  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const { error } = await supabase.rpc("award_loyalty_event", {
    p_client_id: identity.client_id,
    p_event_key: `whatsapp-engagement:${identity.client_id}:${date}`,
    p_event_type: "whatsapp_daily_engagement",
    p_points: 0,
    p_experience: 2,
    p_description: "Engajamento diário no grupo do WhatsApp",
    p_metadata: { source: "whatsapp", date },
  });
  if (error) {
    // The migration can be deployed independently; monitoring must not stop if
    // the optional gamification tables are not live yet.
    console.error("[Loyalty] Não foi possível registrar engajamento:", error.message);
    return false;
  }
  return true;
}
