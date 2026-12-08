import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("@/lib/server/supabase-admin", () => ({ createSupabaseAdmin: vi.fn() }));
import { NIVI_TEMPLATES, brDate, cleanParam, normalizeRecipient, resolveParams, getNiviTemplate } from "./catalog";
import { classifyMetaError } from "./outbox";

describe("catálogo de modelos da Nivi", () => {
  it("tem os 55 modelos aprovados, sem nomes repetidos", () => {
    expect(NIVI_TEMPLATES).toHaveLength(55);
    expect(new Set(NIVI_TEMPLATES.map(t => t.name)).size).toBe(55);
  });
  it("cada {{n}} do corpo tem um parâmetro, na ordem", () => {
    for (const t of NIVI_TEMPLATES) {
      const n = new Set(t.body.match(/\{\{\d+\}\}/g) || []).size;
      expect(t.params.length, t.name).toBe(n);
      for (let i = 1; i <= n; i++) expect(t.body.includes(`{{${i}}}`), t.name).toBe(true);
    }
  });
  it("monta parâmetros com dados da expedição e do cliente", () => {
    const t = getNiviTemplate("nivi_lembrete_embarque")!;
    const r = resolveParams(t, { fullName: "Maria  da Silva", agenda: { title: "Pico\nda Bandeira", date: "2027-01-29", departure_time: "05:30:00", meeting_point: "Praça 7" } });
    expect(r).toEqual({ values: ["Maria", "Pico da Bandeira", "29/01/2027", "05:30", "Praça 7"] });
    expect(resolveParams(t, { fullName: "Ana", agenda: { title: "X", date: "2027-01-01" } })).toEqual({ missing: "horario" });
  });
  it("prefere o texto informado ao automático", () => {
    const t = getNiviTemplate("nivi_alteracao_horario")!;
    expect(resolveParams(t, { fullName: "Ana", agenda: { title: "X", date: "2027-01-01", departure_time: "05:00" }, vars: { horario: "06:15" } })).toEqual({ values: ["Ana", "X", "01/01/2027", "06:15"] });
  });
  it("limpa e normaliza valores", () => {
    expect(cleanParam("a\n\tb    c")).toBe("a b c");
    expect(brDate("2026-12-07")).toBe("07/12/2026");
    expect(normalizeRecipient("(31) 99999-1234")).toBe("5531999991234");
    expect(normalizeRecipient("123")).toBeNull();
  });
  it("só reenvia quando a Meta garante que não enviou", () => {
    expect(classifyMetaError(400, 130429).state).toBe("retry");
    expect(classifyMetaError(400, 132015).state).toBe("retry");
    expect(classifyMetaError(500, 0).state).toBe("uncertain");
    expect(classifyMetaError(400, 131000).state).toBe("uncertain");
    expect(classifyMetaError(400, 132000).state).toBe("rejected");
    expect(classifyMetaError(400, 131026).state).toBe("rejected");
  });
});

describe("endurecimento de segurança", () => {
  it("não processa a fila mais de uma vez a cada 20 s por instância", async () => {
    const { shouldKick } = await import("./outbox");
    expect(shouldKick(100000, 0)).toBe(true);
    expect(shouldKick(100000, 95000)).toBe(false);
    expect(shouldKick(120000, 100000)).toBe(true);
  });
  it("não expõe custos internos das agendas na leitura pública", async () => {
    const { AGENDA_PUBLIC_COLUMNS } = await import("@/lib/agenda-columns");
    const cols = AGENDA_PUBLIC_COLUMNS.split(",");
    expect(cols.some(c => c.startsWith("loyalty_"))).toBe(false);
    expect(cols).toEqual(expect.arrayContaining(["id", "title", "date", "price", "max_capacity", "infinitepay_options"]));
  });
});

describe("permissões de agendas", () => {
  it("o código pede exatamente as colunas liberadas na migration", async () => {
    const { readFileSync } = await import("node:fs");
    const { AGENDA_PUBLIC_COLUMNS } = await import("@/lib/agenda-columns");
    const sql = readFileSync("supabase/migrations/202612080001_security_hardening.sql", "utf8");
    const granted = /grant select \(([^)]+)\)\s+on public\.agendas/.exec(sql)![1].split(",").map(c => c.trim()).sort();
    expect(AGENDA_PUBLIC_COLUMNS.split(",").sort()).toEqual(granted);
  });
});
