import Link from "next/link";
import AdventureCarousel from "./AdventureCarousel";
import ProfileRaceAction from "./ProfileRaceAction";
import ProfileSettings from "./ProfileSettings";
import BillsList from "./BillsList";
import {getProfileBills} from "@/lib/server/profile-bills";
import {getCorridaRanking} from "@/lib/server/corrida-ranking";
import {Suspense} from "react";
import Image from "next/image";
import {redirect} from "next/navigation";
import {Mountain,Trophy,Users,CalendarDays,UserRound,Wallet,ChevronRight,Link2,UserCheck,MessageCircle,ShoppingBag} from "lucide-react";
import {requireAuthenticatedUser,resolveAuthenticatedClient} from "@/lib/server/auth";
import {createSupabaseAdmin} from "@/lib/server/supabase-admin";
export const dynamic="force-dynamic";
const number=(n:number|null)=>n===null?"—":n.toLocaleString("pt-BR");
const date=(s:string)=>new Date(s.slice(0,10)+"T12:00:00").toLocaleDateString("pt-BR");
function safeImage(value:unknown){return typeof value==="string"&&(value.startsWith("/")&&!value.startsWith("//")||value.startsWith("https://"))?value:null}
async function loadBookings(db:ReturnType<typeof createSupabaseAdmin>,clientId:string){
 const pageSize=200;
 const query=(offset:number)=>db.from("reservas").select("id,status_pagamento,agendas(id,title,date,images)",{count:"exact"}).eq("client_id",clientId).order("created_at",{ascending:false}).order("id",{ascending:false}).range(offset,offset+pageSize-1);
 const first=await query(0);
 if(first.error||!first.data)return first;
 const rows=[...first.data];
 for(let offset=rows.length;offset<(first.count??rows.length);){
  const next=await query(offset);
  if(next.error)return {...first,data:null,error:next.error};
  if(!next.data?.length)break;
  rows.push(...next.data);
  offset+=next.data.length;
 }
 return {...first,data:rows};
}
export default async function Profile(){
 const auth=await requireAuthenticatedUser();if(auth.response)redirect("/corrida/entrar?acesso=conta");
 const client=await resolveAuthenticatedClient(auth.user);if(!client)redirect("/cadastro");
 const db=createSupabaseAdmin();
 const [race,bookings]=await Promise.all([
 db.from("corrida_competitors").select("id,terms_accepted_at").eq("client_id",client.id).maybeSingle(),
 loadBookings(db,client.id)]);
 const [scores,invites]=race.data?await Promise.all([
 db.from("corrida_score_events").select("points,event_kind",{count:"exact"}).eq("competitor_id",race.data.id).limit(1000),
 db.from("corrida_invites").select("id,status,joined_at,invitee_competitor_id",{count:"exact"}).eq("competitor_id",race.data.id).limit(1000)
 ]):[null,null];
 const scoresUnavailable=Boolean(race.error||scores?.error||(scores?.count??0)>(scores?.data?.length??0));
 const points=scoresUnavailable?null:(scores?.data||[]).reduce((n,s)=>n+Number(s.points),0);
 const trips=scoresUnavailable?null:(scores?.data||[]).filter(s=>s.event_kind==="trip_completed").length;
 const messages=scoresUnavailable?null:(scores?.data||[]).filter(s=>s.event_kind==="message").length;
 const referralsUnavailable=Boolean(race.error||invites?.error||(invites?.count??0)>(invites?.data?.length??0));
 const referred=referralsUnavailable?null:invites?.count??0;
 const joined=referralsUnavailable?null:(invites?.data||[]).filter(i=>i.status==="confirmed"&&i.joined_at).length;
 const referralPurchases=race.data?await db.from("corrida_score_events").select("details",{count:"exact"}).eq("competitor_id",race.data.id).eq("event_kind","referral_purchase").limit(1000):null;
 const purchaseUnavailable=Boolean(race.error||referralPurchases?.error||(referralPurchases?.count??0)>(referralPurchases?.data?.length??0));
 const purchasedIds=new Set((referralPurchases?.data||[]).map(s=>s.details?.invite_id).filter(Boolean));
 const purchased=referralsUnavailable||purchaseUnavailable?null:(invites?.data||[]).filter(i=>purchasedIds.has(i.id)).length;
 const accepted=Boolean(race.data?.terms_accepted_at);
 const profilePhoto=safeImage(client.photo_url);
 const today=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const next=(bookings.data||[]).map(row=>({row,agenda:Array.isArray(row.agendas)?row.agendas[0]:row.agendas})).filter(({row,agenda})=>row.status_pagamento==="pago"&&agenda?.date&&agenda.date.slice(0,10)>=today).sort((a,b)=>String(a.agenda?.date).localeCompare(String(b.agenda?.date)))[0];
 const rank=accepted&&race.data?await getCorridaRanking(race.data.id).catch(()=>null):null;
 const stats=[{label:"Cadastros indicados",value:referred,icon:UserCheck},{label:"Entraram no grupo",value:joined,icon:MessageCircle},{label:"Compraram trilhas",value:purchased,icon:ShoppingBag}];
 return (
 <main className="min-h-screen bg-[#f3f5f7] px-3 pb-12 pt-24 text-[#152637] sm:px-8 sm:pt-28">
 <div className="mx-auto max-w-4xl space-y-5 sm:space-y-7">
 <header className="relative isolate overflow-hidden rounded-[26px] bg-[#122b40] px-4 py-5 text-white shadow-sm sm:px-8 sm:py-7">
 <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(105deg,rgba(12,31,49,.98),rgba(16,43,63,.86),rgba(54,63,75,.52)),url('/assets/sobre-cta-montanhas.png')] bg-cover bg-center"/>
 <div className="flex items-center gap-4 sm:gap-6">
 <div className="relative grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-full border-2 border-white/90 bg-[#284357] text-orange-300 sm:h-28 sm:w-28">
 {profilePhoto?<Image src={profilePhoto} alt="Foto de perfil" fill sizes="112px" unoptimized className="object-cover"/>:<UserRound size={36}/>}
 </div>
 <div className="min-w-0 flex-1"><h1 className="break-words text-xl font-bold leading-tight sm:text-3xl">{client.full_name||"Aventureiro"}</h1><p className="mt-1 text-xs text-white/75 sm:text-sm">Aventureiro Mais Trilha</p></div>
 </div>
 <div className="mt-5 grid grid-cols-3 divide-x divide-white/20 rounded-xl bg-white/5 py-3">
 {stats.map(({label,value,icon:Icon})=><div key={label} className="flex min-w-0 flex-col items-center justify-center gap-1 px-1 text-center sm:flex-row sm:gap-2 sm:px-2 sm:text-left"><Icon size={21} className="shrink-0 text-orange-300"/><div className="min-w-0"><span className="block text-[10px] leading-tight text-white/80 sm:text-xs">{label}</span><strong className="block text-xl leading-tight tabular-nums">{number(value)}</strong></div></div>)}
 </div>
 <div className="mt-4 grid grid-cols-2 gap-2">
 <ProfileSettings name={String(client.full_name||"")} email={String(client.email||auth.user.email||"")} phone={String(client.phone||"")} photo={profilePhoto} emergencyName={String(client.emergency_contact_name||"")} emergencyPhone={String(client.emergency_contact_phone||"")} accepted={accepted} termsUnavailable={Boolean(race.error)}/>
 <Link href="/agenda" className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#f59a60] px-2 text-xs font-bold text-[#102431] sm:text-sm"><Mountain size={17}/> Explorar trilhas</Link>
 </div>
 </header>
 <div className="grid grid-cols-2 gap-3">
 <a href="#minhas-trilhas" className="flex min-w-0 items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-5"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-orange-50 text-[#b95216]"><CalendarDays size={21}/></span><span className="min-w-0 flex-1"><strong className="block text-xs sm:text-sm">Próxima aventura</strong><span className="mt-1 block break-words text-[11px] leading-snug text-slate-600">{bookings.error?"Indisponível":next?.agenda?.title||"Nenhuma confirmada"}</span>{next?.agenda?.date&&<span className="block text-[11px] text-slate-500">{date(next.agenda.date)}</span>}</span><ChevronRight size={15} className="hidden shrink-0 text-slate-400 sm:block"/></a>
 <a href="#painel-aventureiro" className="flex min-w-0 items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-5"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-orange-50 text-[#b95216]"><Trophy size={21}/></span><span className="min-w-0 flex-1"><strong className="block text-xs sm:text-sm">Minha Corrida</strong><span className="mt-1 block text-[11px] text-slate-600">{accepted?rank?.ownPosition!=null?rank.ownPosition+"º lugar":"Ver pontuação":"Participar"}</span></span><ChevronRight size={15} className="hidden shrink-0 text-slate-400 sm:block"/></a>
 </div>
 <section id="minhas-trilhas" className="scroll-mt-24">
 {(bookings.error||!bookings.data?.length)?<><h2 className="mb-3 text-lg font-bold">Minhas trilhas</h2><div className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">{bookings.error?<p role="alert">Não foi possível consultar suas reservas.</p>:<p>Nenhuma reserva registrada. <Link href="/agenda" className="font-semibold text-[#a84c17] underline">Ver agenda</Link></p>}</div></>:<div className="[&_h2]:text-[#152637] [&_h2_svg]:hidden [&_button]:!text-[#a84c17] [&_button]:!bg-white [&_button]:!border-slate-200"><AdventureCarousel>{bookings.data.map(row=>{const a=Array.isArray(row.agendas)?row.agendas[0]:row.agendas;const cover=safeImage(Array.isArray(a?.images)?a.images[0]:null);return <article key={row.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="relative grid aspect-[4/3] place-items-center bg-[#29445a]">{cover?<Image src={cover} alt={a?.title||"Aventura"} fill sizes="(max-width:767px) 42vw, 220px" unoptimized className="object-cover"/>:<Mountain size={30} className="text-white/60"/>}<div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent px-3 pb-3 pt-8"><h3 className="text-sm font-bold leading-snug text-white">{a?.title||"Expedição"}</h3></div></div><div className="px-3 py-2 text-[11px] text-slate-600"><p>{a?.date?date(a.date):"Data indisponível"}</p><p className="mt-1 font-medium">{row.status_pagamento==="pago"?"Pagamento confirmado":String(row.status_pagamento||"Status indisponível")}</p></div></article>})}</AdventureCarousel></div>}
 </section>
 <Suspense fallback={<section className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600">Carregando pagamentos...</section>}><PaymentPanel clientId={client.id}/></Suspense>
 <section><h2 className="mb-3 text-lg font-bold">Link de indicação</h2><div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4"><span className="flex items-center gap-2 text-sm font-medium"><Link2 size={20} className="text-[#b95216]"/> Indique amigos</span><ProfileRaceAction kind="referral" registered={accepted}/></div></section>
 <section id="painel-aventureiro" className="scroll-mt-24 rounded-[24px] bg-gradient-to-br from-[#203b51] to-[#0e2234] p-4 text-white shadow-sm sm:p-6">
 <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold">Painel aventureiro</h2>{rank?.ownPosition!=null&&<span className="flex items-center gap-1 rounded-full border border-orange-300/40 bg-orange-300/10 px-3 py-1 text-xs font-semibold text-orange-200"><Trophy size={14}/>{rank.ownPosition}º lugar</span>}</div>
 <div className="mt-4 flex items-center gap-3"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white/10 text-orange-300"><Mountain size={27}/></span><div><strong className="block text-2xl tabular-nums">{number(points)} <span className="text-sm font-medium text-white/80">pontos da Corrida</span></strong><p className="text-xs text-white/70">{accepted?"Competição Mais Trilha":"Inscrição disponível"}</p></div></div>
 <div className="mt-4 [&>button]:w-full"><ProfileRaceAction kind="campaign" registered={accepted}/></div>
 <details className="mt-3 border-t border-white/15 pt-3 text-sm"><summary className="cursor-pointer font-medium text-white/85">Minhas conquistas</summary><dl className="mt-3 grid grid-cols-2 gap-3 text-xs text-white/80"><div><dt>Trilhas realizadas</dt><dd className="text-lg font-bold text-white">{number(trips)}</dd></div><div><dt>Interações pontuadas</dt><dd className="text-lg font-bold text-white">{number(messages)}</dd></div><div><dt>Reservas</dt><dd className="text-lg font-bold text-white">{number(bookings.error?null:bookings.count??0)}</dd></div><div><dt>Cadastros indicados</dt><dd className="text-lg font-bold text-white">{number(referred)}</dd></div></dl><p className="mt-3 text-xs text-white/65">Reserva paga não significa presença confirmada.</p></details>
 </section>
 
 </div>
 </main>
 );
}
async function PaymentPanel({clientId}:{clientId:string}){
 try{
  const plans=await getProfileBills(clientId);
  const open=plans.flatMap(p=>p.bills).filter(b=>b.status!=="paid");
  const overdue=open.filter(b=>b.status==="overdue").length;
  return <section id="meus-boletos" className="scroll-mt-24"><h2 className="mb-3 text-lg font-bold">Pagamentos</h2><details className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><summary className="flex cursor-pointer list-none items-center gap-3 p-4 [&::-webkit-details-marker]:hidden"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-orange-50 text-[#b95216]"><Wallet size={21}/></span><span className="min-w-0 flex-1"><strong className="block text-sm">{open.length?open.length+" parcela(s) em aberto":"Nenhuma parcela em aberto"}</strong>{overdue>0&&<span className="text-xs text-red-700">{overdue} vencida(s)</span>}</span><span className="flex shrink-0 items-center gap-1 text-xs font-bold text-[#a84c17]">Detalhes <ChevronRight size={15}/></span></summary><div className="bg-[#0b1c2b] p-3 text-[#f5f1e9] sm:p-5"><BillsList plans={plans}/></div></details></section>;
 }catch{return <section id="meus-boletos" className="rounded-2xl border border-slate-200 bg-white p-4"><h2 className="font-bold">Pagamentos</h2><p role="alert" className="mt-2 text-sm text-slate-600">Não foi possível consultar suas parcelas agora.</p></section>}
}
