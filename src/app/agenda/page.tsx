import AgendaClient from "./AgendaClient";
import {publicUpcomingAdventures} from "@/lib/server/public-seo-agendas";
export const dynamic="force-dynamic";
export default async function AgendaPage(){
 const initial=await publicUpcomingAdventures();
 return <AgendaClient initial={initial}/>;
}
