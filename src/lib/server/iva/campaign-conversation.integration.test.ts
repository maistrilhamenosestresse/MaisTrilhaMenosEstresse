import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/supabase-admin", () => ({ createSupabaseAdmin: vi.fn() }));
vi.mock("@/lib/whatsapp", () => ({ findWhatsAppGroupsByName: vi.fn(), getWhatsAppGroupInfo: vi.fn(), getWhatsAppGroupParticipants: vi.fn() }));
vi.mock("./tools/agendas", () => ({ findAgendaCandidates: vi.fn() }));
import { findAgendaCandidates } from "./tools/agendas";
import { resolvePrivateCampaignTurn } from "./private-campaigns";
import { shouldUsePrivateTrailSupervisor } from "./private-supervisor";

describe("conversa administrativa real de campanha", () => {
  it("intercepta exatamente a ordem enviada às 11:50", async () => {
    vi.mocked(findAgendaCandidates).mockResolvedValueOnce([{ id: "agenda-tombador", title: "CACHOEIRA DO TOMBADOR" } as never]);
    const result = await resolvePrivateCampaignTurn("Venda trilha tombador para as pessoas do grupo controle de gasto");
    expect(result).toMatchObject({ handled: true, ready: true, context: {
      campaignAgendaId: "agenda-tombador", campaignTrailTitle: "CACHOEIRA DO TOMBADOR", campaignGroup: "controle de gasto",
    } });
    expect(result.canonicalCommand).toContain("CACHOEIRA DO TOMBADOR");
    expect(result.canonicalCommand).toContain("grupo controle de gasto");
  });
  it("intercepta a frase real com grupo antes da trilha", async () => {
    vi.mocked(findAgendaCandidates).mockResolvedValueOnce([{ id: "agenda-tombador", title: "CACHOEIRA DO TOMBADOR" } as never]);
    const result = await resolvePrivateCampaignTurn("Venda para todos que estão no grupo controle de gasto a trilha tombador");
    expect(result.ready).toBe(true);
    expect(result.context).toMatchObject({ campaignAgendaId: "agenda-tombador", campaignGroup: "controle de gasto" });
  });
  it("reproduz a sequência sem cair em copywriting, sem alucinar e sem perder o agenda_id", async () => {
    const first = await resolvePrivateCampaignTurn("Venda para as pessoas do grupo");
    expect(first.response).toBe("Qual trilha e qual grupo você quer usar na campanha?");

    vi.mocked(findAgendaCandidates).mockResolvedValueOnce([{ id: "agenda-tombador", title: "CACHOEIRA DO TOMBADOR" } as never]);
    const second = await resolvePrivateCampaignTurn("Venda a cachoeira do tombador", first.context);
    expect(second.context?.campaignAgendaId).toBe("agenda-tombador");
    expect(second.response).toContain("Qual é o nome exato ou JID do grupo?");

    expect(shouldUsePrivateTrailSupervisor("Qual as cachoeiras no sistema", false)).toBe(true);
    expect(shouldUsePrivateTrailSupervisor("As da agenda", false)).toBe(true);
    expect(await resolvePrivateCampaignTurn("As da agenda", second.context)).toMatchObject({ handled: false });

    const third = await resolvePrivateCampaignTurn("Venda a cachoeira do tombador", second.context);
    expect(third.context?.campaignAgendaId).toBe("agenda-tombador");
    expect(third.response).toContain("nome exato ou JID");

    const complete = await resolvePrivateCampaignTurn("Grupo OS VIDAS RESUMIDAS EM ÁLCOOL", third.context);
    expect(complete.ready).toBe(true);
    expect(complete.canonicalCommand).toContain("CACHOEIRA DO TOMBADOR");
  });
});
