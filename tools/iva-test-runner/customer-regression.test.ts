import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only",()=>({}));
function loadEnv(){
 const values=new Map(readFileSync(".env.local","utf8").split(/\r?\n/).flatMap(line=>{const m=/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line.trim());return m?[[m[1],m[2].replace(/^['"]|['"]$/g,"")]]:[];}));
 for(const key of ["NEXT_PUBLIC_SUPABASE_URL","SUPABASE_SERVICE_ROLE_KEY"])if(!process.env[key]&&values.get(key))process.env[key]=values.get(key);
 process.env.IVA_COMMERCIAL_AGENTS_ENABLED="false";
}
describe.skipIf(process.env.RUN_IVA_REAL_READONLY_ACCEPTANCE!=="true")("reprodução da conversa real de 28/11",()=>{
 it("mantém a trilha, calcula total, responde inclusos e embarque",async()=>{
  loadEnv();
  const {listUpcomingAgendas}=await import("../../src/lib/server/iva/tools/agendas");
  const {runIvaAgent}=await import("../../src/lib/server/iva/supervisor");
  const {shouldUsePrivateTrailSupervisor}=await import("../../src/lib/server/iva/private-supervisor");
  const [agenda]=await listUpcomingAgendas(1);
  expect(agenda?.id).toBeTruthy();
  expect(agenda.price).not.toBeNull();
  const request={agent:"vendas" as const,actorJid:"synthetic-context-regression",verified:false};
  const firstText="Quero saber valor da próxima trilha";
  expect(shouldUsePrivateTrailSupervisor(firstText,false)).toBe(true);
  const first=await runIvaAgent({...request,text:firstText});
  expect(first.context?.activeTrailId).toBe(agenda.id);
  const twoText="Quanto dá para 2 pessoas o que está incluso ?";
  expect(shouldUsePrivateTrailSupervisor(twoText,false,first.context)).toBe(true);
  const second=await runIvaAgent({...request,...first.context,text:twoText});
  expect(second.context?.activeTrailId).toBe(agenda.id);
  expect(second.context?.participantCount).toBe(2);
  expect(second.text).toContain((Number(agenda.price)*2).toLocaleString("pt-BR",{style:"currency",currency:"BRL"}));
  expect(second.text).toMatch(/Itens informados na descrição oficial|cadastro não especifica os itens inclusos/);
  if(agenda.title.includes("Lajeado")){expect(second.text).toContain("Café da manhã incluso");expect(second.text).toContain("Transporte ida e volta");expect(second.text).toContain("Guias credenciados");}
  const thirdText="Quais os ponto de embarque";
  expect(shouldUsePrivateTrailSupervisor(thirdText,false,second.context)).toBe(true);
  const third=await runIvaAgent({...request,...second.context,text:thirdText});
  expect(third.context?.activeTrailId).toBe(agenda.id);
  expect(third.text).toContain(agenda.meeting_point||"não estão cadastrados");
  console.info(JSON.stringify({first:first.text,second:second.text,third:third.text}));
 },30000);
 it("troca para a aventura nomeada e impede compra quando esgotada",async()=>{
  loadEnv();
  const {listUpcomingAgendas,agendaAvailability}=await import("../../src/lib/server/iva/tools/agendas");
  const {runIvaAgent}=await import("../../src/lib/server/iva/supervisor");
  const {matchExactAgendaTitle}=await import("../../src/lib/server/iva/private-supervisor");
  const upcoming=await listUpcomingAgendas(20);
  expect(upcoming.length).toBeGreaterThan(1);
  const target=upcoming.find(a=>a.title.includes("TIRADENTES"))||upcoming[1];
  const request={agent:"vendas" as const,actorJid:"synthetic-title-regression",verified:false};
  expect(matchExactAgendaTitle(target.title,upcoming)?.id).toBe(target.id);
  const named=await runIvaAgent({...request,text:target.title,activeTrailId:upcoming[0].id,activeTrailTitle:upcoming[0].title,pendingAction:"trail_details"});
  expect(named.context?.activeTrailId).toBe(target.id);
  expect(named.text).toContain("/agenda/"+target.id);
  const price=await runIvaAgent({...request,...named.context,text:"Quanto custa para duas pessoas?"});
  expect(price.context?.activeTrailId).toBe(target.id);
  const list=await runIvaAgent({...request,...price.context,text:"quais trilhas tem?"});
  expect(list.context?.activeTrailId).toBe("");
  for(const agenda of upcoming.slice(0,5)){
    const available=await agendaAvailability(agenda.id,agenda.max_capacity);
    if(available.available!==0)continue;
    expect(list.text).toContain("ESGOTADO");
    const blocked=await runIvaAgent({...request,text:"quero reservar",activeTrailId:agenda.id,activeTrailTitle:agenda.title,pendingAction:"trail_details"});
    expect(blocked.text).toContain("esgotada");
    expect(blocked.text).not.toContain("/agenda/"+agenda.id);
  }
  console.info(JSON.stringify({named:named.text,price:price.text,list:list.text}));
 },30000);
 it("reproduz a troca de Peruaçu esgotado para Caparaó e pedidos curtos",async()=>{
  loadEnv();
  const {listUpcomingAgendas,agendaAvailability}=await import("../../src/lib/server/iva/tools/agendas");
  const {runIvaAgent}=await import("../../src/lib/server/iva/supervisor");
  const {shouldUsePrivateTrailSupervisor}=await import("../../src/lib/server/iva/private-supervisor");
  const upcoming=await listUpcomingAgendas(20);
  const target=upcoming.find(a=>a.title.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase()==="caparao");
  const previous=upcoming.find(a=>a.title.includes("PERUAÇU"));
  expect(target).toBeTruthy();expect(previous).toBeTruthy();
  const request={agent:"vendas" as const,actorJid:"synthetic-caparao-regression",verified:false};
  let ctx=(await runIvaAgent({...request,text:"quais trilhas tem"})).context;
  const sold=await runIvaAgent({...request,...ctx,text:"quero RÉVEILLON CAVERNAS DO PERUAÇU tem vaga ?"});
  expect(sold.context?.activeTrailId).toBe(previous!.id);
  ctx=sold.context;
  const steps=["quero Caparaó  o que esta incluso","qual valor","qual valor Caparaó","quero comprar Caparaó"];
  for (const [i,message] of steps.entries()){
    expect(shouldUsePrivateTrailSupervisor(message,false,ctx)).toBe(true);
    const result=await runIvaAgent({...request,...ctx,text:message});
    expect(result.context?.activeTrailId).toBe(target!.id);
    if(i===0)expect(result.text).toMatch(/Itens informados na descrição oficial|cadastro não especifica os itens inclusos/);
    if(i===1||i===2)expect(result.text).toContain(Number(target!.price).toLocaleString("pt-BR",{style:"currency",currency:"BRL"}));
    if(i===3){const availability=await agendaAvailability(target!.id,target!.max_capacity);if(availability.available!=null&&availability.available>0)expect(result.text).toContain("/agenda/"+target!.id);}
    console.info(JSON.stringify({message,response:result.text}));
    ctx=result.context;
  }
 },30000);
});
