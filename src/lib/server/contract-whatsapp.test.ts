import {describe,it,expect,vi} from "vitest";
vi.mock("server-only",()=>({}));
vi.mock("@/lib/server/supabase-admin",()=>({createSupabaseAdmin:vi.fn()}));
import {contractRecipient,confirmationOutcome} from "./contract-whatsapp";
describe("contract WhatsApp confirmation",()=>{
 it("normalizes only valid Brazilian destinations",()=>{expect(contractRecipient("(31) 99999-1234")).toBe("5531999991234");expect(contractRecipient("123")).toBeNull();});
 it("retries explicit unavailable template errors, not ambiguous delivery",()=>{expect(confirmationOutcome(false,400,132001,null)).toBe("retry");expect(confirmationOutcome(false,400,132015,null)).toBe("retry");expect(confirmationOutcome(false,500,0,null)).toBe("uncertain");expect(confirmationOutcome(false,429,0,null)).toBe("uncertain");expect(confirmationOutcome(true,200,0,"wamid.test")).toBe("accepted");expect(confirmationOutcome(false,400,100,null)).toBe("rejected");});
});
