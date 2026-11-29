import "server-only";
import {findAgendaById,agendaAvailability} from "./tools/agendas";
import {sendWhatsAppCustomerQuickReplies,sendWhatsAppText,sendWhatsAppImage,type IvaNativeButton} from "@/lib/whatsapp";
export function adventureAction(text:string){
 const m=/^iva_trip_(included|boarding|buy|view|price):([a-z0-9-]{8,80})$/i.exec(text.trim());
 return m?{id:m[2],text:({included:"o que esta incluso",boarding:"pontos de embarque",buy:"quero comprar",view:"detalhes",price:"calcular para mais pessoas"} as Record<string,string>)[m[1]]}:null;
}
export async function sendAdventureCard(target:string,id:string,textOnly=false){
 const a=await findAgendaById(id);
 if(!a)return false;
 const availability=await agendaAvailability(a.id,a.max_capacity);
 const date=new Date(a.date+"T12:00:00").toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"});
 const price=a.price==null?"Valor a confirmar":Number(a.price).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})+" por pessoa";
 const seats=availability.available===null?"Vagas a confirmar":availability.available===0?"ESGOTADO":availability.available+" vagas disponíveis";
 const buttons:IvaNativeButton[]=[{type:"quick_reply",displayText:"📋 O que está incluso",id:"iva_trip_included:"+a.id},{type:"quick_reply",displayText:"🚐 Pontos de embarque",id:"iva_trip_boarding:"+a.id}];
 if(availability.available!=null&&availability.available>0&&a.price!=null)buttons.push({type:"quick_reply",displayText:"🛒 Reservar minha vaga",id:"iva_trip_buy:"+a.id});
 const image=Array.isArray(a.images)?a.images[a.images.length>1?1:0]:undefined;
 const safeImage=typeof image==="string"&&/^https:\/\//i.test(image)?image:undefined;
 const body="*🏔️ "+a.title+"*\n\n📅 "+date+"\n💰 "+price+"\n🎟️ "+seats;
 if(textOnly)return sendWhatsAppText(target,body+"\n\n"+(availability.available===0?"Esta aventura está esgotada.":availability.available==null?"Confirme as vagas com a equipe.":"Consulte os detalhes e a reserva no site: https://www.maistrilhasmenosestresse.com/agenda/"+encodeURIComponent(a.id))+"\nVocê pode perguntar o que está incluso ou os pontos de embarque.");
 // iOS has not displayed media-header native-flow messages despite HTTP 200.
 // Deliver official photo with caption through ordinary media, then use proven quick replies.
 const photoSent=safeImage?await sendWhatsAppImage(target,safeImage,body):false;
 const menuBody=photoSent?"*"+a.title+"*\nEscolha o que deseja consultar.":body;
 const menuSent=await sendWhatsAppCustomerQuickReplies(target,menuBody,{title:a.title,buttons});
 if(menuSent)return true;
 if(photoSent)return sendWhatsAppText(target,"Você pode perguntar o que está incluso ou os pontos de embarque."+(availability.available!=null&&availability.available>0&&a.price!=null?"\nReserva: https://www.maistrilhasmenosestresse.com/agenda/"+encodeURIComponent(a.id):""));
 return false;
}
