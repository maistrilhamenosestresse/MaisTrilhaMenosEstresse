import {beforeEach,describe,expect,it,vi} from "vitest";
vi.mock("server-only",()=>({}));
vi.mock("@/lib/server/supabase-admin",()=>({createSupabaseAdmin:vi.fn()}));
import {createSupabaseAdmin} from "@/lib/server/supabase-admin";
import {IVA_OWNER_JID,canIvaAdmin,matchesConfiguredAdminPhone,requiredIvaAdminPermission,resolveIvaAdminIdentity,type IvaAdminIdentity} from "./admin-identity";
const lookup=vi.mocked(createSupabaseAdmin);
const eq=vi.fn(),maybeSingle=vi.fn();
const q={select:()=>q,eq:(...args:unknown[])=>{eq(...args);return q;},maybeSingle};
beforeEach(()=>{vi.clearAllMocks();lookup.mockReturnValue({from:()=>q} as never);maybeSingle.mockResolvedValue({data:{id:"owner-id",role:"owner"},error:null});});
describe("IVa proprietário exclusivo",()=>{
  it("exige registro ativo de proprietário e JID exato",async()=>{const x=await resolveIvaAdminIdentity(IVA_OWNER_JID);expect(canIvaAdmin(x,"finance")).toBe(true);expect(eq).toHaveBeenCalledWith("whatsapp_jid",IVA_OWNER_JID);expect(eq).toHaveBeenCalledWith("active",true);expect(eq).toHaveBeenCalledWith("role","owner");});
  it.each(["5531972479895@s.whatsapp.net","553172479896@s.whatsapp.net","553172479895@lid","553172479895@g.us","553172479895"])("nega identidade não confirmada %s",async jid=>{expect(await resolveIvaAdminIdentity(jid,[jid])).toBeNull();expect(lookup).not.toHaveBeenCalled();});
  it("nega sem registro e sem fallback configurado",async()=>{maybeSingle.mockResolvedValue({data:null,error:null});expect(await resolveIvaAdminIdentity(IVA_OWNER_JID,["31972479895"])).toBeNull();});
  it("nega indisponibilidade do banco",async()=>{maybeSingle.mockResolvedValue({data:null,error:{code:"offline"}});expect(await resolveIvaAdminIdentity(IVA_OWNER_JID)).toBeNull();});
  it("nega outro papel ou configuração sem id",()=>{for(const role of ["support","finance","operational"] as const){expect(canIvaAdmin({id:"x",role,source:"database"},"operations")).toBe(false);}expect(canIvaAdmin({id:null,role:"owner",source:"configuration"},"finance")).toBe(false);});
  it("identifica só alias de telefone confirmado, nunca LID",()=>{expect(matchesConfiguredAdminPhone(IVA_OWNER_JID,["31972479895"])).toBe(true);expect(matchesConfiguredAdminPhone("553172479895@lid",["31972479895"])).toBe(false);});
  it("separa operações e financeiro",()=>{expect(requiredIvaAdminPermission("relatório de indicações")).toBe("finance");expect(requiredIvaAdminPermission("faturamento")).toBe("finance");expect(requiredIvaAdminPermission("lista da van")).toBe("operations");});
});
