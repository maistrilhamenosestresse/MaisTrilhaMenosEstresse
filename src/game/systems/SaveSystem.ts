import type { Role } from '../data';
export type Settings={volume:number;quality:'low'|'medium'|'high';subtitles:boolean};
export type Save={version:2;level:number;x:number;solved:string[];party:Role[];ending:string;startedAt:number;sessionId:string;nonce:string;settings:Settings};
const makeSession=()=>globalThis.crypto?.randomUUID?.()||`elixir-${Date.now()}-${Math.random().toString(36).slice(2)}`;
export const fresh=():Save=>({version:2,level:0,x:100,solved:[],party:[],ending:'',startedAt:Date.now(),sessionId:makeSession(),nonce:'',settings:{volume:.4,quality:'medium',subtitles:true}});
export function readSave():Save|null{try{const s=JSON.parse(localStorage.getItem('mais-trilha-elixir-v2')||'null');if(s?.version!==2||!Number.isInteger(s.level)||s.level<0||s.level>4||!Number.isFinite(s.x)||!Array.isArray(s.solved))return null;return{...fresh(),...s,settings:{...fresh().settings,...s.settings}}}catch{return null}}
export function writeSave(save:Save):boolean{try{localStorage.setItem('mais-trilha-elixir-v2',JSON.stringify(save));return true}catch{return false}}
