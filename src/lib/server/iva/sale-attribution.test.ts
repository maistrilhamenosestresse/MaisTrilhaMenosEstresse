import {describe,it,expect,vi,afterEach} from "vitest";
vi.mock("server-only",()=>({}));
const {rpc}=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock("@/lib/server/supabase-admin",()=>({createSupabaseAdmin:()=>({rpc})}));
import {createIvaCheckoutLink,hashIvaLink,isIvaLinkToken,attributeReservationBatch,readIvaLinkCookie} from "./sale-attribution";
afterEach(()=>{vi.unstubAllEnvs();vi.clearAllMocks()});
const input={url:"https://example.test/agenda/agenda-id",agendaId:"agenda-id",clientId:"client",jid:"123@s.whatsapp.net",conversationId:"conversation",deliveryKey:"delivery"};
describe("IVa checkout attribution",()=>{
 it("does not issue links while the migration flag is disabled",async()=>{vi.stubEnv("IVA_SALES_ATTRIBUTION_ENABLED","false");expect(await createIvaCheckoutLink(input)).toBeNull();expect(rpc).not.toHaveBeenCalled()});
 it("issues opaque links and persists only a digest; binds to the verified conversation and client",async()=>{vi.stubEnv("IVA_SALES_ATTRIBUTION_ENABLED","true");rpc.mockResolvedValue({data:true,error:null});const link=await createIvaCheckoutLink(input);const token=new URL(link!).searchParams.get("token")!;expect(isIvaLinkToken(token)).toBe(true);expect(link).not.toContain("client");expect(rpc).toHaveBeenCalledWith("iva_issue_checkout_link",expect.objectContaining({p_hash:hashIvaLink(token),p_client:"client",p_conversation:"conversation"}));expect(JSON.stringify(rpc.mock.calls)).not.toContain(token);});
 it("does not attribute malformed or absent cookies",async()=>{vi.stubEnv("IVA_SALES_ATTRIBUTION_ENABLED","true");const req=new Request("https://example.test",{headers:{cookie:"iva_checkout_link=invalid"}});expect(readIvaLinkCookie(req)).toBeNull();expect(await attributeReservationBatch(req,"client","batch",["r"])).toBe(0);expect(rpc).not.toHaveBeenCalled()});
 it("links the authenticated client and actual reservation IDs, not supplied browser identity",async()=>{vi.stubEnv("IVA_SALES_ATTRIBUTION_ENABLED","true");rpc.mockResolvedValue({data:2,error:null});const token="A".repeat(43);const req=new Request("https://example.test",{headers:{cookie:"iva_checkout_link="+token}});expect(await attributeReservationBatch(req,"verified-client","batch",["a","b"])).toBe(2);expect(rpc).toHaveBeenCalledWith("iva_link_reservation_batch",{p_hash:hashIvaLink(token),p_client:"verified-client",p_batch:"batch",p_reservations:["a","b"]})});
});