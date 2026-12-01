// Shared by site and Nivi. Dates and cents match trail_monthly_due in PostgreSQL.
export const MONTHLY_TRAIL_TERMS = "monthly-trail-v2";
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
 while(max<61&&monthlyDue(day,max)<=deadline)max++;
 // Preserve two installments if both fit; for longer plans leave one extra monthly slot as a safety buffer.
 max=Math.min(60,Math.floor(totalCents/100),max>=2?Math.max(2,max-1):max);
 return {day,deadline,max};
}
export function monthlyTrailSchedule(day:string,totalCents:number,count:number){
 if(!Number.isInteger(count)||count<2||count>60||!Number.isSafeInteger(totalCents)||totalCents<count*100)return [];
 return Array.from({length:count},(_,i)=>({number:i+1,due:monthlyDue(day,i),amount:Math.floor(totalCents/count)+(i<totalCents%count?1:0)}));
}
export const monthlyMoney=(cents:number)=>(cents/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export const monthlyDate=(day:string)=>day.slice(0,10).split("-").reverse().join("/");
export const MONTHLY_TRAIL_NOTICE="A primeira parcela vence hoje. As demais vencem mensalmente, com quitação integral até um mês antes da viagem. Atrasos podem levar à revisão da vaga após aviso. Nas compras online, o arrependimento em até 7 dias dá direito à devolução integral, nos termos do art. 49 do CDC. Após esse prazo, na desistência do cliente, não serão devolvidos os valores efetivamente gastos com sua vaga (transporte, hospedagem, ingressos e outros custos diretos comprovados, proporcionais e não recuperáveis). Eventual saldo será devolvido. Se a empresa cancelar, será respeitado o direito à restituição integral e demais direitos legais.";
