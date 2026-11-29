import {publicMetadata,BRAND,SITE,jsonLd} from "@/lib/seo";
import {publicAdventure,isIndexableAdventure,publicSiteMaintenance} from "@/lib/server/public-seo-agendas";
import AdventureDetails from "./AdventureDetails";
export const dynamic="force-dynamic";
type Props={params:Promise<{id:string}>};
export async function generateMetadata({params}:Props){
 const {id}=await params;const a=await publicAdventure(id);
 if(!a)return {title:"Aventura | "+BRAND,robots:{index:false,follow:true}};
 const description=(String(a.description||"").replace(/\s+/g," ").trim()||"Confira os detalhes, a data e as informações de embarque desta aventura.").slice(0,155);
 return publicMetadata("/agenda/"+id,a.title+" | "+BRAND,description,{index:isIndexableAdventure(a),image:Array.isArray(a.images)?a.images[1]||a.images[0]:undefined});
}
export default async function Page({params}:Props){
 const {id}=await params;const a=await publicAdventure(id);const maintenance=await publicSiteMaintenance();
 return <>{a&&isIndexableAdventure(a)&&<script type="application/ld+json" dangerouslySetInnerHTML={{__html:jsonLd({"@context":"https://schema.org","@type":"BreadcrumbList",itemListElement:[{"@type":"ListItem",position:1,name:"Início",item:SITE+"/"},{"@type":"ListItem",position:2,name:"Aventuras",item:SITE+"/agenda"},{"@type":"ListItem",position:3,name:a.title,item:SITE+"/agenda/"+id}]})}}/>}<AdventureDetails initialAgenda={maintenance?null:a}/></>;
}
