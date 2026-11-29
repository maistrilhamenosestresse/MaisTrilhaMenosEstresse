"use client";
import {useCallback,useEffect,useState} from "react";
import Link from "next/link";
import {Copy,Share2,ArrowLeft,Link2,RefreshCw,Check,ChevronRight} from "lucide-react";
import {RaceRules} from "../RaceCampaign";
import RaceGameRanking, {type RaceRanking} from "./RaceGameRanking";
type Profile={registered:boolean;hasClient:boolean;name?:string;referralUrl?:string;points?:number;confirmed?:number;pending?:number;messages?:number;trips?:number;referredPurchases?:number|null;ranking?:RaceRanking|null;error?:string};
export function RaceDashboard({onRegistered}:{onRegistered?:()=>void}){
 const [data,setData]=useState<Profile|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(true),[copied,setCopied]=useState(false),[copyError,setCopyError]=useState(false),[accepted,setAccepted]=useState(false),[submitting,setSubmitting]=useState(false),[expired,setExpired]=useState(false);
 const load=useCallback(async(signal?:AbortSignal)=>{
   setLoading(true);setError("");setExpired(false);
   try{
     const r=await fetch("/api/corrida/perfil",{cache:"no-store",signal});
     if(r.status===401){setExpired(true);setData(null);throw Error("Sua sessão expirou. Entre novamente para acessar seu painel.")}
     const d=await r.json();if(!r.ok)throw Error(d.error||"Erro ao consultar perfil");
     if(!signal?.aborted)setData(d);
   }catch(e){if(!signal?.aborted)setError(e instanceof Error?e.message:"Não foi possível carregar o painel.")}
   finally{if(!signal?.aborted)setLoading(false)}
 },[]);
 useEffect(()=>{const c=new AbortController();void load(c.signal);return ()=>c.abort()},[load]);
 const url=data?.referralUrl&&typeof window!=="undefined"?new URL(data.referralUrl,process.env.NODE_ENV==="production"&&process.env.NEXT_PUBLIC_SITE_URL?process.env.NEXT_PUBLIC_SITE_URL:window.location.origin).toString():"";
 async function register(){
   if(!accepted||submitting)return;
   setSubmitting(true);setError("");
   try{
     const r=await fetch("/api/corrida/inscricao",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({acceptRules:true})});
     const d=await r.json();if(!r.ok)throw Error(d.error||"Não foi possível concluir a inscrição");
     await load();onRegistered?.();
   }catch(e){setError(e instanceof Error?e.message:"Não foi possível concluir a inscrição")}
   finally{setSubmitting(false)}
 }
 async function copy(){try{await navigator.clipboard.writeText(url);setCopied(true);setCopyError(false)}catch{setCopyError(true)}}
 return <div className="mt-race-content">
  <div className="mt-race-dashboard-heading mt-game-greeting"><div><span className="mt-race-kicker">MEU ESPAÇO NA CORRIDA</span><h2>{data?.registered?"Olá, "+data.name+"!":"Meu painel de aventureiro"}</h2></div><button className="mt-race-icon-button" aria-label="Atualizar painel" type="button" disabled={loading||submitting} onClick={()=>void load()}><RefreshCw size={18}/></button></div>
  {error&&<div className="mt-race-error" role="alert">{error} {expired&&<Link href="/corrida/entrar?acesso=conta">Entrar novamente</Link>}</div>}
  {loading&&!data&&<div className="mt-game-skeleton" role="status" aria-label="Carregando painel"><span/><span/><span/></div>}
  {data&&!data.registered&&<section className="mt-race-block">
    <h3>Desbloqueie seu link exclusivo</h3><p>{data.hasClient?"Aceite as regras para participar da corrida e convidar seus amigos.":"Conclua primeiro seu cadastro no Mais Trilha."}</p>
    {data.hasClient?<><RaceRules/><label className="mt-race-accept"><input type="checkbox" checked={accepted} onChange={e=>setAccepted(e.target.checked)}/><span>Li e aceito as regras da corrida e os Termos de Uso.</span></label><button type="button" className="mt-race-primary" disabled={!accepted||submitting} onClick={()=>void register()}>{submitting?"Inscrevendo...":"Inscrever e gerar meu link"}<ChevronRight size={18}/></button></>:<Link className="mt-race-primary" href="/cadastro">Concluir cadastro</Link>}
  </section>}
  {data?.registered&&<>
   <section className="mt-race-share mt-game-share">
    <h3><Link2 size={17}/> Meu link de indicação</h3>
    <input readOnly value={url} aria-label="Link exclusivo" onFocus={e=>e.currentTarget.select()}/>
    <div className="mt-race-share-actions"><button type="button" className={"mt-race-primary"+(copied?" mt-game-copied":"")} disabled={!url} onClick={()=>void copy()}>{copied?<Check size={17}/>:<Copy size={17}/>} {copied?"Link copiado!":"Copiar link"}</button>{url&&<a className="mt-race-outline" href={"https://wa.me/?text="+encodeURIComponent("Venha participar da Corrida Mais Trilha! "+url)} target="_blank" rel="noopener noreferrer"><Share2 size={17}/> Compartilhar</a>}</div>
    {copyError&&<p role="alert">Não foi possível copiar automaticamente. Selecione o link e copie manualmente.</p>}
   </section>
   <RaceGameRanking ranking={data.ranking} ownPoints={data.points??0} avatarKey={data.referralUrl||"local"}/>
  </>}
 </div>;
}
export default function PerfilCorrida(){
 return <main className="race-page"><div className="race-wrap mt-race-standalone"><Link href="/perfil" className="race-profile-return"><ArrowLeft size={18}/> Voltar para o perfil</Link><h1 className="mt-race-page-title">Meu painel de aventureiro</h1><RaceDashboard/></div></main>;
}
