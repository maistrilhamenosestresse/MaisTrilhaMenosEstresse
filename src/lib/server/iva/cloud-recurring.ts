import "server-only";
import {createHmac,randomInt,randomUUID,timingSafeEqual} from "node:crypto";
import {createSupabaseAdmin} from "@/lib/server/supabase-admin";
import {requireServerEnv} from "@/lib/server/env";
import {encryptAssistantContent,decryptAssistantContent} from "@/lib/server/assistant-crypto";
import {accountByPhone,accountByEmail,deliverBookingCode} from "./cloud-booking";
import {cloudPurchaseTarget} from "./cloud-purchase";
import {normalizeCustomerText,isPublicCatalogQuestion,resolveGuideContact} from "./customer-entry";
import {raceLinkIntent,raceLinkMessage,raceJoinMessage} from "./concierge-core";
import {listPlans,createRecurringCharge,setRecurringCancellation,retryRecurringCharge,uuid,currency,dueLabel,today,plansTable,installmentsTable} from "@/lib/server/recurring-payments";
type Option={id:string;title:string;description?:string};
type Reply={text:string;ui?:{kind:"list";rows:Option[];button?:string}|{kind:"buttons";rows:Option[]}|{kind:"link";title:string;url:string};restricted:true};
type Session={id:string;from:string;stage:"email"|"otp"|"ready"|"confirm";clientId?:string;authId?:string;emailProof?:string;codeHash?:string;codeUntil?:number;verifiedUntil?:number;planId?:string;ids?:string[];view?:"paid"|"open";page?:number;purpose?:"race"|"payments"|"link"};
const table="nivi_recurring_auth_test";
const mac=(x:string)=>createHmac("sha256",requireServerEnv("RATE_LIMIT_SECRET")).update("nivi-recurring:v1:"+x).digest("hex");
const key=(from:string)=>mac("sender:"+from);
const reply=(text:string):Reply=>({text,restricted:true});
const buttons=(text:string,rows:Option[]):Reply=>({...reply(text),ui:{kind:"buttons",rows}});
const cancel={id:"rec_cancel",title:"Encerrar consulta"};
const menu={id:"rec_menu",title:"Minhas parcelas"};
const retry={id:"rec_retry",title:"Reenviar código"};
const emailOption={id:"rec_email",title:"Outro e-mail"};
const guide={id:"iva_menu_guide",title:"Falar com guia"};
const list=(text:string,rows:Option[],button="Escolher opção"):Reply=>({...reply(text),ui:{kind:"list",rows,button}});
const enabled=(from:string)=>process.env.NIVI_META_INBOX_ENABLED==="true"&&cloudPurchaseTarget(from);
async function save(s:Session){const ciphertext=encryptAssistantContent(JSON.stringify(s));if(!ciphertext)throw Error("encryption");const {error}=await createSupabaseAdmin().from(table).upsert({sender_key:key(s.from),ciphertext,expires_at:new Date(Date.now()+15*60000).toISOString()},{onConflict:"sender_key"});if(error)throw error;}
async function load(from:string){const {data,error}=await createSupabaseAdmin().from(table).select("ciphertext,expires_at").eq("sender_key",key(from)).maybeSingle();if(error)throw error;if(!data||Date.parse(data.expires_at)<=Date.now())return null;const s=JSON.parse(decryptAssistantContent(data.ciphertext)) as Session;return s.from===from?s:null;}
export async function clearRecurringSession(from:string){const {error}=await createSupabaseAdmin().from(table).delete().eq("sender_key",key(from));if(error)throw error;}
async function account(s:Session){
 if(!s.clientId||!s.authId||!s.emailProof)return null;
 const db=createSupabaseAdmin();const {data:c,error}=await db.from("clients").select("id,email,auth_user_id").eq("id",s.clientId).eq("auth_user_id",s.authId).maybeSingle();
 if(error||!c?.email||mac("email:"+String(c.email).trim().toLowerCase())!==s.emailProof)return null;
 const {data:{user},error:ue}=await db.auth.admin.getUserById(s.authId);
 return !ue&&user?.email_confirmed_at&&user.email?.toLowerCase()===String(c.email).trim().toLowerCase()?c:null;
}
async function limit(scope:string,max:number,seconds:number){const {data,error}=await createSupabaseAdmin().rpc("consume_api_rate_limit",{p_rate_key:mac("limit:"+scope),p_limit:max,p_window_seconds:seconds});return !error&&data===true;}
type Account=Awaited<ReturnType<typeof accountByPhone>>;
async function issue(s:Session,c:Account,attemptEmail:string){
 if(!await limit("send:"+s.from,1,60)||!await limit("send15:"+s.from,3,900)||!await limit("mail:"+attemptEmail,3,900))return buttons("O limite de envio foi atingido. Tente novamente após até 15 minutos.",[retry,emailOption,cancel]);
 s.stage="otp";s.clientId=c?.id;s.authId=c?.auth_user_id;s.emailProof=c?mac("email:"+c.email.trim().toLowerCase()):undefined;delete s.codeHash;delete s.codeUntil;delete s.verifiedUntil;await save(s);
 if(!c)return buttons("Não consegui confirmar o envio. Confira o e-mail do cadastro.",[retry,emailOption,cancel]);
 const code=String(randomInt(0,1000000)).padStart(6,"0");
 try{await deliverBookingCode(c.email,code,s.purpose==="link"?"receber seu link da Corrida Mais Trilha":s.purpose==="race"?"consultar sua Corrida Mais Trilha":"consultar seus pagamentos recorrentes");}catch{return buttons("Não consegui enviar o código agora. Tente novamente.",[retry,emailOption,cancel]);}
 s.codeHash=mac("otp:"+s.id+":"+s.from+":"+code);s.codeUntil=Date.now()+300000;await save(s);
 return buttons("Enviei um código de 6 dígitos para o e-mail cadastrado. Digite somente o código para acessar sua consulta.",[retry,emailOption,cancel]);
}
function raceIntent(text:string){return /\b(?:corrida|ranking|classificacao|(?:minha|qual(?: e)? (?:a )?minha) posicao|quant[oa]s? (?:indicacoes|pontos|indicados|pessoas indiquei)|(?:meus|minhas) (?:pontos|indicacoes|indicados)|(?:estou|fiquei) em que lugar|pontuacao)\b/.test(normalizeCustomerText(text));}
async function raceLink(s:Session):Promise<Reply>{
 if(!s.clientId||!s.verifiedUntil||s.verifiedUntil<=Date.now()||!await account(s))return reply("Confirme sua identidade novamente para receber seu link.");
 const {data,error}=await createSupabaseAdmin().from("corrida_competitors").select("referral_code,terms_accepted_at").eq("client_id",s.clientId).maybeSingle();
 if(error)return reply("Não consegui buscar seu link agora. Tente de novo em instantes.");
 if(!data?.terms_accepted_at||!/^[A-Z0-9]{8,16}$/.test(String(data.referral_code||"")))return {text:raceJoinMessage(),ui:{kind:"link",title:"Entrar na Corrida",url:"https://www.maistrilhasmenosestresse.com/corrida/participar"},restricted:true};
 return {text:raceLinkMessage("https://www.maistrilhasmenosestresse.com/cadastro?ref="+encodeURIComponent(String(data.referral_code))),restricted:true};
}
async function raceSummary(s:Session):Promise<Reply>{
 if(!s.clientId||!s.verifiedUntil||s.verifiedUntil<=Date.now()||!await account(s))return reply("Confirme sua identidade novamente para consultar a Corrida.");
 const {data,error}=await createSupabaseAdmin().rpc("corrida_private_summary",{p_client:s.clientId});
 if(error)return reply("Não consegui consultar o ranking agora. Tente novamente.");
 if(!data?.registered)return reply("Você ainda não está inscrito na Corrida Mais Trilha ou falta aceitar o regulamento. Acesse https://www.maistrilhasmenosestresse.com/perfil.");
 return buttons("*Sua Corrida Mais Trilha* 🏆\nPosição: "+data.position+"º de "+data.total+" participantes\nPontuação: "+data.points+" pontos\nIndicações confirmadas: "+data.confirmed+"\nIndicações pendentes: "+data.pending+"\nInterações pontuadas: "+data.interactions+"\nCompras de indicados: "+data.referredPurchases,[{id:"rec_race",title:"Atualizar ranking"},{id:"rec_menu",title:"Minhas parcelas"},cancel]);
}
function intent(text:string){return /\b(?:boletos?|mensalidades?|pagamentos? recorrentes?|parcelas? (?:mensais|vencidas|em aberto|pagas)|comprovantes? (?:dos? boletos?|das? parcelas?|de mensalidades?)|(?:minhas|meus) parcelas?|quitar (?:tudo|parcelas|boletos)|adiantar (?:parcela|boleto)|antecipar (?:parcela|boleto))\b/.test(normalizeCustomerText(text));}
function wantsPaid(text:string){return /\b(?:comprovantes?|pagas?|historico|ja paguei)\b/.test(normalizeCustomerText(text));}
function wantsAll(text:string){return /\b(?:quitar|pagar tudo|pagar todas|liquidar|antecipar todas)\b/.test(normalizeCustomerText(text));}
async function show(s:Session){
 const plans=await listPlans(s.clientId);const items=plans.flatMap(p=>p.nivi_recurring_installments_test.filter(i=>s.view==="paid"?i.status==="paid":i.status==="open").map(i=>({p,i}))).sort((a,b)=>a.i.due_date.localeCompare(b.i.due_date));
 const page=Math.max(0,s.page||0),start=page*6,part=items.slice(start,start+6);
 if(!items.length)return buttons(s.view==="paid"?"Não encontrei parcelas pagas neste módulo.":"Não há parcelas em aberto neste módulo.",[{id:s.view==="paid"?"rec_open":"rec_paid",title:s.view==="paid"?"Em aberto":"Ver pagas"},cancel,guide]);
 const rows:Option[]=part.map(({p,i})=>({id:(s.view==="paid"?"rec_receipt:":"rec_select:")+i.id,title:(p.title.slice(0,15)+" "+i.number+"/"+p.installment_count).slice(0,24),description:dueLabel(i.due_date)+" · "+currency(i.amount_cents)+" · "+(i.status==="paid"?"Pago":i.due_date<today()?"Vencido":"Em aberto")}));
 if(start+6<items.length)rows.push({id:"rec_more",title:"Mais parcelas"});
 if(page>0)rows.push({id:"rec_first",title:"Primeira página"});
 rows.push({id:s.view==="paid"?"rec_open":"rec_paid",title:s.view==="paid"?"Em aberto":"Parcelas pagas"});
 if(s.view!=="paid"&&rows.length<10)rows.push({id:"rec_all",title:"Quitar plano"});
 return list(s.view==="paid"?"Aqui estão as parcelas pagas. Escolha uma para consultar o registro do pagamento.":"Estas são suas parcelas em aberto. Você pode pagar uma parcela futura ou vencida, ou consultar a quitação de um plano.",rows,"Escolher parcela");
}
async function chooseAll(s:Session){
 const plans=(await listPlans(s.clientId)).filter(p=>p.nivi_recurring_installments_test.some(i=>i.status==="open"));
 if(!plans.length)return reply("Não há parcelas em aberto.");
 if(plans.length===1)return prepare(s,plans[0].id,plans[0].nivi_recurring_installments_test.filter(i=>i.status==="open").map(i=>i.id));
 return list("Qual plano você quer quitar?",plans.slice(0,9).map(p=>({id:"rec_all:"+p.id,title:p.title.slice(0,24),description:currency(p.nivi_recurring_installments_test.filter(i=>i.status==="open").reduce((n,i)=>n+i.amount_cents,0))})).concat([{...cancel,description:"Fechar consulta"}]),"Escolher plano");
}
async function prepare(s:Session,planId:string,ids:string[]){
 const plan=(await listPlans(s.clientId)).find(p=>p.id===planId);
 const items=plan?.nivi_recurring_installments_test.filter(i=>ids.includes(i.id)&&i.status==="open");
 if(!plan||!items?.length||items.length!==ids.length)return reply("A seleção mudou. Consulte suas parcelas novamente.");
 const orderIds=[...new Set(items.map(i=>i.order_id).filter(Boolean))];
 if(orderIds.length===1&&items.every(i=>i.order_id===orderIds[0])){
  const linked=plan.nivi_recurring_installments_test.filter(i=>i.status==="open"&&i.order_id===orderIds[0]);
  const raw=linked[0]?.nivi_recurring_orders_test,order=Array.isArray(raw)?raw[0]:raw;
  if(order?.state==="pending"||order?.state==="uncertain"){
   s.stage="confirm";s.planId=planId;s.ids=linked.map(i=>i.id);await save(s);
   return list("*"+plan.title+"*\n"+linked.length+" parcela(s) · "+currency(linked.reduce((n,i)=>n+i.amount_cents,0))+"\nJá existe uma tentativa de pagamento. Se o Pix não abrir, você pode gerar um novo link para a mesma parcela. Use apenas um link.",[...(order.state==="pending"?[{id:"rec_resume_charge",title:"Retomar pagamento"},{id:"rec_suspend_charge",title:"Cancelar cobrança"}]:[]),{id:"rec_new_charge",title:"Gerar novo link"},menu],"Escolher opção");
  }
 }
 if(plan.mode==="pix_manual"&&ids.length>1)return buttons("Para quitar todas as parcelas Pix exclusivas em um único pagamento, fale com a equipe. A API da InfinitePay não permite agrupar as cobranças do app.",[guide,menu,cancel]);
 s.stage="confirm";s.planId=planId;s.ids=ids;await save(s);
 return buttons("*"+plan.title+"*\n"+items.length+" parcela(s) · "+currency(items.reduce((n,i)=>n+i.amount_cents,0))+"\n"+(plan.mode==="checkout"?"Você pode pagar via Pix ou cartão. As taxas do cartão são por sua conta e serão exibidas antes de confirmar.":"Pagamento Pix pelo link da cobrança vinculada.")+"\nConfirma que deseja receber a cobrança?",[{id:"rec_pay",title:"Gerar pagamento"},menu,cancel]);
}
export async function handleRecurring(from:string,text:string):Promise<Reply|undefined>{
 if(!enabled(from))return undefined;
 const t=normalizeCustomerText(text),link=raceLinkIntent(text)||text==="rec_race_link",race=!link&&(raceIntent(text)||text==="rec_race"),requested=intent(text)||race||link,action=text.startsWith("rec_");
 let s=await load(from);
 if(!s&&!requested&&!action)return undefined;
 if(t==="rec_cancel"||/^(?:cancelar|sair|encerrar)$/.test(t)&&s){await clearRecurringSession(from);return reply("Consulta encerrada. Nenhuma cobrança existente foi cancelada.");}
 if(s&&(resolveGuideContact(text)||isPublicCatalogQuestion(text)||/^meta_(?:trail|buy|catalog|main_menu)/.test(text)||/^(?:quero (?:reservar|comprar) (?:uma |a )?(?:trilha|aventura|viagem)|explorar aventuras|ver outras trilhas|menu)$/.test(t))){await clearRecurringSession(from);return undefined;}
 if(!s){if(action&&!requested)return reply("Sua consulta expirou. Escreva meus boletos para entrar novamente.");s={id:randomUUID(),from,stage:"email",purpose:link?"link":race?"race":"payments",view:wantsPaid(text)?"paid":"open",page:0};await save(s);const c=await accountByPhone(from);if(link&&!c){await clearRecurringSession(from);return {text:"Não achei este número de WhatsApp em nenhum cadastro do Mais Trilha. Na Corrida, o WhatsApp precisa ser o mesmo do cadastro, senão seus pontos e indicações não contam. Atualize o telefone no seu perfil e me chama de novo com *meu link da corrida*. 🧡",ui:{kind:"link",title:"Atualizar cadastro",url:"https://www.maistrilhasmenosestresse.com/perfil"},restricted:true};}return c?issue(s,c,c.email.toLowerCase()):buttons("Para consultar seus dados, informe o e-mail cadastrado no Mais Trilha.",[cancel]);}
 if(link){s.purpose="link";await save(s);if(s.verifiedUntil&&s.verifiedUntil>Date.now()&&await account(s))return raceLink(s);const c=await accountByPhone(from);if(!c||c.id!==s.clientId&&s.clientId){await clearRecurringSession(from);return reply("Para mandar seu link com segurança, o WhatsApp precisa ser o mesmo do cadastro. Atualize o telefone no seu perfil e tente de novo.");}return issue(s,c,c.email.toLowerCase());}
 if(race){s.purpose="race";await save(s);if(s.verifiedUntil&&s.verifiedUntil>Date.now()&&await account(s))return raceSummary(s);if(s.stage==="email")return reply("Informe seu e-mail cadastrado para consultar a Corrida.");if(s.stage==="otp")return buttons("Digite o código de seis dígitos enviado ao e-mail cadastrado.",[retry,emailOption,cancel]);}
 if(t==="rec_email"){s.stage="email";delete s.clientId;delete s.authId;delete s.emailProof;delete s.codeHash;delete s.verifiedUntil;await save(s);return reply("Qual é o seu e-mail cadastrado?");}
 if(t==="rec_retry"||/^(?:reenviar codigo|novo codigo)$/.test(t)){
 const c=await account(s);if(c){const original=await accountByEmail(c.email.trim().toLowerCase());return issue(s,original,c.email.toLowerCase());}s.stage="email";await save(s);return reply("Informe seu e-mail cadastrado.");
 }
 if(s.stage==="email"){const email=text.trim().toLowerCase();if(email.length>254||!/^[^\s@%]+@[^\s@]+\.[^\s@]+$/.test(email))return reply("Digite o e-mail completo do cadastro.");return issue(s,await accountByEmail(email),email);}
 if(s.stage==="otp"){
 const code=/^(?:codigo\s+)?(\d{6})$/.exec(t)?.[1];if(!code)return buttons("Digite o código de 6 dígitos que chegou ao seu e-mail.",[retry,emailOption,cancel]);
 if(!s.codeHash||!s.codeUntil||s.codeUntil<=Date.now()||!await limit("verify:"+from,5,900))return buttons("Código expirado ou limite de segurança atingido.",[retry,cancel]);
 const expected=Buffer.from(s.codeHash,"hex"),actual=Buffer.from(mac("otp:"+s.id+":"+from+":"+code),"hex");if(expected.length!==actual.length||!timingSafeEqual(expected,actual)||!await account(s))return reply("Código inválido. Confira e tente novamente.");
 delete s.codeHash;delete s.codeUntil;s.stage="ready";s.verifiedUntil=Date.now()+10*60000;await save(s);return s.purpose==="link"?raceLink(s):s.purpose==="race"?raceSummary(s):show(s);
 }
 if(!s.verifiedUntil||s.verifiedUntil<=Date.now()||!await account(s)){await clearRecurringSession(from);return reply("Sua autenticação expirou. Escreva meus boletos para confirmar sua identidade novamente.");}
 if(t==="rec_paid"||wantsPaid(text)&&!action){s.view="paid";s.page=0;s.stage="ready";await save(s);return show(s);}
 if(t==="rec_open"||t==="rec_menu"||requested&&!wantsAll(text)){s.purpose="payments";s.view="open";s.page=0;s.stage="ready";await save(s);return show(s);}
 if(t==="rec_more"||t==="rec_first"){s.page=t==="rec_first"?0:(s.page||0)+1;await save(s);return show(s);}
 if(t==="rec_all"||wantsAll(text))return chooseAll(s);
 if(text.startsWith("rec_all:")&&uuid(text.slice(8))){const plan=(await listPlans(s.clientId)).find(p=>p.id===text.slice(8));if(plan)return prepare(s,plan.id,plan.nivi_recurring_installments_test.filter(i=>i.status==="open").map(i=>i.id));}
 if(text.startsWith("rec_select:")||text.startsWith("rec_receipt:")){
 const receipt=text.startsWith("rec_receipt:"),id=text.slice(receipt?12:11);if(!uuid(id))return reply("Parcela inválida.");
 const plans=await listPlans(s.clientId);for(const p of plans){const i=p.nivi_recurring_installments_test.find(x=>x.id===id);if(!i)continue;if(!receipt)return prepare(s,p.id,[id]);if(i.status!=="paid")return reply("Essa parcela ainda não está confirmada.");
 const o=Array.isArray(i.nivi_recurring_orders_test)?i.nivi_recurring_orders_test[0]:i.nivi_recurring_orders_test;
 return buttons("*Registro de pagamento*\n"+p.title+" — parcela "+i.number+"\nValor da parcela: "+currency(i.amount_cents)+"\nVencimento: "+dueLabel(i.due_date)+"\nPago em: "+(i.paid_at?new Date(i.paid_at).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}):"Não informado")+"\nForma: "+(o?.capture_method==="credit_card"?"Cartão":o?.capture_method==="pix"?"Pix":i.manual_method==="credit_card"?"Cartão (baixa administrativa)":i.manual_method==="other"?"Outro (baixa administrativa)":"Pix (baixa administrativa)")+"\nReferência: "+(o?.transaction_nsu||i.manual_receipt||"Não informada")+"\nEste é o registro interno, não o comprovante bancário original.",[{id:"rec_paid",title:"Outras pagas"},menu,cancel]);}
 return reply("Não encontrei essa parcela no seu cadastro.");
 }
 if(t==="rec_new_charge"&&s.stage==="confirm"&&s.planId&&s.ids?.length&&s.clientId){
  return buttons("O Pix anterior pode continuar válido. Confira no seu banco se não houve pagamento. Você confirma que não pagou e quer um novo link para a mesma cobrança? Use somente o novo link.",[{id:"rec_confirm_new",title:"Confirmar novo link"},menu,cancel]);
 }
 if(t==="rec_confirm_new"&&s.stage==="confirm"&&s.planId&&s.ids?.length&&s.clientId){
  try{
   const p=(await listPlans(s.clientId)).find(p=>p.id===s.planId);
   const selected=p?.nivi_recurring_installments_test.filter(i=>s.ids!.includes(i.id)&&i.status==="open")||[];
   const orderId=selected[0]?.order_id;
   if(!orderId||selected.length!==s.ids.length||selected.some(i=>i.order_id!==orderId))throw Error("Cobrança não encontrada ou já paga.");
   const c=await retryRecurringCharge(orderId,{clientId:s.clientId});
   s.stage="ready";delete s.ids;delete s.planId;await save(s);
   return {...reply("Novo link gerado para a mesma cobrança. Ignore o anterior e pague somente uma vez."),ui:{kind:"link",title:"Abrir novo pagamento",url:c.url}};
  }catch(e){return buttons(e instanceof Error?e.message:"Não consegui gerar um novo link.",[menu,guide,cancel]);}
 }
 if((t==="rec_resume_charge"||t==="rec_suspend_charge")&&s.stage==="confirm"&&s.planId&&s.ids?.length&&s.clientId){
  try{
   const p=(await listPlans(s.clientId)).find(p=>p.id===s.planId);
   const selected=p?.nivi_recurring_installments_test.filter(i=>s.ids!.includes(i.id)&&i.status==="open")||[];
   const orderId=selected[0]?.order_id;
   if(!orderId||selected.length!==s.ids.length||selected.some(i=>i.order_id!==orderId))throw Error("Cobrança não encontrada.");
   await setRecurringCancellation(orderId,t==="rec_suspend_charge",{clientId:s.clientId});
   if(t==="rec_suspend_charge"){s.stage="ready";delete s.ids;delete s.planId;await save(s);return buttons("Solicitação registrada. O link da InfinitePay ainda pode estar válido. Não pague por ele se desistiu; a parcela continua em aberto até a conciliação.",[menu,guide,cancel]);}
   const c=await createRecurringCharge(s.clientId,s.planId,s.ids);
   s.stage="ready";delete s.ids;delete s.planId;await save(s);
   return {...reply("Aqui está o mesmo link. Confira o pagamento na InfinitePay."),ui:{kind:"link",title:"Retomar pagamento",url:c.url}};
  }catch(e){return buttons(e instanceof Error?e.message:"Não consegui alterar a cobrança.",[menu,guide,cancel]);}
 }
 if(t==="rec_pay"&&s.stage==="confirm"&&s.planId&&s.ids?.length&&s.clientId){
 try{const c=await createRecurringCharge(s.clientId,s.planId,s.ids);s.stage="ready";delete s.ids;delete s.planId;await save(s);return {...reply("Aqui está a cobrança. Se fechar a página, consulte Minhas parcelas para retomar ou solicitar cancelamento. Confira os dados antes de pagar. A baixa "+(c.manual?"será confirmada pela equipe.":"ocorre após confirmação da InfinitePay.")),ui:{kind:"link",title:"Abrir pagamento",url:c.url}};}catch(e){return buttons(e instanceof Error?e.message:"Não consegui preparar a cobrança.",[menu,guide,cancel]);}
 }
 return buttons("Você quer consultar parcelas em aberto, pagamentos anteriores ou encerrar a consulta?",[menu,{id:"rec_paid",title:"Parcelas pagas"},cancel]);
}
export {sendScheduledRecurringReminders as sendOverdueReminders} from "@/lib/server/iva/recurring-reminders";
