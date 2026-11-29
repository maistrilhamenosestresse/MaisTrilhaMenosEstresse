import {describe,it,expect,vi} from "vitest";
vi.mock("@/lib/server/supabase-admin",()=>({createSupabaseAdmin:vi.fn()}));
import {buildCorridaRanking} from "./corrida-ranking";
describe("Corrida ranking",()=>{
 it("ranks ledger totals, ties and zero scores; hides other identifiers",()=>{
  const r=buildCorridaRanking([{id:"a",name:"Ana Silva"},{id:"b",name:"Bruno Costa"},{id:"c",name:"Cris Souza"},{id:"d",name:"Dani"}],[{competitor_id:"a",points:10},{competitor_id:"b",points:1},{competitor_id:"b",points:9},{competitor_id:"c",points:1},{competitor_id:"unknown",points:30}],"b");
  expect(r.ownPosition).toBe(1);expect(r.total).toBe(4);expect(r.top.map(x=>x.position)).toEqual([1,1,3,4]);expect(r.top[1]).toEqual({name:"Bruno",points:10,position:1,isMe:true});
 });
});