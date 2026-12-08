import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { isStaleInfinitePayCheckout, INFINITEPAY_LINK_MAX_AGE_MS } from "./trail-checkout";

describe("InfinitePay stale checkout", () => {
  const now = Date.parse("2026-12-08T14:37:00Z");
  it("keeps a link created a few hours ago", () => {
    expect(isStaleInfinitePayCheckout("2026-12-08T10:00:00Z", now)).toBe(false);
  });
  it("retires a link from days ago (the Caparaó case)", () => {
    expect(isStaleInfinitePayCheckout("2026-12-03T15:00:17Z", now)).toBe(true);
  });
  it("treats missing dates as stale", () => {
    expect(isStaleInfinitePayCheckout(null, now)).toBe(true);
    expect(INFINITEPAY_LINK_MAX_AGE_MS).toBe(12 * 3600 * 1000);
  });
});
