import {normalizeCustomerText} from "./customer-entry";
import type {IvaAgenda} from "./tools/agendas";
const months=["janeiro","fevereiro","marco","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
const norm=(s:string)=>normalizeCustomerText(s).replace(/[^\p{L}\p{N} ]/gu," ").replace(/\s+/g," ").trim();
function distance(a:string,b:string){let row=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const next=[i];for(let j=1;j<=b.length;j++)next[j]=Math.min(next[j-1]+1,row[j]+1,row[j-1]+(a[i-1]===b[j-1]?0:1));row=next;}return row[b.length];}
const newYear=(q:string)=>/\b(?:final do ano|fim de ano|virada(?: do ano)?|ano novo|revei?l?l?on|reveon|reveoin|reveiao|revenao|reveillon)\b/.test(q)||q.split(" ").some(w=>w.length>=6&&w.startsWith("rev")&&distance(w,"reveillon")<=3);
export function hasDiscoverySelector(text:string){const q=norm(text);return newYear(q)||months.some(m=>q.split(" ").includes(m))||/\b(acampamento|acampar|camping|barraca|maior trilha|outra maior|outra grande|mais longa|mais comprida|mais dificil|mais facil|mais barata|mais cara|mais proxima|mais proximo|proxima disponivel|proximo passeio|proxima aventura|proxima trilha|outra opcao|outra aventura|alem dessa)\b/.test(q);}
export function discoverAgendas(text:string,agendas:IvaAgenda[],activeId?:string){
 const q=norm(text),month=months.findIndex(m=>q.split(" ").includes(m)),year=/\b(20\d{2})\b/.exec(q)?.[1];
 let candidates=[...agendas];let label="";let missingMetric=false;
 const alternative=/\b(outr[ao]|alem dess[ae])\b/.test(q);
 if(alternative){candidates=candidates.filter(a=>a.id!==activeId);label="outras aventuras";}
 if(/\b(mais proxima|mais proximo|proxima disponivel|proximo passeio|proxima aventura|proxima trilha)\b/.test(q)&&!/\b(?:valor|preco|quanto|comprar|reservar)\b/.test(q)){label="próxima data";candidates.sort((a,b)=>a.date.localeCompare(b.date));return {candidates,label,missingMetric,nearest:true,alternative};}
 const fallback=[...candidates];
 if(newYear(q)){label="Réveillon";candidates=candidates.filter(a=>newYear(norm(a.title)));}
 if(month>=0){label+=(label?" em ":"")+months[month];candidates=candidates.filter(a=>Number(a.date.slice(5,7))===month+1&&(!year||a.date.startsWith(year)));}
 if(/\b(acampamento|acampar|camping|barraca)\b/.test(q)){label+=(label?" com ":"")+"acampamento";candidates=candidates.filter(a=>/\b(acampamento|acampar|camping|barracas?)\b/.test(norm(a.title+" "+(a.description||"")))&&! /\b(?:sem|nao inclui|nao ha)\s+(?:acampamento|camping|barraca)\b/.test(norm(a.description||"")));}
 if(/\b(maior trilha|outra maior|outra grande|mais longa|mais comprida)\b/.test(q)&&!/\bmais dificil\b/.test(q)){label="maior distância de caminhada";const known=candidates.filter(a=>a.distance_km!=null&&Number(a.distance_km)>0);missingMetric=known.length<candidates.length;candidates=known.length?known.filter(a=>Number(a.distance_km)===Math.max(...known.map(x=>Number(x.distance_km)))):[];}
 if(/\b(mais barata|mais cara)\b/.test(q)){const cheap=q.includes("mais barata");label=cheap?"menor preço":"maior preço";const known=candidates.filter(a=>a.price!=null);missingMetric=known.length<candidates.length;candidates=known.length?known.filter(a=>Number(a.price)===(cheap?Math.min:Math.max)(...known.map(x=>Number(x.price)))):[];}
 if(/\b(mais dificil|mais facil)\b/.test(q)){const easy=q.includes("mais facil");label=easy?"menor dificuldade":"maior dificuldade";const rank=(a:IvaAgenda)=>/extrem/.test(norm(a.difficulty||""))?4:/dificil|avancad|pesad/.test(norm(a.difficulty||""))?3:/modera|media/.test(norm(a.difficulty||""))?2:/leve|facil|iniciante/.test(norm(a.difficulty||""))?1:0;const known=candidates.filter(a=>rank(a)>0);missingMetric=known.length<candidates.length;candidates=known.length?known.filter(a=>rank(a)===(easy?Math.min:Math.max)(...known.map(rank))):[];}
 if(!label)return null;
 return {candidates:!candidates.length&&missingMetric?fallback:candidates,label,missingMetric,nearest:false,alternative};
}
const stop=new Set("cachoeira cachoeiras serra montanha montanhas leve moderada pessoas pessoa duas dois escolher ajuda fazer quero saber tem vaga vagas ainda para final fim trilha passeio aventura viagem essa esse aquela aquele qual quanto custa valor preco oi ola boa tarde noite dia do da de dos das em no na e o a um uma por favor gostaria reservar comprar me fala sobre nao certa outra".split(" "));
export function fuzzyTitleCandidates(text:string,agendas:IvaAgenda[]){
 const tokens=norm(text).split(" ").filter(w=>w.length>=4&&!stop.has(w));
 if(!tokens.length)return [];
 const scored=agendas.map(a=>{const words=norm(a.title).split(" ").filter(w=>w.length>=4&&!stop.has(w));const score=tokens.reduce((s,t)=>s+Math.max(0,...words.map(w=>t===w?3:(t.length>=5&&Math.abs(t.length-w.length)<=2&&distance(t,w)<=Math.min(2,Math.floor(t.length/3)))?2:0)),0);return {a,score};});
 const best=Math.max(0,...scored.map(x=>x.score));return best>=2?scored.filter(x=>x.score===best).map(x=>x.a):[];
}
