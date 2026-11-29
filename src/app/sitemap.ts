import type { MetadataRoute } from "next";
import {SITE} from "@/lib/seo";
import {publicAdventureLinks} from "@/lib/server/public-seo-agendas";
export const revalidate=3600;
export default async function sitemap():Promise<MetadataRoute.Sitemap>{
 const pages=["/","/agenda","/sobre","/equipe/nivia-maria","/contato","/avaliacoes","/olhares"];
 const adventures=await publicAdventureLinks();
 return [...pages.map(path=>({url:SITE+path})),...adventures.map(a=>({url:SITE+"/agenda/"+a.id}))];
}
