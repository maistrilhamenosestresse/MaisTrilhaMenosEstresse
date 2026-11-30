import {Wallet,AlertCircle} from "lucide-react";
import {getProfileBills} from "@/lib/server/profile-bills";
import BillsList from "./BillsList";
export default async function ProfileBills({clientId}:{clientId:string}){
 try{
  const plans=await getProfileBills(clientId);
  return <section id="meus-boletos" className="scroll-mt-28"><h2 className="mb-3 flex items-center gap-2 text-lg font-bold"><Wallet size={21} className="text-[#f59a60]"/> Meus boletos</h2><BillsList plans={plans}/></section>;
 }catch{return <section id="meus-boletos" className="scroll-mt-28 rounded-2xl border border-white/10 bg-[#132b3b] p-5"><h2 className="flex items-center gap-2 font-bold"><Wallet size={21} className="text-[#f59a60]"/> Meus boletos</h2><p role="alert" className="mt-3 flex items-center gap-2 text-sm text-white/70"><AlertCircle size={18}/> Não foi possível consultar suas parcelas agora. Atualize a página.</p></section>;}
}
