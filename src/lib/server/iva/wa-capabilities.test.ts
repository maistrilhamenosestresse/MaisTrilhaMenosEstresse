import { describe, expect, it } from "vitest";
import { installedWaAkgCapabilities, stickerModerationOutcome } from "./wa-capabilities";

describe("capacidades WA-AKG instalado", () => {
  it("nunca apresenta exclusão de figurinha de membro como disponível", () => {
    expect(installedWaAkgCapabilities.deleteMemberMessage).toBe(false);
    expect(stickerModerationOutcome(false)).toBe("advisory_only");
    expect(stickerModerationOutcome(true)).toBe("can_delete_own");
  });
});
