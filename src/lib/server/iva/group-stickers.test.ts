import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { from, sendWhatsAppText } = vi.hoisted(() => ({ from: vi.fn(), sendWhatsAppText: vi.fn().mockResolvedValue(true) }));
vi.mock("@/lib/server/supabase-admin", () => ({ createSupabaseAdmin: () => ({ from }) }));
vi.mock("@/lib/whatsapp", () => ({ sendWhatsAppText }));
import { handleIncomingGroupSticker } from "./group-stickers";

const input = {
  groupJid: "120363000000000@g.us", senderJid: "5531999999999@s.whatsapp.net",
  externalMessageId: "unique-message-1", isVerifiedAdmin: false, fromMe: false,
};
const previousFlag = process.env.IVA_GROUP_STICKER_POLICY_ENABLED;
afterEach(() => {
  if (previousFlag === undefined) delete process.env.IVA_GROUP_STICKER_POLICY_ENABLED;
  else process.env.IVA_GROUP_STICKER_POLICY_ENABLED = previousFlag;
  from.mockReset(); sendWhatsAppText.mockClear();
});

describe("aviso de figurinha no grupo", () => {
  it("não altera o grupo quando a flag está desligada", async () => {
    delete process.env.IVA_GROUP_STICKER_POLICY_ENABLED;
    expect(await handleIncomingGroupSticker(input)).toBe("disabled");
    expect(from).not.toHaveBeenCalled();
  });

  it("não promete exclusão e não envia aviso duas vezes no replay", async () => {
    process.env.IVA_GROUP_STICKER_POLICY_ENABLED = "true";
    let first = true;
    from.mockImplementation((table: string) => {
      if (table === "iva_group_policies") return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { sticker_policy: "block", sticker_allowlist: [], sticker_notice_cooldown_seconds: 300 }, error: null }) }) }) };
      if (table === "iva_group_sticker_actions") return {
        upsert: () => ({ select: () => ({ maybeSingle: async () => ({ data: first ? { id: "action-1" } : null, error: null }) }) }),
        select: () => ({ eq: () => ({ not: () => ({ gte: () => ({ limit: async () => ({ data: [] }) }) }) }) }),
        update: () => ({ eq: async () => ({ error: null }) }),
      };
      throw new Error(`unexpected table ${table}`);
    });
    expect(await handleIncomingGroupSticker(input)).toBe("warned");
    first = false;
    expect(await handleIncomingGroupSticker(input)).toBe("duplicate");
    expect(sendWhatsAppText).toHaveBeenCalledTimes(1);
    expect(sendWhatsAppText.mock.calls[0][1]).toContain("não foi removida automaticamente");
  });
});
