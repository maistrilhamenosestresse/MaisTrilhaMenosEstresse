import type { Role } from '../data';
export type Settings = { volume:number; quality:'low'|'medium'|'high'; subtitles:boolean };
export type Save = { version:1; level:number; x:number; solved:string[]; party:Role[]; ending:string; settings:Settings };
export const fresh = ():Save => ({version:1,level:0,x:100,solved:[],party:[],ending:'',settings:{volume:.4,quality:'medium',subtitles:true}});
export function readSave():Save | null {
 try { const s = JSON.parse(localStorage.getItem('mais-trilha-game-v1') || 'null');
 if(s?.version!==1 || !Number.isInteger(s.level) || s.level<0 || s.level>17 || !Number.isFinite(s.x) || !Array.isArray(s.solved) || !Array.isArray(s.party)) return null;
 return {...fresh(),...s,settings:{...fresh().settings,...s.settings}};
 } catch { return null; }
}
export function writeSave(save:Save):boolean { try {localStorage.setItem('mais-trilha-game-v1',JSON.stringify(save));return true;} catch{return false;} }
