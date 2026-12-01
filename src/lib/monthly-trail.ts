// Shared by site and Nivi. Dates and cents match trail_monthly_due in PostgreSQL.
export const MONTHLY_TRAIL_TERMS = "monthly-trail-v1";
export const monthlyToday = () => new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo"}).format(new Date());
export function monthlyDue(day:string,offset:number){
 const [y,m,d]=day.slice(0,10).split("-").map(Number);
 const start=new Date(Date.UTC(y,m-1+offset,1));
 const last=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+1,0)).getUTCDate();
 start.setUTCDate(Math.min(d,last));
 return start.toISOString().slice(0,10);
}
export function monthlyTrailQuote(date:string,totalCents:number,day=monthlyToday()){
 const deadline=monthlyDue(date,-1);
 let max=0;
 while(max<60&&monthlyDue(day,max)<=deadline&&(max+1)*100<=totalCents)max++;
 return {day,deadline,max};
}
export function monthlyTrailSchedule(day:string,totalCents:number,count:number){
 if(!Number.isInteger(count)||count<2||count>60||!Number.isSafeInteger(totalCents)||totalCents<count*100)return [];
 return Array.from({length:count},(_,i)=>({number:i+1,due:monthlyDue(day,i),amount:Math.floor(totalCents/count)+(i<totalCents%count?1:0)}));
}
export const monthlyMoney=(cents:number)=>(cents/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export const monthlyDate=(day:string)=>day.slice(0,10).split("-").reverse().join("/");
export const MONTHLY_TRAIL_NOTICE="A primeira parcela vence hoje e as demais mensalmente. A viagem precisa estar integralmente quitada até um mês antes da saída. A reserva fica pendente de quitação; atrasos podem levar à revisão da vaga após aviso prévio. Em caso de cancelamento, podem ser descontados apenas custos comprovados, proporcionais e não recuperáveis, respeitados os direitos do consumidor, inclusive arrependimento quando aplicável.";
