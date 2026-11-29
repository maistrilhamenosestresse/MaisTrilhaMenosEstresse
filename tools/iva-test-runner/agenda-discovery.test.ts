import {describe,it,expect} from "vitest";
import {discoverAgendas,fuzzyTitleCandidates} from "../../src/lib/server/iva/agenda-discovery";
import {shouldUsePrivateTrailSupervisor} from "../../src/lib/server/iva/private-supervisor";
import type {IvaAgenda} from "../../src/lib/server/iva/tools/agendas";
const a=(id:string,title:string,date:string,km:number|null,description=""):IvaAgenda=>({id,title,date,distance_km:km,description,price:100,max_capacity:20,duration_hours:null,meeting_point:null,difficulty:null});
const list=[a("a","Réveillon Cavernas do Peruaçu","2026-12-28",8),a("b","Caparaó","2027-01-29",20,"Acampamento com barraca"),a("c","Serra Azul","2027-01-15",10),a("d","Delfinópolis","2027-03-26",null)];
describe("descoberta dinâmica",()=>{
 it.each(["Oi quero saber se tem vaga para final do reveoin","revenão","Não é essa é o do final do ano","virada do ano"])("identifica %s",q=>{expect(discoverAgendas(q,list)?.candidates.map(a=>a.id)).toEqual(["a"]);expect(shouldUsePrivateTrailSupervisor(q,false)).toBe(true);});
 it("lista todas de janeiro",()=>expect(discoverAgendas("tem vaga na trilha de janeiro",list)?.candidates.map(a=>a.id)).toEqual(["b","c"]));
 it("busca acampamento cadastrado",()=>expect(discoverAgendas("quero uma trilha de acampamento",list)?.candidates.map(a=>a.id)).toEqual(["b"]));
 it("compara distâncias conhecidas e reconhece dados faltantes",()=>expect(discoverAgendas("quero a maior trilha que você tem",list)).toMatchObject({candidates:[list[1]],missingMetric:true}));
 it("corrige nomes próximos sem escolher empate",()=>expect(fuzzyTitleCandidates("quero caparao",list).map(a=>a.id)).toEqual(["b"]));
 it("interpreta alternativas e exclui o destino atual",()=>{const r=discoverAgendas("Além dessa qual a outra grande",list,"b");expect(r?.candidates.every(a=>a.id!=="b")).toBe(true);expect(shouldUsePrivateTrailSupervisor("Além dessa qual a outra grande",false)).toBe(true);});
 it("oferece alternativas quando dificuldade não está cadastrada",()=>{const r=discoverAgendas("Qual a outra maior mais difícil",list,"a");expect(r?.missingMetric).toBe(true);expect(r?.candidates.length).toBe(3);});
 it("ordena a próxima saída por data",()=>{const r=discoverAgendas("Qual a mais próxima",list);expect(r?.nearest).toBe(true);expect(r?.candidates[0].id).toBe("a");expect(shouldUsePrivateTrailSupervisor("Qual a mais próxima",false)).toBe(true);});
 it("não usa outro mês como alternativa silenciosa",()=>expect(discoverAgendas("tem trilha de abril",list)?.candidates).toEqual([]));
});