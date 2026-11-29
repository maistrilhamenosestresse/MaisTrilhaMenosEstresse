import {redirect} from "next/navigation";
import {requireAuthenticatedUser} from "@/lib/server/auth";
import RaceCampaign from "./RaceCampaign";
import "./corrida.css";
import "./race-experience.css";
export const dynamic="force-dynamic";
export default async function CorridaPage(){
 const auth=await requireAuthenticatedUser();
 if(!auth.response)redirect("/corrida/perfil");
 return <main className="race-page"><div className="race-wrap mt-race-standalone"><h1 className="mt-race-page-title">Corrida Mais Trilha</h1><RaceCampaign/></div></main>;
}