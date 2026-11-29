import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/iva/tools/agendas", () => ({
  findAgendaCandidates: vi.fn(async () => [{ id: "trilha-1", title: "Serra", date: "2026-11-01", price: 120, max_capacity: 20 }]),
  listUpcomingAgendas: vi.fn(async () => [{ id: "trilha-1", title: "Cachoeira da Serra", date: "2026-11-01", price: 120, max_capacity: 20, description: "Trilha leve com cachoeira", meeting_point: null, duration_hours: null, distance_km: null, difficulty: "leve" }]),
  findAgendaById: vi.fn(async (id: string) => id === "trilha-2"
    ? ({ id: "trilha-2", title: "Cachoeira do Tombador", date: "2026-10-18", price: 145, max_capacity: 24, description: "Cachoeira", meeting_point: null, duration_hours: null, distance_km: null, difficulty: "leve" })
    : ({ id: "trilha-1", title: "Cachoeira da Serra", date: "2026-11-01", price: 120, max_capacity: 20, description: "Trilha leve com cachoeira", meeting_point: null, duration_hours: null, distance_km: null, difficulty: "leve" })),
  agendaAvailability: vi.fn(async () => ({ available: 3 })),
}));
vi.mock("./memory", () => ({ listIvaMemories: vi.fn(async () => []) }));
vi.mock("./commercial", () => ({ listOwnInterests: vi.fn(async () => [{ id: "lead" }]), recordInboundInterest: vi.fn(async () => "lead-1") }));
vi.mock("./commercial-agent-data", () => ({ ownPostSaleReservations: vi.fn(async () => [{ id: "paid" }]), ownPurchaseJourneySnapshot: vi.fn(async () => ({ registered: true, profileComplete: true, responsibilitySigned: true, insuranceSigned: true, reservationStatus: "pendente", paymentStatus: "pending" })), ownLoyaltySnapshot: vi.fn(async () => ({ points: 10, xp: 25 })), ownReferralCode: vi.fn(async () => "CODE-1"), commercialPerformanceSnapshot: vi.fn(async () => ({ paidReservations: 2, confirmedRevenue: 300, leadStages: { interested: 3 }, caveat: "Receita confirmada; não representa lucro." })) }));
import { authorizeIvaAgent, runIvaAgent, selectIvaAgent } from "./supervisor";
import { listIvaMemories } from "./memory";
import { findAgendaCandidates, listUpcomingAgendas } from "@/lib/server/iva/tools/agendas";
import { recordInboundInterest } from "./commercial";
afterEach(() => { delete process.env.IVA_MEMORY_ENABLED; delete process.env.IVA_COMMERCIAL_AGENTS_ENABLED;
  vi.mocked(recordInboundInterest).mockClear(); vi.mocked(listIvaMemories).mockReset().mockResolvedValue([]); vi.mocked(findAgendaCandidates).mockReset().mockResolvedValue([{ id: "trilha-1", title: "Serra", date: "2026-11-01", price: 120, max_capacity: 20, description: null, meeting_point: null, duration_hours: null, distance_km: null, difficulty: null }]);
  vi.mocked(listUpcomingAgendas).mockReset().mockResolvedValue([{ id: "trilha-1", title: "Cachoeira da Serra", date: "2026-11-01", price: 120, max_capacity: 20, description: "Trilha leve com cachoeira", meeting_point: null, duration_hours: null, distance_km: null, difficulty: "leve" }]); });

describe("supervisor IVa", () => {
  it("pergunta quantidade e calcula frases livres ou número isolado",async()=>{
    const req={agent:"vendas" as const,actorJid:"guest",verified:false,activeTrailId:"trilha-1"};
    const prompt=await runIvaAgent({...req,text:"Calcular para mais pessoas"});
    expect(prompt.text).toContain("Quantas pessoas");
    expect(prompt.context?.pendingAction).toBe("participant_count");
    for(const text of ["3 pessoas fica quanto","3","tres pessoas","somos 3"]){
      const result=await runIvaAgent({...req,...prompt.context,text});
      expect(result.text).toContain("R$\u00a0360,00");
      expect(result.context?.participantCount).toBe(3);
      expect(result.context?.activeTrailId).toBe("trilha-1");
    }
  });
  it("reserva minha vaga mantém aventura e oferece link específico",async()=>{
    const r=await runIvaAgent({agent:"vendas",actorJid:"guest",verified:false,text:"Reservar minha vaga",activeTrailId:"trilha-1",pendingAction:"trail_details"});
    expect(r.text).toContain("/agenda/trilha-1");
    expect(r.context?.pendingAction).toBe("checkout");
    const noContext=await runIvaAgent({agent:"vendas",actorJid:"guest",verified:false,text:"Reservar minha vaga"});
    expect(noContext.text).toContain("Qual aventura");
    expect(noContext.text).not.toContain("/agenda/trilha-1");
  });
  it("protege ferramentas privadas no grupo e ações externas sem aprovação", () => {
    expect(authorizeIvaAgent({ agent: "memoria", actorJid: "1", text: "", verified: true, groupJid: "grupo@g.us" })).toBe("needs_identity");
    expect(authorizeIvaAgent({ agent: "instagram", actorJid: "1", text: "", verified: true })).toBe("needs_approval");
  });
  it("consulta preço e vagas reais sem inventar confirmação de compra", async () => {
    const result = await runIvaAgent({ agent: "vendas", actorJid: "1", text: "Serra", verified: false });
    expect(result).toMatchObject({ status: "ok", source: "agendas+reservas" });
    expect(result.text).toContain("R$ 120,00");
    expect(result.text).toContain("checkout oficial");
  });
  it("não apresenta agentes sem ferramenta como prontos", async () => {
    expect((await runIvaAgent({ agent: "video", actorJid: "1", text: "", verified: true })).status).toBe("not_available");
  });
  it("limita CRM, pós-venda e fidelização ao privado verificado", async () => {
    const request = { actorJid: "alice", text: "", verified: true };
    expect((await runIvaAgent({ ...request, agent: "crm" })).source).toBe("iva_commercial_leads");
    expect((await runIvaAgent({ ...request, agent: "pos_venda" })).source).toBe("reservas");
    expect((await runIvaAgent({ ...request, agent: "fidelizacao" })).text).toContain("10 pontos");
    expect((await runIvaAgent({ ...request, agent: "crm", groupJid: "123@g.us" })).status).toBe("needs_identity");
  });
  it("recupera somente destino consentido no privado verificado", async () => {
    process.env.IVA_MEMORY_ENABLED = "true";
    vi.mocked(findAgendaCandidates).mockResolvedValueOnce([]);
    vi.mocked(listIvaMemories).mockResolvedValueOnce([{ id: "m1", key: "destino", value: "Serra", updatedAt: "2026-10-14" }]);
    const result = await runIvaAgent({ agent: "vendas", actorJid: "alice", text: "surpreenda-me", verified: true });
    expect(result.status).toBe("ok");
    expect(listIvaMemories).toHaveBeenCalledWith("alice", "preference");
    expect(result.text).toContain("Serra");
    vi.mocked(findAgendaCandidates).mockResolvedValueOnce([]);
    await runIvaAgent({ agent: "vendas", actorJid: "alice", text: "surpreenda-me", verified: true, groupJid: "123@g.us" });
    expect(listIvaMemories).toHaveBeenCalledTimes(1);
  });
  it("sem consentimento continua o atendimento sem memória", async () => {
    process.env.IVA_MEMORY_ENABLED = "true";
    vi.mocked(findAgendaCandidates).mockResolvedValueOnce([]);
    vi.mocked(listIvaMemories).mockRejectedValueOnce(new Error("Consentimento de memória ausente"));
    const result = await runIvaAgent({ agent: "atendimento", actorJid: "alice", text: "surpreenda-me", verified: true });
    expect(result.status).toBe("ok");
    expect(result.text).toContain("Não encontrei");
  });
  it("registra interesse e oferece checkout real somente no privado verificado e com flag", async () => {
    process.env.IVA_COMMERCIAL_AGENTS_ENABLED = "true";
    const privateReply = await runIvaAgent({ agent: "vendas", actorJid: "alice", text: "quero reservar Serra", verified: true, siteUrl: "https://maistrilhasmenosestresse.com" });
    expect(privateReply.text).toContain("/agenda/trilha-1");
    expect(recordInboundInterest).toHaveBeenCalledWith("alice", "trilha-1", false);
    await runIvaAgent({ agent: "vendas", actorJid: "alice", text: "quero reservar Serra", verified: true, groupJid: "123@g.us" });
    const guest = await runIvaAgent({ agent: "vendas", actorJid: "bob", text: "quero reservar Serra", verified: false });
    expect(guest.text).toContain("/agenda/trilha-1");
    expect((await runIvaAgent({ agent: "vendas", actorJid: "bob", text: "Já paguei", verified: false })).status).toBe("needs_identity");
    expect(recordInboundInterest).toHaveBeenCalledTimes(1);
  });
  it("seleciona apenas o agente necessário e protege análise comercial", async () => {
    expect(selectIvaAgent("quero reservar uma trilha")).toBe("vendas");
    expect(selectIvaAgent("qual minha pontuação e link de indicação")).toBe("fidelizacao");
    expect(selectIvaAgent("relatório de receita e conversão")).toBe("resultados");
    expect((await runIvaAgent({ agent: "resultados", actorJid: "alice", text: "receita", verified: true })).status).toBe("needs_identity");
    const result = await runIvaAgent({ agent: "resultados", actorJid: "admin", text: "receita", verified: true, adminAuthorized: true });
    expect(result).toMatchObject({ status: "ok", source: "reservas+iva_commercial_leads" });
    expect(result.text).toContain("não representa lucro");
  });
  it("lista agenda real com datas, preços e vagas para as frases observadas", async () => {
    const result = await runIvaAgent({ agent: "vendas", actorJid: "alice", text: "Quais trilhas estão disponíveis na agenda? Me mostre as datas, valores e vagas.", verified: true });
    expect(result.text).toContain("Cachoeira da Serra");
    expect(result.text).toContain("R$ 120,00");
    expect(result.text).toContain("3 vagas");
    expect(result.context?.pendingAction).toBe("choose_trail");
  });
  it("recomenda por preferência declarada sem cair no menu genérico", async () => {
    const result = await runIvaAgent({ agent: "vendas", actorJid: "alice", text: "Quero fazer uma trilha com cachoeira para duas pessoas. Me ajuda a escolher e comprar?", verified: true });
    expect(result.source).toBe("agendas+reservas");
    expect(result.text).toContain("Cachoeira da Serra");
  });
  it("roteia reservas anteriores e combinação de XP, nível e indicação", () => {
    expect(selectIvaAgent("como consultar minhas reservas e compras anteriores")).toBe("pos_venda");
    expect(selectIvaAgent("como funciona meu XP, meu nível e meu link de indicação")).toBe("fidelizacao");
  });
  it("resolve resposta curta e pedido de duas vagas usando a trilha ativa", async () => {
    process.env.IVA_COMMERCIAL_AGENTS_ENABLED = "true";
    const result = await runIvaAgent({ agent: "vendas", actorJid: "alice", text: "quero duas vagas", verified: true, activeTrailId: "trilha-1", activeTrailTitle: "Cachoeira da Serra" });
    expect(result.text).toContain("Cachoeira da Serra");
    expect(result.context?.pendingAction).toBe("checkout");
    expect(recordInboundInterest).toHaveBeenCalledWith("alice", "trilha-1", false);
  });
  it("não interpreta preço para duas pessoas como nome de trilha", async () => {
    const withoutChoice = await runIvaAgent({ agent: "vendas", actorJid: "alice", text: "E quanto custa para nós dois?", verified: true, pendingAction: "choose_trail" });
    expect(withoutChoice.text).toContain("qual das trilhas");
    const withChoice = await runIvaAgent({ agent: "vendas", actorJid: "alice", text: "E quanto custa para nós dois?", verified: true, activeTrailId: "trilha-1", activeTrailTitle: "Cachoeira da Serra" });
    expect(withChoice.text).toContain("R$ 240,00");
  });
  it("continua o pós-venda quando o cliente diz sim pode me mandar", async () => {
    const first = await runIvaAgent({ agent: "pos_venda", actorJid: "alice", text: "consultar minhas reservas anteriores", verified: true });
    expect(first.context?.pendingAction).toBe("post_sale_details");
    const details = await runIvaAgent({ agent: "pos_venda", actorJid: "alice", text: "Sim pode me mandar", verified: true, pendingAction: "post_sale_details" });
    expect(details.text).toContain("reservas confirmadas");
    expect(details.text).not.toContain("catálogo");
  });
  it("preserva lista, seleção por nome e duas pessoas em toda a jornada real", async () => {
    vi.mocked(listUpcomingAgendas).mockResolvedValue([
      { id: "trilha-1", title: "Serra dos Alves", date: "2026-11-01", price: 185, max_capacity: 20, description: "Cachoeira", meeting_point: null, duration_hours: null, distance_km: null, difficulty: "leve" },
      { id: "trilha-2", title: "Cachoeira do Tombador", date: "2026-10-18", price: 145, max_capacity: 24, description: "Cachoeira", meeting_point: null, duration_hours: null, distance_km: null, difficulty: "leve" },
    ]);
    const offered = await runIvaAgent({ agent: "vendas", actorJid: "alice", text: "IVa, quero uma trilha com cachoeira para duas pessoas.", verified: true });
    expect(offered.context).toMatchObject({ pendingAction: "choose_trail", participantCount: 2 });
    expect(offered.context?.offeredAgendaIds).toContain("trilha-1");

    const selected = await runIvaAgent({ agent: "vendas", actorJid: "alice", text: "Gostei da Cachoeira do Tombador.", verified: true, ...offered.context });
    expect(selected.context).toMatchObject({ activeTrailId: "trilha-2", participantCount: 2, pendingAction: "trail_details" });
    expect(selected.text).toContain("Você selecionou");
    expect(selected.text).toContain("Cachoeira do Tombador");

    const price = await runIvaAgent({ agent: "vendas", actorJid: "alice", text: "E quanto custa para nós dois?", verified: true, ...selected.context });
    expect(price.text).toContain("R$ 290,00");
    expect(price.text).not.toContain("qual das trilhas");
    expect(price.text).not.toContain("Vagas disponíveis");
    expect(price.text).not.toContain("Descrição oficial");
    expect(price.text).toContain("link de compra");

    const repeated = await runIvaAgent({ agent: "vendas", actorJid: "alice", text: "Quanto fica para duas pessoas?", verified: true, ...price.context });
    expect(repeated.text).toContain("R$ 290,00");
    expect(repeated.text).not.toContain("Encontrei estas opções");

    const threePeople = await runIvaAgent({ agent: "vendas", actorJid: "alice", text: "E para três pessoas?", verified: true, ...repeated.context });
    expect(threePeople.text).toContain("R$ 435,00");
    expect(threePeople.context?.participantCount).toBe(3);

    const spouse = await runIvaAgent({ agent: "vendas", actorJid: "alice", text: "Minha esposa também", verified: true, ...price.context });
    expect(spouse.text).toContain("R$ 435,00");
    expect(spouse.context?.participantCount).toBe(3);

    process.env.IVA_COMMERCIAL_AGENTS_ENABLED = "true";
    const purchase = await runIvaAgent({ agent: "vendas", actorJid: "alice", text: "Como faço para comprar?", verified: true, siteUrl: "https://maistrilhasmenosestresse.com", ...price.context });
    expect(purchase.text).toContain("/agenda/trilha-2");
    expect(purchase.text).toContain("termos/contrato");
    expect(purchase.text).toContain("seguro");
    expect(purchase.text).toContain("evento oficial do provedor");
    expect(purchase.text).not.toContain("Vagas disponíveis");

    const checkoutError = await runIvaAgent({ agent: "vendas", actorJid: "alice", text: "O checkout deu erro, quero retomar", verified: true, siteUrl: "https://maistrilhasmenosestresse.com", ...purchase.context });
    expect(checkoutError.text).toContain("retomar de onde parou");
    expect(checkoutError.text).toContain("/agenda/trilha-2");
    expect(checkoutError.context?.pendingAction).toBe("checkout");

    const cancelled = await runIvaAgent({ agent: "vendas", actorJid: "alice", text: "Quero cancelar a compra", verified: true, ...checkoutError.context });
    expect(cancelled.text).toContain("Nenhuma compra ou pagamento foi confirmado");
    expect(cancelled.context?.pendingAction).toBe("trail_details");

    const paymentClaim = await runIvaAgent({ agent: "vendas", actorJid: "alice", text: "Já paguei, foi confirmado?", verified: true, ...purchase.context });
    expect(paymentClaim.text).toContain("só será confirmado depois da validação oficial");
    expect(paymentClaim.text).not.toContain("Compra concluída");
  });

  it("usa somente campos oficiais e sinaliza informação ausente", async () => {
    const result = await runIvaAgent({ agent: "vendas", actorJid: "alice", text: "Onde fica, qual a distância, tem alimentação e transporte?", verified: true, activeTrailId: "trilha-2", activeTrailTitle: "Cachoeira do Tombador" });
    expect(result.text).toContain("localização ainda não está cadastrada");
    expect(result.text).toContain("distância ainda não está cadastrada");
    expect(result.text).toContain("Descrição oficial: Cachoeira");
    expect(result.text).not.toContain("Minas Gerais");
    expect(result.text).not.toContain("Vagas disponíveis");
    expect(result.text).not.toContain("Valor por pessoa");
  });
});

 describe("catálogo em linguagem natural",()=>{it.each(["Oi Nivi quais são as próximas trilhas","Quais são as próximas aventuras?","Quais são os próximos passeios?"])("lista agenda e vagas para %s",async text=>{const result=await runIvaAgent({agent:"vendas",actorJid:"guest",verified:false,text,activeTrailId:"old",activeTrailTitle:"Anterior"});expect(result.source).toBe("agendas+reservas");expect(result.text).toContain("Cachoeira da Serra");expect(result.text).toContain("3 vagas");expect(result.context?.offeredAgendaIds).toContain("trilha-1");});});
