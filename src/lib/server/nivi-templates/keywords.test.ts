import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/supabase-admin", () => ({ createSupabaseAdmin: vi.fn() }));
import { niviKeyword, samePhone } from "./keywords";

describe("palavras-chave dos modelos de marketing", () => {
  it("reconhece SAIR e QUERO ENTRAR sem confundir frases comuns", () => {
    expect(niviKeyword("SAIR")).toBe("opt_out");
    expect(niviKeyword(" sair! ")).toBe("opt_out");
    expect(niviKeyword("Quero entrar")).toBe("join_group");
    expect(niviKeyword("que horas vamos sair?")).toBeNull();
    expect(niviKeyword("quero entrar na trilha de sábado")).toBeNull();
  });
  it("casa telefones com e sem o nono dígito", () => {
    expect(samePhone("5531999991234", "(31) 99999-1234")).toBe(true);
    expect(samePhone("553199991234", "5531999991234")).toBe(true);
    expect(samePhone("5531999991234", "5531999991235")).toBe(false);
  });
});
