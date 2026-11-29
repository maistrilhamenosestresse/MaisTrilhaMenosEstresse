import "../corrida.css";
import {Suspense} from "react";
import LoginForm from "./LoginForm";
export default function CorridaEntrar(){return <Suspense fallback={<main className="min-h-screen p-12">Carregando acesso…</main>}><LoginForm/></Suspense>}
