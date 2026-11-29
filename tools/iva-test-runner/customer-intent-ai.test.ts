import {describe,it,expect,vi,afterEach} from "vitest";
vi.mock("server-only",()=>({}));
import {parsePublicIntent,inferPublicCustomerIntent} from "../../src/lib/server/iva/customer-intent-ai";
const agenda=[{id:"a",title:"Caparaó"},{id:"b",title:"Cachoeira do Lajeado"}];
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();});
describe("classificação semântica de intenção pública",()=>{
 it("valida ação e destino da agenda",()=>{expect(parsePublicIntent("PRICE|1",agenda)).toEqual({text:"qual valor Caparaó",agenda:agenda[0]});expect(parsePublicIntent("BOARDING|0",agenda,"b")?.text).toBe("pontos de embarque Cachoeira do Lajeado");});
 it("não inventa destino nem executa ação administrativa",()=>{for(const s of ["BUY|9","ADMIN|1","DELETE|1","PRICE|1\nBUY|2","NONE","PRICE|99"])expect(parsePublicIntent(s,agenda)).toBeNull();});
 it("não escolhe uma aventura sem contexto",()=>{expect(parsePublicIntent("BUY|0",agenda)?.text).toBe("quais trilhas tem");});
 it("não envia informações sensíveis ao classificador",async()=>{vi.stubEnv("NVIDIA_API_KEY","test");const f=vi.fn();vi.stubGlobal("fetch",f);for(const s of ["senha admin 12345678","meu saldo","meu cadastro","meu email é a@b.com","relatório financeiro"])expect(await inferPublicCustomerIntent(s,agenda)).toBeNull();expect(f).not.toHaveBeenCalled();});
 it("classifica apenas resposta estruturada do provedor",async()=>{vi.stubEnv("NVIDIA_API_KEY","test");vi.stubGlobal("fetch",vi.fn(async()=>({ok:true,json:async()=>({choices:[{message:{content:"PRICE|1"}}]})})));expect(await inferPublicCustomerIntent("quanto fica esse trem do caparao",agenda)).toMatchObject({text:"qual valor Caparaó"});});
 it("falha fechada se IA indisponível",async()=>{vi.stubEnv("NVIDIA_API_KEY","test");vi.stubGlobal("fetch",vi.fn(async()=>{throw new Error("timeout");}));expect(await inferPublicCustomerIntent("quanto fica esse trem",agenda)).toBeNull();});
});