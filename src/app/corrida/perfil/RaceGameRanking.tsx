"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { Crown, Flag, ChevronDown, ChevronUp, Trophy, UserRound, X, Check } from "lucide-react";

export type RunnerStyle = "masculine" | "feminine" | "neutral";
export type Runner = { name: string; points: number; position: number; isMe: boolean; avatarStyle?: RunnerStyle };
export type RaceRanking = { total: number; ownPosition: number | null; top: Runner[] };
const styles: RunnerStyle[] = ["masculine", "feminine", "neutral"];
const styleLabels: Record<RunnerStyle, string> = { masculine: "Masculino", feminine: "Feminino", neutral: "Neutro" };

function RunnerAvatar({variant="neutral",color="#6ab9b0",small=false}:{variant?:RunnerStyle;color?:string;small?:boolean}){
 return <svg className={"mt-game-runner-svg"+(small?" mt-game-runner-small":"")} viewBox="0 0 110 152" role="img" aria-label={"Aventureiro "+styleLabels[variant].toLowerCase()} style={{"--runner-color":color} as CSSProperties}>
  <ellipse className="mt-hiker-shadow" cx="55" cy="145" rx="29" ry="4" fill="#000" opacity=".28"/>
  <g className="mt-hiker-body">
   <path d="M34 43Q23 41 23 55L25 79Q30 87 43 81L47 47Z" fill="#253c4c" stroke="#0b202b" strokeWidth="2"/><path d="M26 54 35 54M26 68 33 68" stroke="#ef9860" strokeWidth="2.5"/>
   <g className="mt-hiker-leg mt-hiker-leg-far">
    <path d="M60 89L59 112" stroke="#142d3e" strokeWidth="15" strokeLinecap="round"/>
    <g className="mt-hiker-knee"><path d="M59 112L61 135" stroke="#253c4e" strokeWidth="12" strokeLinecap="round"/><path d="M55 132L65 132 73 139Q75 145 65 145H55Q51 143 55 132Z" fill="#17232b" stroke="#78909a" strokeWidth="1.3"/><path d="M55 143H71" stroke="#dcdfd6" strokeWidth="2.5"/></g>
   </g>
   <g className="mt-hiker-arm mt-hiker-arm-far">
    <path d="M66 49L74 67" stroke="#164a76" strokeWidth="12" strokeLinecap="round"/>
    <g className="mt-hiker-elbow"><path d="M74 67L65 82" stroke="#22649a" strokeWidth="10" strokeLinecap="round"/><path d="M67 79L64 84" stroke="#bc855e" strokeWidth="7" strokeLinecap="round"/><path d="M68 78L65 81" stroke="#ed9455" strokeWidth="2.6" strokeLinecap="round"/></g>
   </g>
   <g className="mt-hiker-torso">
    <path d="M40 43Q55 37 69 45L74 82Q68 92 39 88L34 53Z" fill="#195e94" stroke="#0a2b43" strokeWidth="1.8"/>
    <path d="M40 44L49 41 55 48 63 41 69 46" fill="#103b65"/><path d="M39 48L37 80M68 48L72 80" fill="none" stroke="#ef9657" strokeWidth="2.4"/>
    <path d="M40 83Q55 88 72 82L72 88Q55 94 39 88Z" fill="#123c62"/>
    <path d="M42 61L52 51 58 57 62 53 69 61Z" fill="#d6ecf7" opacity=".95"/><path d="M52 51 58 57 62 53" fill="none" stroke="#f5a365" strokeWidth="1.4"/>
    <text x="55" y="68" fill="#fff" fontSize="6.8" fontWeight="900" textAnchor="middle" fontFamily="Arial,sans-serif">MAIS TRILHA</text><text x="55" y="74" fill="#ffe0c1" fontSize="4.4" fontWeight="700" textAnchor="middle" fontFamily="Arial,sans-serif">MENOS ESTRESSE</text>
    <path d="M39 46L44 44 46 54 43 80 38 80 40 55Z" fill="#213544"/><path d="M65 44L69 46 69 55 72 79 67 80 64 55Z" fill="#213544"/><path d="M43 77H68" stroke="#253847" strokeWidth="4"/><rect x="53" y="75" width="7" height="5" rx="1" fill="#eaa46b"/>
   </g>
   <g className="mt-hiker-leg mt-hiker-leg-near">
    <path d="M47 88L46 111" stroke="#354c60" strokeWidth="15" strokeLinecap="round"/>
    <g className="mt-hiker-knee"><path d="M46 111L45 135" stroke="#435a6a" strokeWidth="12" strokeLinecap="round"/><path d="M39 133L50 132 58 139Q60 145 50 145H38Q35 142 39 133Z" fill="#202c34" stroke="#9ba6a5" strokeWidth="1.3"/><path d="M38 143H56" stroke="#f0e7d9" strokeWidth="2.5"/><path d="M46 136L51 138" stroke="#f39a5e" strokeWidth="2"/></g>
   </g>
   <g className="mt-hiker-arm mt-hiker-arm-near">
    <path d="M40 49L32 68" stroke="#20669c" strokeWidth="13" strokeLinecap="round"/>
    <g className="mt-hiker-elbow"><path d="M32 68L44 80" stroke="#2a76aa" strokeWidth="10" strokeLinecap="round"/><path d="M41 77L45 81" stroke="#ef9657" strokeWidth="3" strokeLinecap="round"/><path d="M45 81L49 84" stroke="#d4a078" strokeWidth="7" strokeLinecap="round"/></g>
   </g>
   <g className="mt-hiker-head">
    {variant==="feminine"&&<path d="M67 21Q84 23 76 45L68 41 64 30Z" fill="#49372f"/>}
    <path d="M50 34H62V45Q56 49 50 44Z" fill="#bc855e"/>
    <path d="M42 19Q56 9 69 19L70 29Q69 39 58 41Q45 40 41 29Z" fill="#d8a27a" stroke="#754e3d" strokeWidth=".8"/>
    <path d="M40 27Q36 13 49 9Q65 4 70 18L66 23 58 17 50 20Z" fill="#49392f"/>
    {variant==="masculine"&&<path d="M45 33Q55 39 65 32L63 38Q55 44 47 37Z" fill="#684b3e"/>}
    <path d="M40 18Q40 6 54 5Q69 5 72 18L68 21H41Z" fill="#d6d3c5" stroke="#3b5259" strokeWidth="1"/><path d="M42 17H70L81 23Q65 26 40 21Z" fill="#c2c4bb" stroke="#3b5259" strokeWidth="1"/><path d="M49 14 54 9 59 14" fill="none" stroke="#21618d" strokeWidth="1.6"/>
    <circle cx="51" cy="27" r="1.4" fill="#28323a"/><circle cx="63" cy="27" r="1.4" fill="#28323a"/><path d="M54 34Q58 36 62 33" fill="none" stroke="#8b5143" strokeWidth="1.4" strokeLinecap="round"/>
   </g>
  </g>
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