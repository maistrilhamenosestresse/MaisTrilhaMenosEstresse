import { describe, expect, it } from "vitest";
import { emailLookupPattern, sameEmail } from "./email-lookup";

describe("emailLookupPattern", () => {
  it("escapa curingas do ILIKE", () => {
    expect(emailLookupPattern("Joao_Silva@Outlook.com")).toBe("joao\\_silva@outlook.com");
    expect(emailLookupPattern("a%b@x.com")).toBe("a\\%b@x.com");
    expect(emailLookupPattern("a\\b@x.com")).toBe("a\\\\b@x.com");
  });

  it("recusa valores que não podem ser buscados com segurança", () => {
    expect(emailLookupPattern("*@x.com")).toBeNull();
    expect(emailLookupPattern("sem-arroba")).toBeNull();
    expect(emailLookupPattern("a b@x.com")).toBeNull();
    expect(emailLookupPattern("")).toBeNull();
  });
});

describe("sameEmail", () => {
  it("compara sem diferenciar maiúsculas", () => {
    expect(sameEmail(" A@X.com", "a@x.com")).toBe(true);
    expect(sameEmail("joao.silva@outlook.com", "joao_silva@outlook.com")).toBe(false);
    expect(sameEmail("", "")).toBe(false);
  });
});
