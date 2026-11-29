import { describe, expect, it } from "vitest";
import { decideStickerPolicy } from "./sticker-policy";

describe("política de figurinhas recebidas no grupo", () => {
  const member = { senderJid: "5511999999999@s.whatsapp.net", isVerifiedAdmin: false, fromMe: false };

  it("preserva o padrão permissivo quando não há regra", () => {
    expect(decideStickerPolicy(null, member).action).toBe("allow");
  });
  it("avisa o membro quando a regra bloqueia, sem fingir remoção", () => {
    expect(decideStickerPolicy({ sticker_policy: "block", sticker_allowlist: [] }, member)).toEqual({ action: "warn", reason: "blocked_by_group_policy" });
  });
  it("isenta apenas administrador verificado e mensagens da própria sessão", () => {
    const policy = { sticker_policy: "allow_admins" as const, sticker_allowlist: [] };
    expect(decideStickerPolicy(policy, member).action).toBe("warn");
    expect(decideStickerPolicy(policy, { ...member, isVerifiedAdmin: true }).action).toBe("allow");
    expect(decideStickerPolicy({ sticker_policy: "block", sticker_allowlist: [] }, { ...member, fromMe: true }).action).toBe("allow");
  });
  it("só aceita JID exato da lista e não aceita nome exibido", () => {
    const policy = { sticker_policy: "allowlist" as const, sticker_allowlist: [member.senderJid] };
    expect(decideStickerPolicy(policy, member).action).toBe("allow");
    expect(decideStickerPolicy(policy, { ...member, senderJid: "5511888888888@s.whatsapp.net" }).action).toBe("warn");
  });
});
