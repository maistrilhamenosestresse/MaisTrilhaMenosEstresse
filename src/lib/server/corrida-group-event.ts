const phonePattern=/^55[1-9][0-9]{9,10}$/;
function cleanJid(value:unknown){return typeof value==="string"?value.trim().replace(/:\d+(?=@)/,""):""}
export function parseCorridaParticipant(value:unknown):{jid:string;phone:string|null}|null{
 const obj=value&&typeof value==="object"?value as Record<string,unknown>:null;
 const raw=cleanJid(obj?.id||obj?.jid||value);
 const explicit=cleanJid(obj?.phoneNumber);
 const number=[explicit,raw].map(x=>x.endsWith("@s.whatsapp.net")?x.split("@")[0]:x===explicit?x:"").find(x=>phonePattern.test(x));
 const jid=number?number+"@s.whatsapp.net":raw;
 if(!/^\d+@(s\.whatsapp\.net|lid)$/.test(jid))return null;
 return {jid,phone:number||null};
}
export function corridaScoreInput(payload:Record<string,any>,allowed:string[],session:string|undefined){
 const data=payload.data||{};
 if(!session||payload.sessionId!==session||payload.event!=="message.received"||data.key?.fromMe===true||data.fromMe===true)return null;
 const group=String(data.from||data.key?.remoteJid||"");
 if(!group.endsWith("@g.us")||!allowed.includes(group))return null;
 const participant=[data.senderPhoneJid,data.participantPhoneJid,data.key?.participantAlt,data.sender,data.key?.participant].map(parseCorridaParticipant).find(p=>p?.phone);
 const messageId=String(data.key?.id||data.id||"");
 const type=String(data.type||"").toUpperCase();
 const text=String(data.content||data.text||data.message?.conversation||data.message?.extendedTextMessage?.text||"").trim();
 if(!participant?.phone||messageId.length<3||messageId.length>256)return null;
 if(!text&&!["IMAGE","VIDEO","AUDIO","DOCUMENT","STICKER","VOICE","PTT"].includes(type))return null;
 if(["UNKNOWN","REACTION","PROTOCOL","STATUS"].includes(type))return null;
 return {group,actor:participant.jid,phone:participant.phone,messageId};
}