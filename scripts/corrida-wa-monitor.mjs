import http from 'node:http';import crypto from 'node:crypto';import fs from 'node:fs';import pg from 'pg';
for(const line of fs.readFileSync('.env.local','utf8').split(/\r?\n/)){const m=line.match(/^\s*([A-Z_]+)\s*=\s*(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].replace(/^(['"])(.*)\1$/,'$2');}
const e=process.env,base=e.WA_AKG_API_URL?.replace(/\/$/,'')||'',session=e.WA_AKG_SESSION_ID,secret=e.WA_AKG_WEBHOOK_SECRET,groups=new Set((e.CORRIDA_GROUP_JIDS||'').split(',').map(s=>s.trim()).filter(s=>/^\d+@g\.us$/.test(s)));
if(!base||!session||!secret||!groups.size||!e.DATABASE_URL)throw Error('Missing monitor configuration');
const pool=new pg.Pool({connectionString:e.DATABASE_URL,ssl:{rejectUnauthorized:false},max:4});
const clean=x=>typeof x==='string'?x.replace(/:\d+(?=@)/,'').trim():'';
const parse=x=>{const o=x&&typeof x==='object'?x:null,raw=clean(o?.id||o?.jid||x),explicit=clean(o?.phoneNumber||o?.phone||o?.pn);let phone=[explicit,raw].map(x=>x.endsWith('@s.whatsapp.net')?x.split('@')[0]:x).find(x=>/^55[1-9]\d{9,10}$/.test(x));let jid=phone?phone+'@s.whatsapp.net':raw;return /^\d+@(s\.whatsapp\.net|lid)$/.test(jid)?{jid,phone:phone||null}:null;};
const api=async(path,method='GET',data)=>{const r=await fetch(base+'/api'+path,{method,headers:{'X-API-Key':e.WA_AKG_API_KEY,'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{}),signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('gateway HTTP '+r.status);return r.json();};
const ses=encodeURIComponent(session);
const member=async(c,g,p,action)=>c.query('select public.corrida_monitor_member($1,$2,$3,$4)',[g,p.jid,p.phone,action]);
async function event(payload){
 if(payload.sessionId!==session)return;
 const d=payload.data||{},g=clean(d.jid||d.from||d.key?.remoteJid||d.remoteJid);
 if(!groups.has(g))return;
 if(payload.event==='group.participant'&&['add','remove'].includes(d.action)&&Array.isArray(d.participants)){
  for(const x of d.participants){const p=parse(x);if(p)await member(pool,g,p,d.action);}
  console.log('Group membership event',d.action,d.participants.length);return;
 }
 if(!['message.received','message.sent'].includes(payload.event))return;
 const type=String(d.type||d.messageType||'').toUpperCase();if(['UNKNOWN','PROTOCOL','STATUS','POLL_UPDATE'].includes(type))return;
 const p=[d.senderPhoneJid,d.participantPhoneJid,d.key?.participantAlt,d.sender,d.key?.participant,d.participant].map(parse).find(x=>x?.phone)||[d.sender,d.key?.participant,d.participant].map(parse).find(Boolean);
 const id=String(d.key?.id||d.keyId||d.id||'');if(!p||id.length<3||id.length>256)return;
 const timestamp=Number(d.messageTimestamp||d.timestamp||0);const at=timestamp?new Date(timestamp<1e12?timestamp*1000:timestamp):new Date();
 if(!Number.isFinite(at.getTime())||at.getTime()<Date.now()-7*86400000||at.getTime()>Date.now()+300000)return;
 const kind=type==='REACTION'||d.message?.reactionMessage?'reaction':'message';
 if(kind==='reaction'&&d.message?.reactionMessage?.text==='')return;
 if(kind==='message'&&!d.content&&!d.text&&!d.message&&!['IMAGE','VIDEO','AUDIO','DOCUMENT','STICKER','VOICE','PTT','POLL','LOCATION','CONTACT'].includes(type))return;
 await pool.query('select public.corrida_monitor_interaction($1,$2,$3,$4,$5,$6)',[g,p.jid,p.phone,id,kind,at.toISOString()]);
}
const server=http.createServer(async(req,res)=>{
 if(req.method==='GET'&&req.url==='/health'){res.writeHead(200).end('monitor online');return;}
 if(req.method!=='POST'||req.url!=='/webhook'){res.writeHead(404).end();return;}
 try{let chunks=[],size=0;for await(const chunk of req){size+=chunk.length;if(size>1024*1024){res.writeHead(413).end();return;}chunks.push(chunk);}
 const raw=Buffer.concat(chunks),sig=String(req.headers['x-webhook-signature']||'');const expected='sha256='+crypto.createHmac('sha256',secret).update(raw).digest('hex');
 if(sig.length!==expected.length||!crypto.timingSafeEqual(Buffer.from(sig),Buffer.from(expected))){res.writeHead(401).end();return;}
 await event(JSON.parse(raw.toString('utf8')));res.writeHead(200).end('ok');
 }catch(err){console.error('Monitor event failed',err.code||err.message);res.writeHead(503).end('retry');}
});
let running=false;
async function sync(){
 if(running)return;running=true;
 try{const list=await api('/sessions');const s=list.data?.find(x=>x.sessionId===session||x.id===session);if(s?.status!=='CONNECTED'&&s?.status!=='AUTHENTICATED'&&s?.status!=='READY'){console.log('Session status:',s?.status||'unknown');return;}
 for(const g of groups){
  const started=new Date();const data=await api('/groups/'+ses+'/'+encodeURIComponent(g));const raw=data.participants||data.data?.participants;
  if(!Array.isArray(raw)||!raw.length)throw Error('Group roster unavailable');
  const parts=raw.map(parse).filter(Boolean);const c=await pool.connect();
  try{await c.query('begin');await c.query("select pg_advisory_xact_lock(hashtext('corrida-group:'||$1))",[g]);
   for(const p of parts)await member(c,g,p,'add');
   // Reconcile departures only when all roster identities have known phones and the response is complete.
   if(parts.length===raw.length&&parts.every(p=>p.phone)){
    const known=new Set(parts.flatMap(p=>[p.phone,p.phone.length===12?p.phone.slice(0,4)+'9'+p.phone.slice(4):p.phone.length===13&&p.phone[4]==='9'?p.phone.slice(0,4)+p.phone.slice(5):p.phone]));
    const {rows}=await c.query("select participant_jid,phone_e164 from public.ai_group_participants where group_jid=$1 and membership_state='active' and phone_e164 is not null and last_seen_at <= $2 and coalesce(group_joined_at,first_seen_at) <= $2",[g,started]);
    for(const p of rows)if(!known.has(p.phone_e164))await member(c,g,{jid:p.participant_jid,phone:p.phone_e164},'remove');
   }
   await c.query('commit');console.log('Group roster synchronized:',parts.length,'unresolved:',parts.filter(p=>!p.phone).length);
  }catch(err){await c.query('rollback');throw err;}finally{c.release();}
 }
 await pool.query('select public.corrida_sync_referral_sales(null)');
 }catch(err){console.error('Group sync:',err.code||err.message);}finally{running=false;}
}
server.listen(3101,'127.0.0.1',()=>{console.log('Silent group monitor listening on 127.0.0.1:3101');void sync();setInterval(sync,60000);});
