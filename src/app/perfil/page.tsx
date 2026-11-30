import Link from "next/link";
import AdventureCarousel from "./AdventureCarousel";
import ProfileRaceAction from "./ProfileRaceAction";
import ProfileBills from "./ProfileBills";
import {Suspense} from "react";
import Image from "next/image";
import {redirect} from "next/navigation";
import {Mountain,Trophy,Users,FileCheck,CalendarDays,MessageCircle,Medal,UserRound} from "lucide-react";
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
 db.from("corrida_invites").select("id",{head:true,count:"exact"}).eq("competitor_id",race.data.id).eq("status","confirmed")
 ]):[null,null];
 const scoresUnavailable=Boolean(race.error||scores?.error||(scores?.count??0)>(scores?.data?.length??0));
 const points=scoresUnavailable?null:(scores?.data||[]).reduce((n,s)=>n+Number(s.points),0);
 const trips=scoresUnavailable?null:(scores?.data||[]).filter(s=>s.event_kind==="trip_completed").length;
 const messages=scoresUnavailable?null:(scores?.data||[]).filter(s=>s.event_kind==="message").length;
 const referred=race.error||invites?.error?null:invites?.count??0;
 const accepted=Boolean(race.data?.terms_accepted_at);
 const profilePhoto=safeImage(client.photo_url);
 const stats=[{label:"Reservas",value:bookings.error?null:bookings.count??0},{label:"Pontos",value:points},{label:"Indicações",value:referred}];
 return <main className="min-h-screen bg-[#0b1c2b] text-[#f5f1e9] px-4 pb-20 pt-24 sm:px-8 sm:pt-28"><div className="mx-auto max-w-4xl space-y-7">
 <header className="overflow-hidden rounded-3xl border border-white/10 bg-[#132b3b]">
 <div className="h-24 bg-gradient-to-br from-[#24534f] via-[#193d47] to-[#b96b38] sm:h-36"/>
 <div className="px-5 pb-6 sm:px-8">
 <div className="-mt-10 flex items-end justify-between gap-4"><div className="relative grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-full border-4 border-[#132b3b] bg-[#254052] text-[#f59a60] sm:h-28 sm:w-28">{profilePhoto?<Image src={profilePhoto} alt="Foto de perfil" fill sizes="112px" unoptimized className="object-cover"/>:<UserRound size={42}/>}</div><ProfileRaceAction kind="campaign" registered={accepted}/></div>
 <p className="mt-4 text-xs font-semibold tracking-[.2em] text-[#f59a60]">COMUNIDADE MAIS TRILHA</p><h1 className="mt-1 break-words text-2xl font-black sm:text-3xl">{client.full_name||"Aventureiro"}</h1><p className="mt-1 text-sm text-white/60">{race.error?"Corrida indisponível":accepted?"Participante da Corrida Mais Trilha":"Sua próxima aventura começa aqui."}</p>
 <div className="mt-6 grid grid-cols-3 divide-x divide-white/15 border-y border-white/10 py-4 text-center">{stats.map(s=><div key={s.label}><strong className="block text-xl font-black sm:text-2xl">{number(s.value)}</strong><span className="text-xs text-white/65 sm:text-sm">{s.label}</span></div>)}</div>
 <div className="mt-5 grid grid-cols-2 gap-3"><ProfileRaceAction kind="referral" registered={accepted}/><Link href="/agenda" className="rounded-xl border border-white/20 px-3 py-3 text-center text-sm font-semibold">Explorar aventuras</Link></div>
 </div></header>
 <section><h2 className="mb-3 flex items-center gap-2 text-lg font-bold"><Medal size={21} className="text-[#f59a60]"/> Minhas conquistas</h2><div className="grid grid-cols-3 gap-2 sm:gap-4">{[{icon:Mountain,title:"Trilhas realizadas",value:trips},{icon:Users,title:"Indicações confirmadas",value:referred},{icon:MessageCircle,title:"Mensagens pontuadas",value:messages}].map(({icon:Icon,title,value})=><div key={title} className="rounded-2xl border border-white/10 bg-[#132b3b] p-3 text-center sm:p-5"><Icon className="mx-auto text-[#f59a60]" size={25}/><strong className="mt-2 block text-xl">{number(value)}</strong><p className="mt-1 text-xs text-white/65">{title}</p></div>)}</div><p className="mt-2 text-xs text-white/50">Conquistas baseadas em eventos registrados. Reserva paga não significa presença confirmada.</p></section>
 <Suspense fallback={<section className="rounded-2xl border border-white/10 bg-[#132b3b] p-5 text-sm text-white/65">Carregando seus boletos...</section>}><ProfileBills clientId={client.id}/></Suspense>
 <section>{(bookings.error||!bookings.data?.length)&&<h2 className="mb-3 flex items-center gap-2 text-lg font-bold"><CalendarDays size={21} className="text-[#f59a60]"/> Minhas aventuras</h2>}
 {bookings.error?<p role="alert">Não foi possível consultar suas reservas.</p>:!bookings.data?.length?<div className="rounded-2xl border border-dashed border-white/20 p-8 text-center text-white/65">Nenhuma reserva registrada. Explore a agenda para começar.</div>:<AdventureCarousel>{bookings.data.map(row=>{const a=Array.isArray(row.agendas)?row.agendas[0]:row.agendas;const cover=safeImage(Array.isArray(a?.images)?a.images[0]:null);return <article key={row.id} className="overflow-hidden rounded-xl border border-white/10 bg-[#132b3b]"><div className="relative aspect-[4/3] grid place-items-center bg-[#254052]">{cover?<Image src={cover} alt={a?.title||"Aventura"} fill sizes="(max-width:767px) 42vw, 220px" unoptimized className="object-cover"/>:<Mountain size={30} className="text-white/30"/>}<span className="absolute bottom-2 left-2 rounded-md bg-black/75 px-2 py-1 text-[10px] font-semibold">{row.status_pagamento==="pago"?"Pagamento confirmado":String(row.status_pagamento||"Status indisponível")}</span></div><div className="p-3"><h3 className="text-sm font-bold">{a?.title||"Expedição"}</h3><p className="mt-1 text-xs text-white/60">{a?.date?date(a.date):"Data indisponível"}</p></div></article>})}</AdventureCarousel>}
 </section>
 <details className="rounded-2xl border border-white/10 bg-[#132b3b] p-5"><summary className="cursor-pointer font-bold">Meus dados e termos</summary><dl className="mt-4 space-y-3">{[["Nome",client.full_name],["E-mail",client.email],["WhatsApp",client.phone]].map(([label,value])=><div key={label}><dt className="text-xs text-white/60">{label}</dt><dd className="break-words">{value||"Não informado"}</dd></div>)}</dl><p className="mt-4 flex gap-2 text-sm"><FileCheck size={18}/>{race.error?"Aceite indisponível":accepted?"Regras da corrida aceitas":"Aceite da corrida não registrado"}</p><Link href="/termos-de-uso" className="mt-3 inline-block text-sm underline">Consultar termos</Link></details>
 </div></main>
}