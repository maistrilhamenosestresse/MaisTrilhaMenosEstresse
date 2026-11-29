import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const rpc = vi.fn();
const eq = vi.fn(async () => ({error:null}));
const update = vi.fn(() => ({ eq }));
const single = vi.fn(async () => ({data:{context:{previous:"preserved"}},error:null}));
const select = vi.fn(() => ({eq:vi.fn(()=>({single}))}));
const from = vi.fn(() => ({ update, select }));
vi.mock("@/lib/server/supabase-admin", () => ({ createSupabaseAdmin: () => ({ rpc, from }) }));
vi.mock("@/lib/server/assistant-crypto", () => ({ encryptAssistantContent: (value: string) => value }));
import { updateWhatsAppConversationContext } from "./whatsapp-conversations";

describe("contexto persistente de conversa", () => {
  beforeEach(() => vi.clearAllMocks());
  it("usa merge atômico para permitir múltiplos processos", async () => {
    rpc.mockResolvedValue({ data: { activeTrailId: "agenda-1" }, error: null });
    await updateWhatsAppConversationContext("10000000-0000-4000-8000-000000000001", { activeTrailId: "agenda-1", participantCount: 2 });
    expect(rpc).toHaveBeenCalledWith("iva_merge_whatsapp_conversation_context", {
      p_conversation_id: "10000000-0000-4000-8000-000000000001",
      p_patch: { activeTrailId: "agenda-1", participantCount: 2 },
    });
    expect(from).not.toHaveBeenCalled();
  });
  it("mantém fallback compatível apenas quando a RPC ainda não existe", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "PGRST202" } });
    await updateWhatsAppConversationContext("10000000-0000-4000-8000-000000000001", { activeTrailId: "agenda-1" });
    expect(update).toHaveBeenCalledWith(expect.objectContaining({context:{previous:"preserved",activeTrailId:"agenda-1"}}));
    expect(eq).toHaveBeenCalledWith("id", "10000000-0000-4000-8000-000000000001");
  });
});

