"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {createClient} from "@/utils/supabase/client";
import {useRouter,useSearchParams} from "next/navigation";
import {CheckCircle2,Copy,Link2,ArrowRight,ShieldCheck} from "lucide-react";
export default function CorridaInscricao(){
 const router=useRouter();const params=useSearchParams();const [loggedIn,setLoggedIn]=useState<boolean|null>(null);
 useEffect(()=>{const db=createClient();db.auth.getUser().then(({data})=>setLoggedIn(Boolean(data.user))).catch(()=>setLoggedIn(false));const {data:{subscription}}=db.auth.onAuthStateChange((_event,session)=>setLoggedIn(Boolean(session?.user)));return ()=>subscription.unsubscribe()},[]);const [accepted,setAccepted]=useState(false);const [loading,setLoading]=useState(false);const [error,setError]=useState("");const [errorReason,setErrorReason]=useState("");const [link,setLink]=useState("");const [copied,setCopied]=useState(false);
 async function register(){
  setLoading(true);setError("");setErrorReason("");
  try{const response=await fetch("/api/corrida/inscricao",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({acceptRules:accepted,ref:params.get("ref")})});
   const data=await response.json();if(!response.ok){setErrorReason(String(data.reason||""));throw Error(data.error||"Falha na inscrição")};setLink(data.referralUrl);router.push("/corrida/perfil");router.refresh();
  }catch(e){setError(e instanceof Error?e.message:"Erro inesperado")}finally{setLoading(false)}
 }
 return <div className="race-form">
  {loggedIn===false&&<div className="race-login-cta"><strong>Já tem cadastro? Entre na sua conta!</strong><p>Faça login para ativar sua participação e gerar seu link exclusivo.</p><Link href={"/corrida/entrar"+(params.get("ref")?"?ref="+encodeURIComponent(params.get("ref")!):"")}>Entrar na minha conta →</Link><span>Primeira vez aqui? <Link href="/cadastro">Faça seu cadastro</Link></span></div>}
 {loggedIn===true&&<p className="race-logged-in">✓ Conta conectada. Você já pode se inscrever.</p>}
 <div className="race-step"><span>01</span><div><strong>Tenha seu cadastro no site</strong><p>Seu WhatsApp cadastrado é sua identificação na corrida.</p></div></div>
  <div className="race-step"><span>02</span><div><strong>Aceite as regras</strong><p>Participação individual, com dados verdadeiros e sem spam.</p></div></div>
  <div className="race-step"><span>03</span><div><strong>Compartilhe e pontue</strong><p>Seu link exclusivo identifica quem você convidou.</p></div></div>
  <label className="race-accept"><input type="checkbox" checked={accepted} onChange={e=>setAccepted(e.target.checked)}/><span>Li e aceito as <a href="/corrida/participar#regras">regras da corrida</a> e os <a href="/termos-de-uso">Termos de Uso</a>.</span></label>
  <button className="race-submit" type="button" disabled={!accepted||loading||loggedIn!==true} onClick={register}>{loading?"Preparando seu link…":"Inscrever e gerar meu link"}<ArrowRight size={19}/></button>
  <p className="race-form-trust"><ShieldCheck size={15}/> Validação por número de WhatsApp · sem pontos duplicados</p>
  {error&&<div className="race-form-error" role="alert">{error} {errorReason!=="migration_pending"&&<a href="/cadastro">Ir ao cadastro</a>}</div>}
  {link&&<div className="race-link-result"><div><CheckCircle2 size={19}/><strong>Inscrição confirmada!</strong></div><p>Compartilhe seu link com os amigos:</p><input readOnly value={link} aria-label="Link de indicação"/><button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(link);setCopied(true)}catch{setCopied(false)}}}><Copy size={16}/>{copied?"Copiado!":"Copiar meu link"}</button><Link2 size={18} className="race-link-decoration"/></div>}
 </div>;
}
