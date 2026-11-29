import { describe, expect, it } from "vitest";
import { commandForMenuAction, createIvaMenu, resolveIvaMenuChoice } from "./dialog-menu";

describe("IVa dialog menus", () => {
  it("binds 2 to the active profile menu instead of the global menu", () => {
    const now = Date.parse("2026-10-14T12:00:00Z");
    const result = resolveIvaMenuChoice("2", createIvaMenu("profile", now), now + 1);
    expect(result.action).toBe("balance");
    expect(commandForMenuAction(result.action!)).toBe("saldo");
  });

  it("does not interpret a number without an active menu", () => {
    expect(resolveIvaMenuChoice("2", undefined)).toEqual({ error: "missing" });
    expect(resolveIvaMenuChoice("31999999999", undefined)).toEqual({});
  });

  it("rejects expired and unavailable options", () => {
    const now = Date.parse("2026-10-14T12:00:00Z");
    const menu = createIvaMenu("profile", now);
    expect(resolveIvaMenuChoice("2", menu, now + 5 * 60_000)).toEqual({ error: "expired" });
    expect(resolveIvaMenuChoice("9", menu, now + 1)).toEqual({ error: "invalid" });
  });
});
