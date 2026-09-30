import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {NextResponse} from 'next/server';
import {assertSameOrigin,readJsonBody} from '@/lib/server/request';
import {enforceRateLimit} from '@/lib/server/rate-limit';
import {createSupabaseAdmin} from '@/lib/server/supabase-admin';

const secret=()=>process.env.GAME_REWARD_SECRET||process.env.RATE_LIMIT_SECRET||'';
const sign=(value:string)=>createHmac('sha256',secret()).update(value).digest('base64url');
const validId=(value:string)=>/^[a-zA-Z0-9-]{12,80}$/.test(value);

export async function GET(request:Request){
 const rate=await enforceRateLimit(request,'game-session',20,3600);if(rate)return rate;
 const sessionId=new URL(request.url).searchParams.get('sessionId')||'';
 if(!validId(sessionId)||!secret())return NextResponse.json({error:'Sessão indisponível.'},{status:400});
 const issued=Date.now().toString(36),payload=`${sessionId}.${issued}`;
 return NextResponse.json({nonce:`${payload}.${sign(payload)}`},{headers:{'cache-control':'no-store'}});
}

export async function POST(request:Request){
 const originError=assertSameOrigin(request);if(originError)return originError;
 const rate=await enforceRateLimit(request,'game-win',6,3600);if(rate)return rate;
 const parsed=await readJsonBody<{sessionId?:string;time?:number;nonce?:string;result?:string}>(request,8_000);if(parsed.response)return parsed.response;
 const sessionId=String(parsed.data.sessionId||''),nonce=String(parsed.data.nonce||''),time=Math.floor(Number(parsed.data.time));
 if(!validId(sessionId)||parsed.data.result!=='elixir-returned'||!Number.isFinite(time)||time<20||time>7200)return NextResponse.json({error:'A conquista não pôde ser validada.'},{status:400});
 const parts=nonce.split('.');if(parts.length!==3||parts[0]!==sessionId||!secret())return NextResponse.json({error:'Sessão de jogo inválida.'},{status:401});
 const payload=`${parts[0]}.${parts[1]}`,expected=Buffer.from(sign(payload)),received=Buffer.from(parts[2]);
 if(expected.length!==received.length||!timingSafeEqual(expected,received))return NextResponse.json({error:'Sessão de jogo inválida.'},{status:401});
 const issued=parseInt(parts[1],36);if(!Number.isFinite(issued)||Date.now()-issued>2*60*60*1000||Date.now()-issued<15_000)return NextResponse.json({error:'Tempo de aventura inválido.'},{status:409});
 const discountPercent=Math.min(50,Math.max(1,Number(process.env.DISCOUNT_PERCENT||10)));const validDays=Math.min(365,Math.max(1,Number(process.env.DISCOUNT_VALID_DAYS||30)));
 const coupon=`ELIXIR-${randomBytes(4).toString('hex').toUpperCase()}`;const validUntil=new Date(Date.now()+validDays*86400000).toISOString();
 const db=createSupabaseAdmin();const {data:existing}=await db.from('game_reward_claims').select('coupon_code,discount_percent,valid_until').eq('session_id',sessionId).maybeSingle();
 if(existing)return NextResponse.json({coupon:existing.coupon_code,discountPercent:existing.discount_percent,validUntil:existing.valid_until});
 const {error}=await db.from('game_reward_claims').insert({session_id:sessionId,coupon_code:coupon,discount_percent:discountPercent,valid_until:validUntil,play_seconds:time,status:'active'});
 if(error)return NextResponse.json({error:'Sua vitória foi salva localmente, mas o desconto não pôde ser emitido agora. Tente novamente.'},{status:503});
 return NextResponse.json({coupon,discountPercent,validUntil},{headers:{'cache-control':'no-store'}});
}
