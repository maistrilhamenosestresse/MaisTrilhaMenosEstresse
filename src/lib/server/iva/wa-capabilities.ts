// Capabilities verified against the installed .tmp/wa-akg implementation.
// Its DELETE route constructs delete keys with fromMe:true and no participant.
export const installedWaAkgCapabilities = Object.freeze({
  sendText: true,
  sendSticker: true,
  deleteOwnMessage: true,
  deleteMemberMessage: false,
  restrictGroupIfBotAdmin: true,
});

export function stickerModerationOutcome(fromMe: boolean) {
  return fromMe && installedWaAkgCapabilities.deleteOwnMessage ? "can_delete_own" : "advisory_only";
}
