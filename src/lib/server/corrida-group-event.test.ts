import {describe,it,expect} from "vitest";
import {parseCorridaParticipant,corridaScoreInput} from "./corrida-group-event";
const group="123@g.us",session="test-session";
const base={sessionId:session,event:"message.received",data:{from:group,key:{id:"abc",fromMe:false,participant:{id:"999@lid",phoneNumber:"5531999999999@s.whatsapp.net"}},type:"TEXT",content:"Oi"}};
describe("Corrida signed group events",()=>{
 it("accepts explicit phones but never treats LIDs as numbers",()=>{expect(parseCorridaParticipant("5531999999999@lid")?.phone).toBeNull();expect(parseCorridaParticipant({id:"99@lid",phoneNumber:"5531999999999"})).toEqual({jid:"5531999999999@s.whatsapp.net",phone:"5531999999999"});expect(corridaScoreInput(base,[group],session)?.phone).toBe("5531999999999");});
 it("rejects wrong session, wrong group, own messages and empty technical content",()=>{expect(corridaScoreInput(base,[group],"other")).toBeNull();expect(corridaScoreInput(base,[],session)).toBeNull();expect(corridaScoreInput({...base,data:{...base.data,key:{...base.data.key,fromMe:true}}},[group],session)).toBeNull();expect(corridaScoreInput({...base,data:{...base.data,type:"UNKNOWN",content:""}},[group],session)).toBeNull();});
});