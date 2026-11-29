"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { Crown, Flag, ChevronDown, ChevronUp, Trophy, UserRound, X, Check } from "lucide-react";

export type RunnerStyle = "masculine" | "feminine" | "neutral";
export type Runner = { name: string; points: number; position: number; isMe: boolean; avatarStyle?: RunnerStyle };
export type RaceRanking = { total: number; ownPosition: number | null; top: Runner[] };
const styles: RunnerStyle[] = ["masculine", "feminine", "neutral"];
const styleLabels: Record<RunnerStyle, string> = { masculine: "Masculino", feminine: "Feminino", neutral: "Neutro" };

function RunnerAvatar({variant="neutral",color="#6ab9b0",small=false}:{variant?:RunnerStyle;color?:string;small?:boolean}){
 return <svg className={"mt-game-runner-svg"+(small?" mt-game-runner-small":"")} viewBox="0 0 90 116" role="img" aria-label={"Avatar "+styleLabels[variant].toLowerCase()} style={{"--runner-color":color} as CSSProperties}>
   <ellipse cx="45" cy="109" rx="29" ry="5" fill="#000" opacity=".24"/>
   {variant==="feminine"&&<path d="M61 29c15-2 13 20 7 26-3-6-10-12-11-20z" fill="#3a2b2c"/>}
   <g className="mt-game-runner-leg-a"><path d="M39 72 29 91 17 96" stroke="#273745" strokeWidth="12" fill="none" strokeLinecap="round" strokeLinejoin="round"/><path d="m17 96-7 2" stroke="#e5e9dc" strokeWidth="7" strokeLinecap="round"/></g>
   <g className="mt-game-runner-leg-b"><path d="m50 72 11 17-2 13" stroke="#3e5260" strokeWidth="12" fill="none" strokeLinecap="round" strokeLinejoin="round"/><path d="m59 102 10 1" stroke="#e5e9dc" strokeWidth="7" strokeLinecap="round"/></g>
   <g className="mt-game-runner-arm-a"><path d="M34 43 22 56 13 45" stroke="#a66a45" strokeWidth="9" fill="none" strokeLinecap="round" strokeLinejoin="round"/><circle cx="13" cy="45" r="5" fill="#bd8056"/></g>
   <path d="M33 39q12-5 24 1l4 30q-17 10-32 0z" fill="var(--runner-color)" stroke="#071a23" strokeWidth="1.8"/>
   <path d="M36 41 33 70m21-30 3 29" stroke="#fff" strokeWidth="2.5" opacity=".23"/>
   <rect x="38" y="51" width="16" height="13" rx="3" fill="#f2efe4"/><path d="m41 57 4-3 5 5" stroke="#253e45" strokeWidth="1.8" fill="none" strokeLinecap="round"/>
   <g className="mt-game-runner-arm-b"><path d="m57 44 13 11 9-11" stroke="#bd8056" strokeWidth="9" fill="none" strokeLinecap="round" strokeLinejoin="round"/><circle cx="79" cy="44" r="5" fill="#bd8056"/></g>
   <rect x="40" y="29" width="11" height="14" rx="5" fill="#bd8056"/>
   <circle cx="45" cy="23" r="15" fill="#d49a70"/>
   {variant==="masculine"?<path d="M30 22V17q1-13 16-13 14 1 15 14l-7-1-5-6-7 6-12 4" fill="#3a2b2c"/>:variant==="feminine"?<path d="M29 25q-5-20 15-21 19 0 16 20l-6-7-7-4q-9 10-18 12" fill="#3a2b2c"/>:<path d="M29 20q0-16 17-16 14 1 15 16z" fill="#243c46"/>}
   <path d="M28 19h36l7 5H29z" fill="var(--runner-color)" stroke="#14303a" strokeWidth="1"/>
   <circle cx="40" cy="25" r="1.4" fill="#332923"/><circle cx="51" cy="25" r="1.4" fill="#332923"/><path d="M41 31q4 3 8 0" stroke="#8b4738" strokeWidth="1.5" fill="none" strokeLinecap="round"/>
 </svg>
}
function AnimatedPoints({points}:{points:number}){
 const [value,setValue]=useState(points);
 useEffect(()=>{
  if(window.matchMedia("(prefers-reduced-motion: reduce)").matches){setValue(points);return}
  let frame=0;const start=performance.now();
  function tick(now:number){const t=Math.min(1,(now-start)/550);setValue(Math.round(points*(1-Math.pow(1-t,3))));if(t<1)frame=requestAnimationFrame(tick)}
  frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame)
 },[points]);
 return <>{value.toLocaleString("pt-BR")}</>
}
const tone=(position:number)=>position===1?"#ffc66a":position===2?"#9cc5d5":position===3?"#d79362":"#69c0ad";
export default function RaceGameRanking({ranking,ownPoints,avatarKey}:{ranking:RaceRanking|null|undefined;ownPoints:number;avatarKey:string}){
 const [selected,setSelected]=useState<string|null>(null),[expanded,setExpanded]=useState(false),[ownStyle,setOwnStyle]=useState<RunnerStyle>("neutral");
 useEffect(()=>{setOwnStyle("neutral");try{const s=localStorage.getItem("mt-race-avatar:"+avatarKey);if(styles.includes(s as RunnerStyle))setOwnStyle(s as RunnerStyle)}catch{}},[avatarKey]);
 const rows=ranking?.top??[];
 const keyed=rows.map((row,i)=>({row,key:"rank-"+i}));
 const podium=keyed.slice(0,3);
 const layout=podium.length===3?[podium[1],podium[0],podium[2]]:podium;
 const ownInTop=rows.some(r=>r.isMe);
 const ownExtra=ranking?.ownPosition!=null&&!ownInTop?{name:"Você",position:ranking.ownPosition,points:ownPoints,isMe:true}:null;
 const picked=selected==="own-extra"?ownExtra:keyed.find(r=>r.key===selected)?.row;
 const variant=(r:Runner)=>r.isMe?ownStyle:styles.includes(r.avatarStyle as RunnerStyle)?r.avatarStyle:"neutral";
 const choose=(style:RunnerStyle)=>{setOwnStyle(style);try{localStorage.setItem("mt-race-avatar:"+avatarKey,style)}catch{}};
 const item=(r:Runner,key:string)=> <button key={key} type="button" className={"mt-game-list-row"+(r.isMe?" mt-game-is-me":"")} aria-pressed={selected===key} onClick={()=>setSelected(selected===key?null:key)}><span className="mt-game-list-position">{r.position}º</span><RunnerAvatar variant={variant(r)} color={tone(r.position)} small/><b>{r.isMe?"Você":r.name}</b><strong>{r.points.toLocaleString("pt-BR")} <small>pts</small></strong></button>;
 return <section className="mt-game-arena" aria-label="Ranking da Corrida">
  <header className="mt-game-heading"><div><span><Flag size={13}/> CLASSIFICAÇÃO</span><h3>Ranking da Corrida</h3></div>{ranking&&<div className="mt-game-own-position"><Trophy size={17}/><strong>{ranking.ownPosition!=null?ranking.ownPosition+"º":"—"}</strong><small>de {ranking.total}</small></div>}</header>
  {!ranking?<p className="mt-game-empty">Ranking temporariamente indisponível.</p>:rows.length===0?<p className="mt-game-empty">A corrida está começando.</p>:<>
   <div className={"mt-game-podium mt-game-count-"+layout.length} aria-label="Líderes da corrida">
    <div className="mt-game-mountains" aria-hidden="true"><svg viewBox="0 0 600 140" preserveAspectRatio="none"><path d="M0 140V92L90 28l61 58L241 4l90 86 59-46 88 60 73-66 49 32v70z" fill="#284c51"/><path d="M0 140V120l87-34 61 31 103-53 94 58 91-49 78 42 86-31v56z" fill="#1c383e"/></svg></div>
    {layout.map(({row:r,key},i)=><button type="button" key={key} aria-label={(r.isMe?"Você":r.name)+", "+r.position+"º lugar, "+r.points+" pontos"} aria-pressed={selected===key} onClick={()=>setSelected(selected===key?null:key)} className={"mt-game-podium-runner"+(r.isMe?" mt-game-is-me":"")+(selected===key?" mt-game-selected":"")} style={{"--rank-tone":tone(r.position),"--rank-height":r.position===1?"66px":r.position===2?"46px":"33px","--runner-delay":(i*100)+"ms"} as CSSProperties}>
      <span className="mt-game-runner-name">{r.isMe?"VOCÊ":r.name}</span>
      <span className="mt-game-runner-points"><AnimatedPoints points={r.points}/> <small>pts</small></span>
      <span className="mt-game-character">{r.position===1&&<Crown className="mt-game-crown" size={19}/>}<RunnerAvatar variant={variant(r)} color={tone(r.position)}/></span>
      <span className="mt-game-podium-base"><span>{r.position}º</span></span>
    </button>)}
   </div>
   {picked&&<div className="mt-game-player-detail"><div><b>{picked.isMe?"Seu personagem":picked.name}</b><span>{picked.position}º lugar · {picked.points.toLocaleString("pt-BR")} pts</span></div>{picked.isMe&&<div className="mt-game-avatar-options" aria-label="Escolher personagem">{styles.map(s=><button type="button" key={s} aria-label={"Avatar "+styleLabels[s]} aria-pressed={ownStyle===s} onClick={()=>choose(s)}><RunnerAvatar variant={s} small/>{ownStyle===s&&<Check size={13}/>}<small>{styleLabels[s]}</small></button>)}</div>}<button className="mt-game-detail-close" type="button" aria-label="Fechar detalhes" onClick={()=>setSelected(null)}><X size={17}/></button></div>}
   {(rows.length>3||ownExtra)&&<div className="mt-game-list">{keyed.slice(3,expanded?undefined:6).map(({row,key})=>item(row,key))}{ownExtra&&item(ownExtra,"own-extra")}{rows.length>6&&<button className="mt-game-expand" type="button" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?"Recolher":"Ver mais colocações"} {expanded?<ChevronUp size={16}/>:<ChevronDown size={16}/>}</button>}</div>}
   {rows.some((r,i)=>i>0&&r.position===rows[i-1].position)&&<small className="mt-game-tie">Empate na mesma posição.</small>}
  </>}
 </section>
}