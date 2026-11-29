"use client";
import {useEffect,useId,useRef,useState} from "react";
import {useRouter} from "next/navigation";
import {Trophy,Sparkles,ArrowUpRight,Link2,X} from "lucide-react";
import RaceCampaign from "../corrida/RaceCampaign";
import {RaceDashboard} from "../corrida/perfil/Perfil";
import "../corrida/race-experience.css";

export default function ProfileRaceAction({kind,registered}:{kind:"campaign"|"referral";registered:boolean}){
 const [view,setView]=useState<"campaign"|"referral"|null>(null),[active,setActive]=useState(registered);
 const dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null),closeButton=useRef<HTMLButtonElement>(null);
 const titleId=useId(),router=useRouter();
 useEffect(()=>{setActive(registered)},[registered]);
 useEffect(()=>{
   if(!view)return;
   const el=dialog.current;if(!el)return;
   if(!el.open)el.showModal();
   const old=document.body.style.overflow;document.body.style.overflow="hidden";
   closeButton.current?.focus();
   return ()=>{document.body.style.overflow=old;if(el.open)el.close()};
 },[Boolean(view)]);
 function close(){dialog.current?.close();setView(null);trigger.current?.focus()}
 function switchView(next:"campaign"|"referral"){setView(next);if(dialog.current)dialog.current.scrollTop=0}
 return <>
 {kind==="campaign"?<button ref={trigger} type="button" className="mt-profile-race-trigger" aria-haspopup="dialog" onClick={()=>setView("campaign")}><span className="mt-profile-race-medal"><Trophy size={21}/></span><span><small><Sparkles size={11}/> DESAFIO 2027</small><strong>Corrida Mais Trilha</strong></span><ArrowUpRight className="mt-profile-race-arrow" size={17}/></button>:<button ref={trigger} type="button" className="mt-profile-referral-trigger" aria-haspopup="dialog" onClick={()=>setView("referral")}><Link2 size={18}/>{active?"Meu link de indicação":"Participar da corrida"}</button>}
 <dialog ref={dialog} aria-labelledby={titleId} className="mt-profile-race-dialog" onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===dialog.current)close()}}>
  {view&&<div className="mt-profile-race-sheet">
    <header className="mt-profile-race-modal-header"><div><span>MAIS TRILHA · CORRIDA 2027</span><h2 id={titleId}>{view==="campaign"?"Conheça a corrida":"Meu painel de aventureiro"}</h2></div><button ref={closeButton} type="button" className="mt-race-icon-button" aria-label="Fechar janela" onClick={close}><X size={23}/></button></header>
    <div className="mt-profile-race-tabs"><button type="button" aria-pressed={view==="campaign"} onClick={()=>switchView("campaign")}><Trophy size={16}/> A corrida</button><button type="button" aria-pressed={view==="referral"} onClick={()=>switchView("referral")}><Link2 size={16}/> Meu painel</button></div>
    {view==="campaign"?<RaceCampaign registered={active} onParticipate={()=>switchView("referral")}/>:<RaceDashboard onRegistered={()=>{setActive(true);router.refresh()}}/>}

  </div>}
 </dialog>
 </>;
}