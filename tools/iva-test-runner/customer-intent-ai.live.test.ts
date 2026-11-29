import {describe,it,expect,vi} from "vitest";
vi.mock("server-only",()=>({}));
import nextEnv from "@next/env";
import {inferPublicCustomerIntent} from "../../src/lib/server/iva/customer-intent-ai";
describe("classificador NVIDIA com mensagens sintéticas",()=>{
 it.skipIf(process.env.RUN_IVA_INTENT_LIVE!=="true")("interpreta gíria e pedido informal sem criar reserva",async()=>{
  const before=process.env.NODE_ENV; Object.assign(process.env,{NODE_ENV:"development"}); nextEnv.loadEnvConfig(process.cwd(),true,console,true); Object.assign(process.env,{NODE_ENV:before||"test"});
  expect(Boolean(process.env.NVIDIA_API_KEY)).toBe(true);
  const agendas=[{id:"a",title:"Caparaó"},{id:"b",title:"Cachoeira do Lajeado"}];
  const originalFetch=globalThis.fetch;
  vi.stubGlobal("fetch",async (...args:Parameters<typeof fetch>)=>{const response=await originalFetch(...args);const data=await response.clone().json().catch(()=>({}));console.log(JSON.stringify({status:response.status,finish:data.choices?.[0]?.finish_reason,content:data.choices?.[0]?.message?.content,reasoningLength:String(data.choices?.[0]?.message?.reasoning_content||"").length}));return response;});
  const result=await inferPublicCustomerIntent("ô trem bão, sai por quanto essa ida pro Caparao?",agendas);
  vi.unstubAllGlobals();
  console.log(JSON.stringify({recognized:result?.text||null}));
  expect(result?.text).toBe("qual valor Caparaó");
 },15000);
});