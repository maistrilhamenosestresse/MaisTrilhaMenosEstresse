import { describe, expect, it } from "vitest";
import { samePhone } from "./phone-match";

describe("samePhone", () => {
  it("ignora máscara e prefixo 55", () => {
    expect(samePhone("(21) 99876-5432", "5521998765432")).toBe(true);
    expect(samePhone("+55 21 99876-5432", "21998765432")).toBe(true);
  });
  it("recusa números diferentes ou vazios", () => {
    expect(samePhone("(21) 99876-5432", "21998765431")).toBe(false);
    expect(samePhone(null, "21998765432")).toBe(false);
    expect(samePhone("", "")).toBe(false);
  });
});
