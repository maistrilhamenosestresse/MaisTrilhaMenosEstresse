import {PGlite} from "@electric-sql/pglite";
import {readFile,writeFile} from "node:fs/promises";
import {randomUUID} from "node:crypto";
import {expect,it,vi} from "vitest";
import {isolatedAdapter} from "./adapter";
const state=vi.hoisted(()=>({db:null as any,client:null as any,provider:{success:true,paid:false,amount:0,paid_amount:0,capture_method:"pix",installments:1},emails:0,whatsapp:0}));
vi.mock("server-only",()=>({}));
vi.mock("@/lib/server/supabase-admin",()=>({createSupabaseAdmin:()=>{if(!state.db)throw Error("Isolated DB required");return state.db}}));
vi.mock("@/lib/server/auth",()=>({requireAuthenticatedUser:async()=>({user:{id:"lab-auth"}}),resolveAuthenticatedClient:async()=>state.client}));
vi.mock("@/lib/server/rate-limit",()=>({enforceRateLimit:async()=>null}));
vi.mock("@/lib/server/env",()=>({requireServerEnv:(key:string)=>{if(key!=="AWS_S3_BUCKET_NAME")throw Error("Unexpected env "+key);return "homolog-only"}}));
vi.mock("@/lib/server/client-contracts",()=>({signClientContracts:async()=>undefined}));
vi.mock("@/lib/server/registration-notification",()=>({signRegistrationNotification:()=>"test-only"}));
vi.mock("@/lib/email",()=>({sendPurchaseEmail:async()=>{state.emails++}}));
vi.mock("@/lib/whatsapp",()=>({sendWhatsAppText:async()=>{state.whatsapp++}}));
vi.mock("@/lib/server/infinitepay",()=>({checkInfinitePayPayment:async()=>state.provider}));
vi.mock("@/lib/server/ai-operations",()=>({recordOperationalEvent:async(event:Record<string,unknown>)=>{if(!state.db)throw Error("Isolated DB required");await state.db.recordEvent(event)}}));
import {POST as register} from "@/app/api/clients/register/route";
import {POST as accept} from "@/app/api/corrida/inscricao/route";
import {confirmCorridaGroupJoin} from "@/lib/server/corrida";
import {corridaScoreInput} from "@/lib/server/corrida-group-event";
import {buildCorridaRanking} from "@/lib/server/corrida-ranking";
import {createIvaCheckoutLink,attributeReservationBatch,saleAttributionReport} from "@/lib/server/iva/sale-attribution";
import {GET as openCheckout} from "@/app/api/iva/reservation-link/route";
import {verifyAndProcessInfinitePayPayment} from "@/lib/server/infinitepay-payment-processing";
import {processConfirmedProviderPayment} from "@/lib/server/provider-payment-processing";
type Step={name:string,status:"passed"|"failed",detail:string};
const group="123456789@g.us",session="lab-session",origin="http://localhost:3198";
const request=(route:string,data:unknown)=>new Request(origin+route,{method:"POST",headers:{"content-type":"application/json","origin":origin},body:JSON.stringify(data)});
function cpf(n:number){let s=String(123450000+n);for(let len=9;len<=10;len++){const v=s.split("").reduce((a,c,i)=>a+Number(c)*(len+1-i),0)*10%11;s+=v===10?"0":String(v)}return s;}
function fixture(n:number,ref?:string){return {full_name:"Aventureiro Teste "+n,email:"teste"+n+"@example.invalid",cpf:cpf(n),rg:"TEST"+n,birth_date:"1990-01-01",phone:"3199900"+String(n).padStart(4,"0"),emergency_contact_name:"Contato Ficticio",emergency_contact_phone:"31999009999",signature_url:"https://homolog-only.s3.us-east-1.amazonaws.com/test.png",accepted_terms:true,corrida_ref:ref};}
it("homologacao integrada: cadastro, indicacao, WhatsApp, compra e ranking",async()=>{
 const steps:Step[]=[];const started=Date.now();let passed=false;const db=new PGlite();
 const q=(s:string,p:unknown[]=[])=>db.query(s,p);
 const one=async(s:string,p:unknown[]=[])=>Object.values((await q(s,p)).rows[0] as Record<string,unknown>)[0] as any;
 const step=async(name:string,fn:()=>Promise<string>)=>{try{const detail=await fn();steps.push({name,status:"passed",detail});console.log("PASS "+name+" - "+detail)}catch(e){steps.push({name,status:"failed",detail:e instanceof Error?e.message:String(e)});throw e}};
 const reg=async(n:number,ref?:string)=>{const r=await register(request("/api/clients/register",fixture(n,ref)));const j=await r.json();expect(r.status,j.error).toBe(200);expect(j.success).toBe(true);return j};
 const rules=async(c:any)=>{state.client=c;const r=await accept(request("/api/corrida/inscricao",{acceptRules:true}));const j=await r.json();expect(r.status,j.error).toBe(200);expect(j.referralCode).toMatch(/^[A-Z0-9]{8,16}$/);return j.referralCode as string};
 const phone=(c:any)=>"55"+String(c.phone).replace(/\D/g,"");
 const join=(c:any,action="add",g=group)=>confirmCorridaGroupJoin("group.participant",{jid:g,action,participants:[{id:"98765@lid",phoneNumber:phone(c)+"@s.whatsapp.net"}]});
 const points=(c:any)=>one("select coalesce(sum(s.points),0)::int from corrida_score_events s join corrida_competitors c on c.id=s.competitor_id where c.client_id=$1",[c.id]);
 let A:any,B:any,C:any,codeA="",codeB="",agenda=randomUUID(),batch=randomUUID(),rid="",token="";
 let metrics:Record<string,unknown>={};
 try{
  vi.stubEnv("CORRIDA_INTEGRATION_V2_ENABLED","true");vi.stubEnv("CORRIDA_GROUP_JIDS",group);vi.stubEnv("WA_AKG_SESSION_ID",session);vi.stubEnv("IVA_SALES_ATTRIBUTION_ENABLED","true");vi.stubEnv("AWS_REGION","us-east-1");vi.stubEnv("WHATSAPP_ADMIN_NUMBER","");vi.stubEnv("NEXT_PUBLIC_SITE_URL",origin);
  await step("Banco descartavel e migrations reais",async()=>{
   await db.exec(await readFile("tools/corrida-homolog/schema.sql","utf8"));
   for(const f of ["202611180001_corrida_mais_trilha.sql","202611180002_corrida_audit_and_trip_points.sql","202611180003_corrida_scoring.sql","202610140007_iva_commercial_funnel.sql","202611280001_corrida_integrity_v2.sql","202611280002_iva_sale_attribution.sql"])await db.exec(await readFile("supabase/migrations/"+f,"utf8"));
   const checkout=await readFile("supabase/migrations/202608070001_checkout_retry_recovery.sql","utf8");
   for(const name of ["create_pending_reservation","finalize_trail_payment"]){const start=checkout.indexOf("create or replace function public."+name+"(");const end=checkout.indexOf("$$;",start);if(start<0||end<0)throw Error("SQL function missing "+name);await db.exec(checkout.slice(start,end+3))}
   state.db={...isolatedAdapter(db),recordEvent:async(e:Record<string,unknown>)=>{await q("insert into ai_operational_events(source,event_type,external_id,actor_id,actor_name,content,metadata) values($1,$2,$3,$4,$5,$6,$7)",[e.source,e.event_type,e.external_id,e.actor_id,e.actor_name,e.content,e.metadata])}};
   return "6 migrations + 2 funcoes de checkout executadas no PostgreSQL em memoria";
  });
  await step("Cadastro e link do indicador",async()=>{A=(await reg(1)).client;codeA=await rules(A);expect(await points(A)).toBe(0);return "Rota real de cadastro e aceite geraram link exclusivo; 0 pontos"});
  await step("Novo cadastro pelo link",async()=>{const j=await reg(2,codeA);B=j.client;expect(j.corridaReferral).toMatchObject({recorded:true,reason:"pending_group_join"});expect(await one("select status from corrida_invites")).toBe("pending");expect(await points(A)).toBe(0);return "Convite pendente ligado ao novo ID; sem pontos antecipados"});
  await step("Bloqueio de cadastro duplicado",async()=>{const r=await register(request("/api/clients/register",fixture(2,codeA)));expect(r.status).toBe(409);expect(await one("select count(*)::int from clients")).toBe(2);return "HTTP 409 e nenhum cliente duplicado"});
  await step("Grupo incorreto e LID sem telefone",async()=>{expect((await join(B,"add","999@g.us")).processed).toBe(0);expect((await confirmCorridaGroupJoin("group.participant",{jid:group,action:"add",participants:["98765@lid"]})).processed).toBe(0);expect(await points(A)).toBe(0);return "Eventos nao elegiveis nao pontuam"});
  await step("Entrada no WhatsApp antes do aceite",async()=>{expect((await join(B)).processed).toBe(0);expect(await points(A)).toBe(0);codeB=await rules(B);expect(await points(A)).toBe(10);expect(await one("select status from corrida_invites")).toBe("confirmed");return "Telefone explicito associado ao cadastro; 10 pontos so depois do aceite"});
  await step("Reentrada e evento duplicado",async()=>{await join(B);await join(B,"remove");await join(B);expect(await points(A)).toBe(10);return "Repetir entrada e sair/voltar nao gera novos pontos"});
  await step("Indicacao em cascata",async()=>{C=(await reg(3,codeB)).client;await rules(C);expect((await join(C)).processed).toBe(1);expect(await points(A)).toBe(10);expect(await points(B)).toBe(10);return "Segundo indicador recebe 10 pontos; sem duplicar para o primeiro"});
  await step("Mensagens e limite diario",async()=>{for(let i=0;i<6;i++){const event=corridaScoreInput({event:"message.received",sessionId:session,data:{from:group,key:{id:"lab-msg-"+i,participant:phone(B)+"@s.whatsapp.net"},content:"Mensagem ficticia",type:"TEXT"}},[group],session);expect(event).not.toBeNull();const {data,error}=await state.db.rpc("corrida_award_message",{p_phone_e164:event!.phone,p_group_jid:event!.group,p_message_id:event!.messageId});expect(error).toBeNull();expect(data).toBe(i<5)}expect(await points(B)).toBe(15);return "5 mensagens validas = 5 pontos; sexta bloqueada"});
  await step("Link comercial IVa e reserva real no banco de teste",async()=>{const conversation=randomUUID(),jid=phone(B)+"@s.whatsapp.net";await q("insert into agendas values($1,'Expedicao ficticia',current_date+7,20,690)",[agenda]);await q("insert into whatsapp_client_identities values($1,$2,now())",[B.id,jid]);await q("insert into whatsapp_conversations values($1,$2,null)",[conversation,jid]);await one("select iva_record_inbound_interest($1,$2,false)",[B.id,agenda]);const url=await createIvaCheckoutLink({url:"https://example.invalid/agenda/"+agenda,agendaId:agenda,clientId:B.id,jid,conversationId:conversation,deliveryKey:"lab-delivery"});expect(url).not.toBeNull();token=new URL(url!).searchParams.get("token")!;const response=await openCheckout(new Request(url!));expect(response.status).toBe(303);expect(response.headers.get("location")).toContain(agenda);expect(response.headers.get("set-cookie")).toContain("HttpOnly");rid=await one("select create_pending_reservation($1,$2,$1,$3)",[B.id,agenda,batch]);await q("update reservas set valor_original=690 where id=$1",[rid]);const req=new Request(origin,{headers:{cookie:"iva_checkout_link="+token}});expect(await attributeReservationBatch(req,A.id,batch,[rid])).toBe(0);expect(await attributeReservationBatch(req,B.id,batch,[rid])).toBe(1);expect(await attributeReservationBatch(req,B.id,batch,[rid])).toBe(0);return "Link rastreado; reserva pendente; identidade errada e duplicidade bloqueadas"});
  const input={orderNsu:"LAB-ORDER",transactionNsu:"LAB-PAYMENT",slug:"lab-invoice"};
  const summary=async()=>one("select corrida_referral_purchase_summary(id) from corrida_competitors where client_id=$1",[A.id]);
  await step("Pagamento pendente e valor divergente",async()=>{await q("insert into infinitepay_checkouts(order_nsu,reference,status,expected_amount_cents,invoice_slug) values('LAB-ORDER',$1,'pending',69000,'lab-invoice')",["TRILHA:"+batch]);expect((await verifyAndProcessInfinitePayPayment(state.db,input)).paid).toBe(false);expect(await summary()).toBe(0);state.provider={...state.provider,paid:true,amount:68000,paid_amount:68000};await expect(verifyAndProcessInfinitePayPayment(state.db,input)).rejects.toThrow();expect(await one("select status_pagamento from reservas where id=$1",[rid])).toBe("pendente");return "Sem pagamento confirmado ou com valor incorreto, nenhuma conversao"});
  await step("Pagamento confirmado pelo provedor simulado",async()=>{state.provider={...state.provider,paid:true,amount:69000,paid_amount:69000};const r=await verifyAndProcessInfinitePayPayment(state.db,input);expect(r.paid).toBe(true);expect(r.duplicate).toBe(false);expect(await one("select status_pagamento from reservas where id=$1",[rid])).toBe("pago");expect(await summary()).toBe(1);const report=await saleAttributionReport(new Date(Date.now()-86400000).toISOString());expect(report?.confirmedConversions).toBe(1);expect(Number(report?.revenue)).toBe(690);expect(state.emails).toBe(1);metrics={referralPurchases:1,confirmedConversions:1,revenue:690,pointsA:await points(A),pointsB:await points(B)};return "Reserva paga R$ 690,00; 1 compra indicada e 1 conversao IVa; sem envio real"});
  await step("Repeticao de pagamento sem dupla venda",async()=>{expect((await verifyAndProcessInfinitePayPayment(state.db,input)).duplicate).toBe(true);expect(await processConfirmedProviderPayment(state.db,{reference:"TRILHA:"+batch,paymentId:input.transactionNsu,paidValue:690,billingType:"PIX_INFINITEPAY",provider:"INFINITEPAY"})).toBe("duplicate");expect(await one("select count(*)::int from ai_operational_events where event_type='purchase.completed'")).toBe(1);expect(await summary()).toBe(1);expect(state.emails).toBe(1);return "Mesmo pagamento nao duplica venda, evento ou notificacao"});
  await step("Ranking e cancelamento",async()=>{const participants=(await q("select id,name from corrida_competitors where terms_accepted_at is not null")).rows as any;const scores=(await q("select competitor_id,points from corrida_score_events")).rows as any;const own=await one("select id from corrida_competitors where client_id=$1",[B.id]);const ranking=buildCorridaRanking(participants,scores,own);expect(ranking.ownPosition).toBe(1);expect(ranking.top[0].points).toBe(15);await q("update reservas set status_pagamento='cancelado' where id=$1",[rid]);expect(await summary()).toBe(0);const report=await saleAttributionReport(new Date(Date.now()-86400000).toISOString());expect(report?.confirmedConversions).toBe(0);expect(Number(report?.revenue)).toBe(0);return "Ranking correto; cancelamento remove conversao e receita, sem alterar regra de indicacao"});
  passed=true;
 }finally{
  state.db=null;state.client=null;await db.close();vi.unstubAllEnvs();
  if(process.env.CORRIDA_LAB_REPORT)await writeFile(process.env.CORRIDA_LAB_REPORT,JSON.stringify({passed,steps,metrics,elapsedMs:Date.now()-started,finishedAt:new Date().toISOString(),isolated:true},null,2));
 }
},60000);