export type StickerPolicy = "allow" | "block" | "allow_admins" | "allowlist";
export type GroupStickerPolicy = { sticker_policy: StickerPolicy; sticker_allowlist: string[] };

/** Only verified JIDs/roles may receive an exception. Display names are never identities. */
export function decideStickerPolicy(
  policy: GroupStickerPolicy | null,
  sender: { senderJid: string; isVerifiedAdmin: boolean; fromMe: boolean },
): { action: "allow" | "warn"; reason: string } {
  if (sender.fromMe || !policy || policy.sticker_policy === "allow") return { action: "allow", reason: "allowed" };
  if (policy.sticker_policy === "allow_admins" && sender.isVerifiedAdmin) return { action: "allow", reason: "verified_admin" };
  if (policy.sticker_policy === "allowlist" && policy.sticker_allowlist.includes(sender.senderJid)) return { action: "allow", reason: "allowlisted_jid" };
  return { action: "warn", reason: "blocked_by_group_policy" };
}
