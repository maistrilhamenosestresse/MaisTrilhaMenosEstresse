import { beforeEach, describe, expect, it, vi } from "vitest";

const requireAdminRequest = vi.fn();
const hasAdminSensitiveUnlock = vi.fn();
const listWhatsAppGroups = vi.fn();
const getWhatsAppGroupInfo = vi.fn();
const getWhatsAppGroupParticipants = vi.fn();
const query = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn(), upsert: vi.fn(), single: vi.fn() };
query.select.mockReturnValue(query); query.eq.mockReturnValue(query); query.upsert.mockReturnValue(query);
vi.mock("@/lib/server/auth", () => ({ requireAdminRequest }));
vi.mock("@/lib/server/admin-sensitive-session", () => ({ hasAdminSensitiveUnlock }));
vi.mock("@/lib/server/supabase-admin", () => ({ createSupabaseAdmin: () => ({ from: () => query }) }));
vi.mock("@/lib/whatsapp", () => ({ listWhatsAppGroups, getWhatsAppGroupInfo, getWhatsAppGroupParticipants }));

describe("seleção administrativa de grupo comercial", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    query.select.mockReturnValue(query); query.eq.mockReturnValue(query); query.upsert.mockReturnValue(query);
    requireAdminRequest.mockResolvedValue({ user: { id: "admin-1" } });
    hasAdminSensitiveUnlock.mockResolvedValue(true);
    query.maybeSingle.mockResolvedValue({ data: null });
  });

  it("lista somente metadados dos grupos", async () => {
    listWhatsAppGroups.mockResolvedValue([{ jid: "120363410402064007@g.us", name: "Grupo", participantCount: 5 }]);
    const { GET } = await import("./route");
    const response = await GET(new Request("http://local/api/admin/iva-campaign-groups"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ groups: [{ jid: "120363410402064007@g.us", name: "Grupo", participantCount: 5 }], selected: null });
  });

  it("recusa persistir JID ausente da sessão conectada", async () => {
    getWhatsAppGroupInfo.mockResolvedValue(null);
    const { POST } = await import("./route");
    const response = await POST(new Request("http://local/api/admin/iva-campaign-groups", { method: "POST", body: JSON.stringify({ groupJid: "120363410402064007@g.us" }) }));
    expect(response.status).toBe(409);
    expect(query.upsert).not.toHaveBeenCalled();
  });

  it("persiste seleção somente após validação na sessão", async () => {
    getWhatsAppGroupInfo.mockResolvedValue({ subject: "Mais Trilha Menos Estresse" });
    getWhatsAppGroupParticipants.mockResolvedValue(["5511111111111@s.whatsapp.net"]);
    query.single.mockResolvedValue({ data: { group_jid: "120363410402064007@g.us", group_name: "Mais Trilha Menos Estresse" }, error: null });
    const { POST } = await import("./route");
    const response = await POST(new Request("http://local/api/admin/iva-campaign-groups", { method: "POST", body: JSON.stringify({ groupJid: "120363410402064007@g.us" }) }));
    expect(response.status).toBe(200);
    expect(query.upsert).toHaveBeenCalledWith(expect.objectContaining({ participant_count: 1, selected_by: "admin-1" }), { onConflict: "scope" });
  });
});
