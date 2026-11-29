import {normalizeCustomerText} from "./customer-entry";
export type SalesProfile="beginner"|"challenge"|"short"|"moderate";
export type SalesAgenda={id:string;title:string;date:string;difficulty:string|null;distance_km:number|null;duration_hours:number|null};
export function salesProfile(text:string):SalesProfile|null{
 const q=normalizeCustomerText(text);
 if(/\b(?:iniciante|iniciantes|primeira (?:vez|trilha)|nunca fiz trilha|nunca fiz|sem experiencia|pouca experiencia|nao tenho experiencia|trilha facil|trilha leve|passeio leve|estou comecando|sou sedentari[oa])\b/.test(q))return "beginner";
 if(/\b(?:trilha curta|caminhada curta|poucos km|pouca caminhada|menor distancia|nao quero andar muito|mais curta)\b/.test(q))return "short";
 if(/\b(?:moderad[ao]|intermediari[oa])\b/.test(q))return "moderate";
 if(/\b(?:experiente|experiencia em trilhas|desafio|desafiadora|avancad[ao]|trilha dificil|trilha pesada|trekking pesado|mais dificil)\b/.test(q))return "challenge";
 return null;
}
export function difficultyRank(value:string|null){
 const d=normalizeCustomerText(value||"").trim();
 if(/^(?:easy|facil|leve|iniciante)$/.test(d))return 1;
 if(/^(?:medium|moderate|moderad[ao]|medi[ao]|intermediari[oa])$/.test(d))return 2;
 if(/^(?:hard|difficult|dificil|avancad[ao]|pesad[ao])$/.test(d))return 3;
 if(/^(?:extreme|extrem[ao])$/.test(d))return 4;
 return 0;
}
export function rankSalesAgendas<T extends SalesAgenda>(agendas:T[],profile:SalesProfile){
 const distance=(a:T)=>a.distance_km!=null&&Number(a.distance_km)>0?Number(a.distance_km):Infinity;
 const known=agendas.filter(a=>! /^(?:teste|test|demo|homologa)/i.test(a.title.trim()));
 const filtered=known.filter(a=>profile==="beginner"?difficultyRank(a.difficulty)===1:profile==="moderate"?difficultyRank(a.difficulty)===2:profile==="challenge"?difficultyRank(a.difficulty)>=3:Number.isFinite(distance(a)));
 return filtered.sort((a,b)=>profile==="challenge"?difficultyRank(b.difficulty)-difficultyRank(a.difficulty)||((Number(b.distance_km)||0)-(Number(a.distance_km)||0))||a.date.localeCompare(b.date):distance(a)-distance(b)||a.date.localeCompare(b.date));
}
export const salesLabels:Record<SalesProfile,string>={beginner:"trilhas classificadas como fáceis",challenge:"trilhas de dificuldade alta",short:"trilhas ordenadas pela menor distância cadastrada",moderate:"trilhas moderadas"};
