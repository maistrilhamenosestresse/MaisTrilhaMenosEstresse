import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/supabase-admin", () => ({ createSupabaseAdmin: vi.fn() }));
vi.mock("@/lib/whatsapp", () => ({ findWhatsAppGroupsByName: vi.fn(), getWhatsAppGroupInfo: vi.fn(), getWhatsAppGroupParticipants: vi.fn() }));
vi.mock("./tools/agendas", () => ({ findAgendaCandidates: vi.fn() }));
import { campaignAuthorizationFailure, campaignDeliveryAllowed, parseCampaignControl, parsePrivateCampaignCommand, preparePrivateCampaign, resolvePrivateCampaignTurn } from "./private-campaigns";
describe("campanhas comerciais privadas", () => {
  it("extrai a ordem administrativa sem autorizar disparo", () => { expect(parsePrivateCampaignCommand("IVa, venda a Cachoeira do Tombador para todos do grupo Mais Trilha Menos Estresse. Pode dar até 10% de desconto e parcelar em até 6 vezes sem juros.")).toEqual({ trail: "Cachoeira do Tombador", group: "Mais Trilha Menos Estresse", discountPercent: 10, installments: 6 }); });
  it("reconhece a ordem real com integrantes e pode oferecer desconto", () => {
    const request = parsePrivateCampaignCommand("IVa, venda a Cachoeira do Tombador para os integrantes do grupo vida se resume em álcool. Pode oferecer 10% de desconto.");
    expect(request).toEqual({
      trail: "Cachoeira do Tombador", group: "vida se resume em álcool", discountPercent: 10, installments: 1,
    });
    expect(campaignAuthorizationFailure(request!, { owner: true, verifiedAdminIdentity: true, campaigns: false, discounts: false })).toBe("campaigns");
    expect(campaignAuthorizationFailure(request!, { owner: true, verifiedAdminIdentity: true, campaigns: true, discounts: false })).toBe("discounts");
    expect(campaignAuthorizationFailure(request!, { owner: true, verifiedAdminIdentity: true, campaigns: true, discounts: true })).toBeNull();
  });
  it("exige confirmação explícita para nome aproximado de grupo", async () => {
    const { findAgendaCandidates } = await import("./tools/agendas");
    const { findWhatsAppGroupsByName } = await import("@/lib/whatsapp");
    vi.mocked(findAgendaCandidates).mockResolvedValueOnce([{ id: "agenda-1" } as never]);
    vi.mocked(findWhatsAppGroupsByName).mockResolvedValueOnce([{ jid: "120363410402064007@g.us", subject: "OS VIDAS RESUMIDAS EM ÁLCOOL", score: 2 }]);
    await expect(preparePrivateCampaign("IVa, venda a Cachoeira do Tombador para os integrantes do grupo vida se resume em álcool. Pode oferecer 10% de desconto.", "admin@s.whatsapp.net"))
      .rejects.toThrow("nome aproximado");
  });
  it("não confunde conversa comum com campanha", () => { expect(parsePrivateCampaignCommand("quero comprar uma trilha")).toBeNull(); });
  it("reconhece controle por ID sem depender de nome", () => { expect(parseCampaignControl("IVa pausar campanha 123e4567-e89b-12d3-a456-426614174000")?.action).toBe("pause"); });
  it("bloqueia duplicidade, frequência, revogação e horário", () => { const noon = Date.parse("2026-10-14T15:00:00Z"); expect(campaignDeliveryAllowed({ consent: true, revoked: false, alreadyQueued: true, now: noon }).reason).toBe("duplicate"); expect(campaignDeliveryAllowed({ consent: false, revoked: false, alreadyQueued: false, now: noon }).reason).toBe("consent"); expect(campaignDeliveryAllowed({ consent: true, revoked: false, alreadyQueued: false, lastContactAt: new Date(noon - 86400000).toISOString(), now: noon }).reason).toBe("frequency"); });
  it("preserva intenção, agenda_id e grupo na conversa real", async () => {
    const { findAgendaCandidates } = await import("./tools/agendas");
    const first = await resolvePrivateCampaignTurn("Venda para as pessoas do grupo");
    expect(first).toMatchObject({ handled: true, ready: false, context: { pendingCampaignIntent: true } });
    vi.mocked(findAgendaCandidates).mockResolvedValueOnce([{ id: "agenda-tombador", title: "CACHOEIRA DO TOMBADOR" } as never]);
    const second = await resolvePrivateCampaignTurn("Venda a cachoeira do tombador", first.context);
    expect(second).toMatchObject({ handled: true, ready: false, context: { campaignAgendaId: "agenda-tombador", campaignTrailTitle: "CACHOEIRA DO TOMBADOR" } });
    expect(second.response).toContain("nome exato");
    expect(await resolvePrivateCampaignTurn("As da agenda", second.context)).toMatchObject({ handled: false });
    const final = await resolvePrivateCampaignTurn("Grupo OS VIDAS RESUMIDAS EM ÁLCOOL", second.context);
    expect(final).toMatchObject({ handled: true, ready: true });
    expect(final.canonicalCommand).toContain("CACHOEIRA DO TOMBADOR");
    expect(final.canonicalCommand).toContain("OS VIDAS RESUMIDAS EM ÁLCOOL");
  });
  it("distingue falha temporária de ausência real da trilha", async () => {
    const { findAgendaCandidates } = await import("./tools/agendas");
    vi.mocked(findAgendaCandidates).mockRejectedValueOnce(new Error("timeout"));
    await expect(resolvePrivateCampaignTurn("Venda a Cachoeira do Tombador")).resolves.toMatchObject({ errorCode: "agenda_unavailable" });
    vi.mocked(findAgendaCandidates).mockResolvedValueOnce([]);
    await expect(resolvePrivateCampaignTurn("Venda a Cachoeira do Tombador")).resolves.toMatchObject({ errorCode: "trail_not_found" });
  });
  it("reconhece grupo antes da trilha na frase enviada pelo WhatsApp", async () => {
    const { findAgendaCandidates } = await import("./tools/agendas");
    vi.mocked(findAgendaCandidates).mockResolvedValueOnce([{ id: "agenda-tombador", title: "CACHOEIRA DO TOMBADOR" } as never]);
    const result = await resolvePrivateCampaignTurn("Venda para todos que estão no grupo controle de gasto a trilha tombador");
    expect(result).toMatchObject({ handled: true, ready: true, context: {
      campaignAgendaId: "agenda-tombador", campaignTrailTitle: "CACHOEIRA DO TOMBADOR", campaignGroup: "controle de gasto",
    } });
    expect(result.canonicalCommand).toContain("grupo controle de gasto");
  });
});
