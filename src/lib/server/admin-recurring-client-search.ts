import "server-only";
import {createSupabaseAdmin} from "@/lib/server/supabase-admin";

const digits=(value:unknown)=>String(value||"").replace(/\D/g,"");
const accents:Record<string,string>={a:"[aáàâãä]",e:"[eéèêë]",i:"[iíìîï]",o:"[oóòôõö]",u:"[uúùûü]",c:"[cç]",n:"[nñ]"};
function namePattern(token:string){
 return Array.from(token.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()).map(ch=>accents[ch]||ch.replace(/[.*+?^$(){}|[\]\\]/g,"\\$&")).join("");
}
function phoneVariants(value:string){
 const set=new Set([value]);
 if(value.startsWith("55")&&(value.length===12||value.length===13))set.add(value.slice(2));
 if(value.length===10||value.length===11)set.add("55"+value);
 for(const v of [...set]){
  if(v.length===10)set.add(v.slice(0,2)+"9"+v.slice(2));
  if(v.length===12&&v.startsWith("55"))set.add(v.slice(0,4)+"9"+v.slice(4));
  if(v.length===11&&v[2]==="9")set.add(v.slice(0,2)+v.slice(3));
  if(v.length===13&&v.startsWith("55")&&v[4]==="9")set.add(v.slice(0,4)+v.slice(5));
 }
 return [...set];
}
export async function searchRecurringClients(raw:string){
 const q=raw.trim().slice(0,80), numeric=/^[\d+().\s/-]+$/.test(q), d=digits(q);
 if(q.length<2||(numeric&&d.length<4))return [];
 const db=createSupabaseAdmin();
 const phoneQueries=numeric?phoneVariants(d):[];
 const matches=[];
 // Only administrators can invoke the API. CPF is used server-side for
 // matching and reduced to a four-digit suffix before responding.
 for(let offset=0;;offset+=100){
  let query=db.from("clients").select("id,full_name,photo_url,phone,cpf").order("full_name").order("id").range(offset,offset+99);
  if(numeric){
   const pattern=(v:string)=>"*"+v.split("").join("*")+"*";
   query=query.or(["cpf.ilike."+pattern(d),...phoneQueries.map(v=>"phone.ilike."+pattern(v))].join(","));
  }else{
   for(const token of q.split(/\s+/).filter(Boolean))query=query.filter("full_name","imatch",namePattern(token));
  }
  const {data,error}=await query;if(error)throw error;
  for(const c of data||[]){
   const cpf=digits(c.cpf),phone=digits(c.phone);
   if(numeric&&!cpf.includes(d)&&!phoneQueries.some(v=>phone.includes(v)))continue;
   const exact=numeric&&(cpf===d||phoneQueries.includes(phone));
   matches.push({id:c.id,full_name:c.full_name,photo_url:c.photo_url||null,phone:c.phone||null,cpf_suffix:cpf.length===11?cpf.slice(-4):null,exact:!!exact});
  }
  if((data||[]).length<100)break;
 }
 return matches.sort((a,b)=>Number(b.exact)-Number(a.exact)||String(a.full_name).localeCompare(String(b.full_name),"pt-BR")).slice(0,25).map(({exact,...c})=>c);
}
