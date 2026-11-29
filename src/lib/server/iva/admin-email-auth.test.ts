import {beforeEach,afterEach,describe,expect,it,vi} from "vitest";
vi.mock("server-only",()=>({}));
const {db,owner,send,rpc,insert,update}=vi.hoisted(()=>({db:vi.fn(),owner:vi.fn(),send:vi.fn(),rpc:vi.fn(),insert:vi.fn(),update:vi.fn()}));
vi.mock("@/lib/server/supabase-admin",()=>({createSupabaseAdmin:db}));
vi.mock("@/lib/server/env",()=>({getAdminEmails:()=>["owner@example.test"],requireServerEnv:(key:string)=>"test-"+key}));
vi.mock("nodemailer",()=>({default:{createTransport:()=>({sendMail:send})}}));
vi.mock("./admin-identity",()=>({IVA_OWNER_JID:"553172479895@s.whatsapp.net",isIvaOwnerJid:(x:string)=>x==="553172479895@s.whatsapp.net",resolveIvaAdminIdentity:owner}));
import {adminOtpHash,handleAdminEmailCommand,parseAdminEmailCommand,requestOwnerEmailCode,verifyOwnerEmailCode,resolveOwnerEmailAccount} from "./admin-email-auth";
const jid="553172479895@s.whatsapp.net";
const other="553172479896@s.whatsapp.net";
let verified=true,confirmed=true,mail="owner@example.test";
beforeEach(()=>{
 vi.clearAllMocks();vi.stubEnv("IVA_ADMIN_EMAIL_AUTH_ENABLED","true");verified=true;confirmed=true;mail="owner@example.test";
 owner.mockResolvedValue({id:"owner"});send.mockResolvedValue({accepted:["owner@example.test"]});rpc.mockResolvedValue({data:true,error:null});insert.mockResolvedValue({error:null});update.mockImplementation(()=>q);
 const result=(table:string)=>table==="whatsapp_client_identities"?{client_id:"client",verified_at:verified?"2026-01-01":null}:table==="clients"?{auth_user_id:"account",email:mail}:{role:"admin"};
 db.mockReturnValue({rpc,from:(table:string)=>({...q,maybeSingle:async()=>({data:result(table),error:null}),select:()=>{const a={eq:()=>a,not:()=>a,maybeSingle:async()=>({data:result(table),error:null})};return a;}}),auth:{admin:{getUserById:async()=>({data:{user:{id:"account",email:"owner@example.test",email_confirmed_at:confirmed?"2026-01-01":null}},error:null})}}});
});
const q={eq:()=>q,is:()=>q,gt:()=>q,insert,update,then:(f:(v:unknown)=>unknown)=>Promise.resolve({error:null}).then(f)};
afterEach(()=>vi.unstubAllEnvs());
describe("autenticação IVa por e-mail",()=>{
 it("distingue solicitações, códigos e encerramento",()=>{expect(parseAdminEmailCommand("IVa acesso admin campanhas")).toEqual({kind:"request",scope:"campaigns"});expect(parseAdminEmailCommand("IVa código admin 12345678")).toEqual({kind:"verify",code:"12345678"});expect(parseAdminEmailCommand("IVa sair admin")).toEqual({kind:"logout"});expect(parseAdminEmailCommand("qual próxima trilha")).toBeNull();expect(parseAdminEmailCommand(": IVa, acesso admin.")).toEqual({kind:"request",scope:"standard"});expect(parseAdminEmailCommand("IVa, acesso admin.")).toEqual({kind:"request",scope:"standard"});});
 it("aceita apenas oito dígitos do proprietário no privado",async()=>{
 expect(parseAdminEmailCommand(" 01234567 ",true)).toEqual({kind:"verify",code:"01234567"});
 expect(parseAdminEmailCommand("01234567")).toBeNull();
 expect(parseAdminEmailCommand("1234567",true)).toBeNull();
 expect(await handleAdminEmailCommand(other,"01234567",false)).toBeNull();
 expect(await handleAdminEmailCommand(jid,"01234567",true)).toBeNull();
 expect(rpc).not.toHaveBeenCalled();
 expect(await handleAdminEmailCommand(jid,"01234567",false)).toContain("Identidade confirmada");
 expect(rpc).toHaveBeenCalledWith("iva_consume_admin_grant",{p_hash:adminOtpHash("01234567"),p_jid:jid});
 });
 it("nega emissão e verificação com a proteção desativada",async()=>{vi.stubEnv("IVA_ADMIN_EMAIL_AUTH_ENABLED","false");expect(await requestOwnerEmailCode(jid)).toBe(false);expect(await verifyOwnerEmailCode(jid,"12345678")).toBe(false);expect(send).not.toHaveBeenCalled();expect(db).not.toHaveBeenCalled();});
 it("não envia para outro número ou grupo",async()=>{expect(await handleAdminEmailCommand(other,"IVa acesso admin",false)).toContain("indisponível");expect(await handleAdminEmailCommand(jid,"IVa acesso admin",true)).toContain("indisponível");expect(send).not.toHaveBeenCalled();});
 it("exige vínculo verificado, conta confirmada e e-mail correspondente",async()=>{expect(await resolveOwnerEmailAccount(jid)).toEqual({id:"account",email:"owner@example.test"});verified=false;expect(await resolveOwnerEmailAccount(jid)).toBeNull();verified=true;confirmed=false;expect(await resolveOwnerEmailAccount(jid)).toBeNull();confirmed=true;mail="other@example.test";expect(await resolveOwnerEmailAccount(jid)).toBeNull();});
 it("envia apenas ao e-mail vinculado e grava hash, não código",async()=>{expect(await requestOwnerEmailCode(jid)).toBe(true);const message=send.mock.calls[0][0];const code=message.text.match(/\b\d{8}\b/)[0];expect(message.to).toBe("owner@example.test");expect(insert).toHaveBeenCalledWith(expect.objectContaining({token_hash:adminOtpHash(code),issued_by:"account",permissions:["operations","finance","support"]}));expect(JSON.stringify(insert.mock.calls)).not.toContain(code);});
 it("nega emissão se rate limit negar",async()=>{rpc.mockResolvedValue({data:false,error:null});expect(await requestOwnerEmailCode(jid)).toBe(false);expect(send).not.toHaveBeenCalled();expect(insert).not.toHaveBeenCalled();});
 it("rejeita código inválido ou antigo e consulta RPC para código válido",async()=>{expect(await verifyOwnerEmailCode(jid,"abcdef")).toBe(false);expect(await verifyOwnerEmailCode(other,"12345678")).toBe(false);expect(await verifyOwnerEmailCode(jid,"12345678")).toBe(true);expect(rpc).toHaveBeenCalledWith("iva_consume_admin_grant",{p_hash:adminOtpHash("12345678"),p_jid:jid});rpc.mockResolvedValue({data:false,error:null});expect(await verifyOwnerEmailCode(jid,"12345678")).toBe(false);});
 it("não libera se o provedor de e-mail falha",async()=>{send.mockRejectedValue(new Error("SMTP unavailable"));expect(await requestOwnerEmailCode(jid)).toBe(false);expect(update).toHaveBeenCalledTimes(2);});
});
