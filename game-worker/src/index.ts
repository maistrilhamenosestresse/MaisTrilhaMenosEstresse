interface RewardKV{get(key:string):Promise<string|null>;put(key:string,value:string,options?:{expirationTtl?:number}):Promise<void>}
interface Env{GAME_REWARDS:RewardKV;GAME_REWARD_SECRET:string;DISCOUNT_PERCENT:string;DISCOUNT_VALID_DAYS:string}
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});
const hex=(bytes:Uint8Array)=>[...bytes].map(value=>value.toString(16).padStart(2,'0')).join('').toUpperCase();
const decode=(value:string)=>Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(value.length/4)*4,'=')),char=>char.charCodeAt(0));
async function validNonce(sessionId:string,nonce:string,secret:string){const parts=nonce.split('.');if(parts.length!==3||parts[0]!==sessionId)return false;const issued=parseInt(parts[1],36);if(!Number.isFinite(issued)||Date.now()-issued>7200000||Date.now()-issued<15000)return false;const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);return crypto.subtle.verify('HMAC',key,decode(parts[2]),new TextEncoder().encode(`${parts[0]}.${parts[1]}`));}
export default{async fetch(request:Request,env:Env){
 if(request.method!=='POST')return json({error:'Método não permitido.'},405);
 const body=await request.json() as {sessionId?:string;time?:number;nonce?:string;result?:string};
 if(!body.sessionId||!body.nonce||body.result!=='elixir-returned'||Number(body.time)<20||!await validNonce(body.sessionId,body.nonce,env.GAME_REWARD_SECRET))return json({error:'Conquista inválida.'},400);
 const used=await env.GAME_REWARDS.get(`session:${body.sessionId}`);if(used)return json(JSON.parse(used));
 const coupon=`ELIXIR-${hex(crypto.getRandomValues(new Uint8Array(4)))}`;const days=Math.max(1,Number(env.DISCOUNT_VALID_DAYS||30));const result={coupon,discountPercent:Number(env.DISCOUNT_PERCENT||10),validUntil:new Date(Date.now()+days*86400000).toISOString()};
 await env.GAME_REWARDS.put(`session:${body.sessionId}`,JSON.stringify(result),{expirationTtl:days*86400});await env.GAME_REWARDS.put(`coupon:${coupon}`,JSON.stringify({...result,status:'active'}),{expirationTtl:days*86400});return json(result);
 }};
