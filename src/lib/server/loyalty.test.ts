import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { rpc, maybeSingle } = vi.hoisted(() => ({
  rpc: vi.fn().mockResolvedValue({ error: null }),
  maybeSingle: vi.fn().mockResolvedValue({ data: { client_id: "client-1", verified_at: "2026-10-01", consented_at: "2026-10-01" } }),
}));
vi.mock("@/lib/server/supabase-admin", () => ({
  createSupabaseAdmin: () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle }) }) }), rpc }),
}));

import { awardDailyWhatsAppEngagement } from "./loyalty";

afterEach(() => { rpc.mockClear(); maybeSingle.mockClear(); });

describe("engajamento diário no WhatsApp", () => {
  it("usa a assinatura transacional existente, sem pontos financeiros e com chave diária", async () => {
    expect(await awardDailyWhatsAppEngagement("5531999999999@s.whatsapp.net")).toBe(true);
    expect(rpc).toHaveBeenCalledWith("award_loyalty_event", expect.objectContaining({
      p_client_id: "client-1",
      p_event_key: expect.stringMatching(/^whatsapp-engagement:client-1:\d{4}-\d{2}-\d{2}$/),
      p_event_type: "whatsapp_daily_engagement",
      p_points: 0,
      p_experience: 2,
      p_description: expect.any(String),
    }));
  });
});
