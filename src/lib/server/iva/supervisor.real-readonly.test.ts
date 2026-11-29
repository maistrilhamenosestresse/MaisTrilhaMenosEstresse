import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));

function loadRequiredLocalEnv() {
  const values = new Map(readFileSync(".env.local", "utf8").split(/\r?\n/).flatMap((line) => {
    const match = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line.trim());
    return match ? [[match[1], match[2].replace(/^['\"]|['\"]$/g, "")]] : [];
  }));
  for (const key of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]) {
    if (!process.env[key] && values.get(key)) process.env[key] = values.get(key);
  }
}

const runReal = process.env.RUN_IVA_REAL_READONLY_ACCEPTANCE === "true";

describe.skipIf(!runReal)("aceitação somente leitura com agenda real", () => {
  it("mantém Tombador, recalcula duas/três pessoas e fornece o link oficial", async () => {
    loadRequiredLocalEnv();
    process.env.IVA_COMMERCIAL_AGENTS_ENABLED = "false";
    const { runIvaAgent } = await import("./supervisor");
    const offered = await runIvaAgent({
      agent: "vendas",
      actorJid: "acceptance-test",
      text: "Quero uma trilha com cachoeira para duas pessoas",
      verified: false,
    });
    expect(offered.context?.offeredAgendaIds?.length).toBeGreaterThan(0);
    const selected = await runIvaAgent({
      agent: "vendas",
      actorJid: "acceptance-test",
      text: "Gostei da Cachoeira do Tombador",
      verified: false,
      ...offered.context,
    });
    expect(selected.source).toBe("agendas+reservas");
    expect(selected.text).toContain("CACHOEIRA DO TOMBADOR");
    expect(selected.context?.activeTrailId).toBeTruthy();

    const two = await runIvaAgent({ agent: "vendas", actorJid: "acceptance-test", text: "Quanto fica para duas pessoas?", verified: false, ...selected.context });
    expect(two.text).toContain("R$ 290,00");
    expect(two.context?.participantCount).toBe(2);

    const three = await runIvaAgent({ agent: "vendas", actorJid: "acceptance-test", text: "E para três pessoas?", verified: false, ...two.context });
    expect(three.text).toContain("R$ 435,00");
    expect(three.context?.participantCount).toBe(3);

    const purchase = await runIvaAgent({ agent: "vendas", actorJid: "acceptance-test", text: "Como faço para comprar?", verified: true, siteUrl: "https://www.maistrilhasmenosestresse.com", ...three.context });
    expect(purchase.text).toContain(`/agenda/${three.context?.activeTrailId}`);
    expect(purchase.text).toContain("evento oficial do provedor");
  });
});
